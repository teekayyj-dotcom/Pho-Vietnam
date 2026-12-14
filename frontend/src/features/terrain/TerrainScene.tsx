/**
 * /dev/terrain scene (lazy chunk): Vietnam as tilted relief drawn with contour lines, a glowing coastline,
 * faint province borders and pulsing stop markers, in the brand palette. Implements TerrainSceneApi
 * (contract.ts); the page owns the camera and drives it through setCamera.
 *
 * World: 1 unit = 1 km, +x east, -z north, +y up. Rendering: the scene into a 4× MSAA half-float target (1×
 * screens; retina renders without MSAA), then the composer on single-sample half-float targets: copy →
 * UnrealBloomPass (skipped when bloom = 0) → OutputPass. Continuous rAF loop (markers pulse, highlights fade)
 * while the canvas is on screen and the tab is visible.
 */
import { useEffect, useRef } from 'react'
import {
  CanvasTexture,
  Color,
  Fog,
  HalfFloatType,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Timer,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { TexturePass } from 'three/examples/jsm/postprocessing/TexturePass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

import { loadGeo } from '@/features/map/geo'
import { gsap } from '@/lib/gsap'

import {
  DEFAULT_CAMERA,
  DEFAULT_PARAMS,
  lonLatToWorld,
  type ScreenPoint,
  TERRAIN_PALETTE as P,
  TERRAIN_STOPS,
  type TerrainCameraState,
  type TerrainParams,
  type TerrainSceneApi,
  type TerrainSceneProps,
  worldToLonLat,
} from './contract'
import { type Heightfield, loadHeightfield } from './heightmap'
import { buildLines, type GeoLines } from './lines'
import { buildMarkers, type Markers } from './markers'
import { buildTerrain, type Terrain } from './terrainMesh'

const DEG = Math.PI / 180
const FOV = 32
/** params.bloom 1 = this UnrealBloomPass strength (keeps the default 0.6 restrained). */
const BLOOM_GAIN = 0.7
/** Province highlight fade, seconds (in and out). */
const HIGHLIGHT_FADE_S = 0.8

function backgroundTexture(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const ctx = c.getContext('2d')
  if (ctx) {
    // Ink → teal-night radial, a little below centre (where the land sits), fog colour at the rim.
    const g = ctx.createRadialGradient(256, 300, 0, 256, 300, 360)
    g.addColorStop(0, '#0e4150')
    g.addColorStop(0.6, '#0c3a46')
    g.addColorStop(1, P.bgOuter)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 512, 512)
  }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

interface Controller {
  api: TerrainSceneApi
  dispose(): void
}

function createController(
  host: HTMLDivElement,
  initialCamera: TerrainCameraState,
  initialParams: TerrainParams,
  onReady: (api: TerrainSceneApi | null) => void,
): Controller {
  const renderer = new WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance' })
  // 1.5× at most: on retina the contours (shader anti-aliased) stay crisp, and the GPU keeps a steady frame rate,
  // which matters more for smooth flights than the last bit of resolution.
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
  renderer.setPixelRatio(dpr)
  renderer.setClearColor(new Color(P.bgOuter), 1)
  const canvas = renderer.domElement
  canvas.style.display = 'block'
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  canvas.setAttribute('aria-hidden', 'true')
  host.append(canvas)

  const scene = new Scene()
  const bgTex = backgroundTexture()
  scene.background = bgTex
  const fog = new Fog(new Color(P.bgOuter), 800, 2000)
  scene.fog = fog
  const camera = new PerspectiveCamera(FOV, 1, 1, 10000)

  // Dev diagnostics: ?msaa=1 tries the multisampled target, ?post=0 skips the composer (bloom) entirely.
  const query = new URLSearchParams(window.location.search)
  const usePost = query.get('post') !== '0'
  // MSAA for the vector lines and markers (contours anti-alias themselves) on 1× screens only: retina is sharp
  // enough (and the extra copy pass is not worth it there).
  // OFF by default: the separate-MSAA-target path below still renders a blank frame (SwiftShader and M1 Pro alike,
  // cause not found yet); ?msaa=1 opts in for debugging. No MSAA = verified on Apple M1 Pro (ANGLE Metal).
  const samples = query.get('msaa') === '1' && dpr <= 1.5 ? 4 : 0
  // The scene is drawn ONCE per frame into its own multisampled target; the composer (bloom, output) works on
  // single-sample targets and starts from a copy of it. Handing the MSAA target to the composer directly broke on
  // Apple GPUs (Chrome / ANGLE Metal, verified on an M1 Pro): UnrealBloomPass blends back into the composer's
  // read buffer, i.e. draws into the multisampled target a second time after it was resolved, and the frame
  // came out with the scene missing. Without MSAA (retina) the composer renders the scene itself.
  const msaaTarget = samples > 0 ? new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples }) : null
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType })
  const composer = new EffectComposer(renderer, target)
  composer.addPass(msaaTarget ? new TexturePass(msaaTarget.texture) : new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new Vector2(256, 256), initialParams.bloom * BLOOM_GAIN, 0.35, 0.72)
  bloom.enabled = initialParams.bloom > 0
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  let cam: TerrainCameraState = { ...initialCamera }
  let params: TerrainParams = { ...initialParams }
  let activeStop: string | null = null
  /** Provinces asked to be lit, and the fade position (linear 0..1) of every province that is not fully off. */
  let hiTarget: ReadonlySet<string> = new Set()
  const hiFade = new Map<string, number>()
  let hf: Heightfield | null = null
  let terrain: Terrain | null = null
  let lines: GeoLines | null = null
  let markers: Markers | null = null
  let width = 1
  let height = 1
  let disposed = false
  let loaded = false
  let announced = false

  const groundY = (lon: number, lat: number, elevationM?: number) =>
    (elevationM ?? (hf ? Math.max(0, hf.sample(lon, lat)) : 0)) * (params.exaggeration / 1000)

  /**
   * Height the camera orbits around. Following the exact ground under the target made the whole frame bob up and down
   * over every ridge (heights are exaggerated ×12: tens of km). Instead: the mean ground height over ±TARGET_AREA_KM,
   * then eased over time (frame()), so the camera glides over the relief.
   */
  const TARGET_AREA_KM = 40
  const TARGET_EASE_S = 0.6
  let targetY = Number.NaN
  function areaGroundY(lon: number, lat: number): number {
    if (!hf) return 0
    let sum = 0
    let n = 0
    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) {
        const [x, z] = lonLatToWorld(lon, lat)
        const [slon, slat] = worldToLonLat(x + (i * TARGET_AREA_KM) / 2, z + (j * TARGET_AREA_KM) / 2)
        sum += Math.max(0, hf.sample(slon, slat))
        n++
      }
    }
    return (sum / n) * (params.exaggeration / 1000)
  }

  const tmpTarget = new Vector3()
  function applyCamera(): void {
    const [x, z] = lonLatToWorld(cam.lon, cam.lat)
    tmpTarget.set(x, Number.isNaN(targetY) ? areaGroundY(cam.lon, cam.lat) : targetY, z)
    const pitch = Math.min(89, Math.max(0, cam.pitch)) * DEG
    const heading = cam.heading * DEG
    // Horizontal direction the camera looks toward (compass heading: 0 = north = -z).
    const fx = Math.sin(heading)
    const fz = -Math.cos(heading)
    const d = Math.max(1, cam.distance)
    camera.position.set(
      tmpTarget.x - fx * d * Math.sin(pitch),
      tmpTarget.y + d * Math.cos(pitch),
      tmpTarget.z - fz * d * Math.sin(pitch),
    )
    // True screen-up (perpendicular to the view direction), well defined from top-down to near-horizontal.
    camera.up.set(fx * Math.cos(pitch), Math.sin(pitch), fz * Math.cos(pitch))
    camera.lookAt(tmpTarget)
    camera.near = Math.max(0.5, d * 0.02)
    camera.far = d * 6 + 3000
    camera.updateProjectionMatrix()
    // Fog: the near half of the view stays clear, the far side fades out.
    fog.near = d * 0.95
    fog.far = d * 2.6
  }

  function resize(): void {
    const r = host.getBoundingClientRect()
    const w = Math.max(1, Math.round(r.width))
    const h = Math.max(1, Math.round(r.height))
    if (w === width && h === height) return
    width = w
    height = h
    renderer.setSize(w, h, false)
    composer.setPixelRatio(dpr)
    composer.setSize(w, h)
    msaaTarget?.setSize(w * dpr, h * dpr) // same size as the composer's targets
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    lines?.setResolution(w, h)
  }

  /* ------------------------------------------------------------------ loop */

  const timer = new Timer()
  let inView = true
  let contextLost = false
  const frameListeners = new Set<() => void>()

  const running = () => !disposed && inView && !contextLost && !document.hidden
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

  /** Step every province fade toward its target; eased weights go to the terrain wash and the outlines. */
  function updateHighlight(dt: number, t: number): void {
    if (!terrain || !lines) return
    for (const code of hiTarget) if (!hiFade.has(code)) hiFade.set(code, 0)
    const step = reducedMotion.matches ? 1 : dt / HIGHLIGHT_FADE_S
    for (const [code, f] of hiFade) {
      const on = hiTarget.has(code)
      const next = on ? Math.min(1, f + step) : Math.max(0, f - step)
      const w = next * next * (3 - 2 * next)
      terrain.setProvinceHighlight(code, w)
      lines.setProvinceHighlight(code, w, t)
      if (!on && next === 0) hiFade.delete(code)
      else hiFade.set(code, next)
    }
  }

  /**
   * One frame, run from gsap.ticker: GSAP updates its tweens (the camera flight calls setCamera) first in the same tick,
   * so every render uses this frame's camera, and the HUD listeners run right after the render with that same camera.
   * Separate requestAnimationFrame loops let the order drift between frames, which read as judder.
   */
  function frame(): void {
    if (!running()) return
    timer.update(performance.now())
    const t = timer.getElapsed()
    // Clamped so a frame after a long pause (hidden tab) does not skip a fade.
    const dt = Math.min(timer.getDelta(), 0.1)
    updateHighlight(dt, t)
    const desiredY = areaGroundY(cam.lon, cam.lat)
    targetY = Number.isNaN(targetY) ? desiredY : targetY + (desiredY - targetY) * (1 - Math.exp(-dt / TARGET_EASE_S))
    applyCamera()
    markers?.update(t, camera, cam.distance, fog.near, fog.far)
    if (usePost) {
      if (msaaTarget) {
        renderer.setRenderTarget(msaaTarget)
        renderer.render(scene, camera)
        renderer.setRenderTarget(null)
      }
      composer.render()
    } else renderer.render(scene, camera)
    for (const cb of frameListeners) cb()
    if (loaded && !announced) {
      announced = true
      onReady(api)
    }
  }

  gsap.ticker.add(frame)
  /** The ticker keeps calling frame(); nothing to (re)start. Kept for the observers below. */
  function start(): void {}

  const ro = new ResizeObserver(() => resize())
  ro.observe(host)
  resize()
  const io = new IntersectionObserver(([entry]) => {
    inView = entry?.isIntersecting ?? true
    start()
  })
  io.observe(host)
  const onVisibility = () => start()
  document.addEventListener('visibilitychange', onVisibility)
  const onLost = (e: Event) => {
    e.preventDefault()
    contextLost = true
  }
  canvas.addEventListener('webglcontextlost', onLost)

  /* ------------------------------------------------------------------ content */

  void Promise.all([loadHeightfield(), loadGeo()]).then(
    ([field, geo]) => {
      if (disposed) return
      hf = field
      terrain = buildTerrain(field, geo.country, geo.mainland, params)
      lines = buildLines(geo, field, params.exaggeration)
      lines.setResolution(width, height)
      lines.setProvincesVisible(params.showProvinces)
      markers = buildMarkers(TERRAIN_STOPS, field, params.exaggeration)
      markers.setActive(activeStop)
      scene.add(terrain.mesh, lines.group, markers.group)
      loaded = true
      start()
    },
    (err: unknown) => {
      console.error('[TerrainScene] failed to load data', err)
    },
  )

  /* ------------------------------------------------------------------ API */

  const ndc = new Vector3()
  const api: TerrainSceneApi = {
    setCamera(state) {
      cam = { ...state }
    },
    getCamera() {
      return { ...cam }
    },
    setParams(p) {
      const prev = params
      params = { ...params, ...p }
      terrain?.setParams(params)
      if (params.exaggeration !== prev.exaggeration) {
        lines?.setExaggeration(params.exaggeration)
        markers?.setExaggeration(params.exaggeration)
      }
      lines?.setProvincesVisible(params.showProvinces)
      bloom.strength = params.bloom * BLOOM_GAIN
      bloom.enabled = params.bloom > 0
    },
    setActiveStop(id) {
      activeStop = id
      markers?.setActive(id)
    },
    setHighlightProvinces(codes) {
      hiTarget = new Set(codes)
    },
    onFrame(cb) {
      frameListeners.add(cb)
      return () => void frameListeners.delete(cb)
    },
    project(lon, lat, elevationM): ScreenPoint {
      applyCamera()
      camera.updateMatrixWorld()
      const [x, z] = lonLatToWorld(lon, lat)
      ndc.set(x, groundY(lon, lat, elevationM), z).project(camera)
      const sx = ((ndc.x + 1) / 2) * width
      const sy = ((1 - ndc.y) / 2) * height
      const visible = ndc.z > -1 && ndc.z < 1 && sx >= 0 && sx <= width && sy >= 0 && sy <= height
      return { x: sx, y: sy, visible }
    },
  }

  start()

  return {
    api,
    dispose() {
      disposed = true
      gsap.ticker.remove(frame)
      frameListeners.clear()
      ro.disconnect()
      io.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      canvas.removeEventListener('webglcontextlost', onLost)
      terrain?.dispose()
      lines?.dispose()
      markers?.dispose()
      bgTex.dispose()
      bloom.dispose()
      composer.dispose()
      target.dispose()
      msaaTarget?.dispose()
      timer.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}

/** Lazy default export: `React.lazy(() => import('@/features/terrain/TerrainScene'))`. */
export default function TerrainScene({ onReady, initialCamera, initialParams, className }: TerrainSceneProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const onReadyRef = useRef(onReady)
  const initRef = useRef({ initialCamera, initialParams })

  useEffect(() => {
    onReadyRef.current = onReady
  }, [onReady])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const { initialCamera: c, initialParams: p } = initRef.current
    let ctl: Controller
    try {
      ctl = createController(host, c ?? DEFAULT_CAMERA, { ...DEFAULT_PARAMS, ...p }, (api) => onReadyRef.current(api))
    } catch (err) {
      console.error('[TerrainScene] WebGL unavailable', err)
      onReadyRef.current(null)
      return
    }
    return () => {
      ctl.dispose()
      onReadyRef.current(null)
    }
  }, [])

  return <div ref={hostRef} className={className} aria-hidden="true" />
}
