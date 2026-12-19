/**
 * Terrain scene (lazy chunk): Vietnam as a tilted relief map in the "ink wash on silk" look, with ink-drop markers
 * and their wisps of phở steam. Implements TerrainSceneApi (contract.ts); the page owns the camera and drives it
 * through setCamera.
 *
 * World: 1 unit = 1 km, +x east, -z north, +y up.
 *
 * Rendering is straight to the canvas (4× MSAA from the context, no post-processing): the ink style needs no glow,
 * and dropping the composer is the largest single saving. A soft bloom pass is still loaded on demand when
 * params.bloom > 0 (dev slider) on the 'high' tier.
 *
 * Loop (gsap.ticker, so camera tweens, render and HUD listeners share one tick):
 *   - full rate while something moves: camera changed, province highlight fading, camera height settling, a marker
 *     easing to/from active, params / size changed;
 *   - otherwise ~30 fps for the steam wisps only (nothing at all with prefers-reduced-motion);
 *   - nothing while the canvas is off screen, the tab is hidden or the context is lost.
 * Quality tier (quality.ts) is detected once; a 'high' device that cannot hold ~45 fps during flights drops at runtime
 * to the 'low' render settings (pixel ratio 1, no post) without rebuilding anything.
 * The per-frame path allocates nothing.
 */
import { useEffect, useRef } from 'react'
import {
  CanvasTexture,
  Color,
  Fog,
  type Material,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three'
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

import { loadGeo } from '@/features/map/geo'
import { gsap } from '@/lib/gsap'
import { isPageCovered, onPageCover } from '@/lib/pageCover'

import {
  DEFAULT_CAMERA,
  DEFAULT_PARAMS,
  KM_PER_DEG_LAT,
  KM_PER_DEG_LON,
  type ScreenPoint,
  TERRAIN_PALETTE as P,
  TERRAIN_STOPS,
  type TerrainCameraState,
  type TerrainParams,
  type TerrainSceneApi,
  type TerrainSceneProps,
  WORLD_ORIGIN,
} from './contract'
import { type Heightfield, loadHeightfield } from './heightmap'
import { buildLines, type GeoLines } from './lines'
import { buildMarkers, type Markers } from './markers'
import { detectQualityTier } from './quality'
import { buildTerrain, type Terrain } from './terrainMesh'

const DEG = Math.PI / 180
const FOV = 32
/** params.bloom 1 = this UnrealBloomPass strength (only used when bloom is switched on by hand). */
const BLOOM_GAIN = 0.5
/** Province highlight fade, seconds (in and out). */
const HIGHLIGHT_FADE_S = 0.8
/** Idle frame interval for the steam animation (~30 fps; a little under 33 ms so 60 Hz ticks land on every 2nd). */
const IDLE_FRAME_MS = 28
/** Adaptive downgrade: mean frame interval over ≥ 1 s of full-rate rendering above this (ms) → 'low' settings. */
const SLOW_FRAME_MS = 22
const MAX_PIXEL_RATIO_HIGH = 1.5

const toX = (lon: number) => (lon - WORLD_ORIGIN.lon) * KM_PER_DEG_LON
const toZ = (lat: number) => -(lat - WORLD_ORIGIN.lat) * KM_PER_DEG_LAT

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

/**
 * Custom ShaderMaterials only convert to the output colour space when they include <colorspace_fragment>. The old
 * OutputPass did that conversion for the whole frame; rendering straight to the canvas needs it per material.
 * No-op for materials that already have it (and for render targets, where the conversion is skipped by three).
 */
function ensureOutputColorSpace(material: Material | Material[]): void {
  for (const m of Array.isArray(material) ? material : [material]) {
    if (!(m instanceof ShaderMaterial) || m.fragmentShader.includes('colorspace_fragment')) continue
    const fs = m.fragmentShader
    const fog = fs.lastIndexOf('#include <fog_fragment>')
    const at = fog >= 0 ? fog : fs.lastIndexOf('}')
    if (at < 0) continue
    m.fragmentShader = `${fs.slice(0, at)}#include <colorspace_fragment>\n    ${fs.slice(at)}`
    m.needsUpdate = true
  }
}

interface Controller {
  api: TerrainSceneApi
  dispose(): void
}

interface Post {
  composer: EffectComposer
  bloom: UnrealBloomPass
}

function createController(
  host: HTMLDivElement,
  initialCamera: TerrainCameraState,
  initialParams: TerrainParams,
  onReady: (api: TerrainSceneApi | null) => void,
  onContextLost: () => void = () => {},
): Controller {
  const tier = detectQualityTier()
  // Dev diagnostics: ?post=0 never loads the bloom composer.
  const query = new URLSearchParams(window.location.search)
  const postAllowed = query.get('post') !== '0'
  /** 'low' render settings in force (from the tier, or after a runtime downgrade): pixel ratio 1, no post. */
  let lowMode = tier === 'low'
  const pixelRatio = () => (lowMode ? 1 : Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO_HIGH))

  // MSAA on the default framebuffer: cheap (tile GPUs resolve it on chip) and it is what keeps the vector lines
  // clean now that there is no composer. (The blank frames seen earlier came from a multisampled half-float target
  // fed to the bloom composer, not from canvas MSAA.)
  const renderer = new WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(pixelRatio())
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

  const cam: TerrainCameraState = { ...initialCamera }
  let params: TerrainParams = { ...initialParams }
  let activeStop: string | null = null
  /** Provinces asked to be lit, and the fade position (linear 0..1) of every province that is not fully off. */
  let hiTarget: ReadonlySet<string> = new Set()
  const hiFade = new Map<string, number>()
  let hf: Heightfield | null = null
  let terrain: Terrain | null = null
  let lines: GeoLines | null = null
  let markers: Markers | null = null
  let post: Post | null = null
  let postLoading = false
  let width = 1
  let height = 1
  let disposed = false
  let loaded = false
  let announced = false
  /** Something changed that the next tick must draw at full rate. */
  let needsRender = true
  /** cam changed since the last applyCamera(). */
  let camDirty = true

  const groundY = (lon: number, lat: number, elevationM?: number) =>
    (elevationM ?? (hf ? Math.max(0, hf.sample(lon, lat)) : 0)) * (params.exaggeration / 1000)

  /**
   * Height the camera orbits around. Following the exact ground under the target made the whole frame bob up and down
   * over every ridge (heights are exaggerated: tens of km). Instead: the mean ground height over ±TARGET_AREA_KM,
   * then eased over time (frame()), so the camera glides over the relief.
   */
  const TARGET_AREA_KM = 40
  const TARGET_EASE_S = 0.6
  let targetY = Number.NaN
  function areaGroundY(lon: number, lat: number): number {
    if (!hf) return 0
    let sum = 0
    const stepLon = TARGET_AREA_KM / 2 / KM_PER_DEG_LON
    const stepLat = TARGET_AREA_KM / 2 / KM_PER_DEG_LAT
    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) sum += Math.max(0, hf.sample(lon + i * stepLon, lat - j * stepLat))
    }
    return (sum / 25) * (params.exaggeration / 1000)
  }
  /** areaGroundY for the current cam, recomputed only when the camera moved or the relief changed. */
  let desiredY = 0
  let desiredLon = Number.NaN
  let desiredLat = Number.NaN

  const tmpTarget = new Vector3()
  function applyCamera(): void {
    camDirty = false
    tmpTarget.set(toX(cam.lon), Number.isNaN(targetY) ? areaGroundY(cam.lon, cam.lat) : targetY, toZ(cam.lat))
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
    camera.updateMatrixWorld()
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
    post?.composer.setPixelRatio(pixelRatio())
    post?.composer.setSize(w, h)
    camera.aspect = w / h
    camDirty = true
    lines?.setResolution(w, h)
    needsRender = true
  }

  /* ------------------------------------------------------------------ post (on demand) */

  const wantPost = () => postAllowed && !lowMode && params.bloom > 0

  function syncPost(): void {
    if (post) {
      post.bloom.strength = params.bloom * BLOOM_GAIN
      post.bloom.enabled = params.bloom > 0
    }
    if (!wantPost() || post || postLoading) return
    postLoading = true
    void Promise.all([
      import('three/examples/jsm/postprocessing/EffectComposer.js'),
      import('three/examples/jsm/postprocessing/RenderPass.js'),
      import('three/examples/jsm/postprocessing/UnrealBloomPass.js'),
      import('three/examples/jsm/postprocessing/OutputPass.js'),
      import('three'),
    ]).then(([{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }, { HalfFloatType, Vector2, WebGLRenderTarget }]) => {
      postLoading = false
      if (disposed || !wantPost()) return
      const composer = new EffectComposer(renderer, new WebGLRenderTarget(1, 1, { type: HalfFloatType }))
      composer.addPass(new RenderPass(scene, camera))
      // Wide and soft: a faint sheen on the gold, never a neon edge.
      const bloom = new UnrealBloomPass(new Vector2(256, 256), params.bloom * BLOOM_GAIN, 0.8, 0.8)
      composer.addPass(bloom)
      composer.addPass(new OutputPass())
      composer.setPixelRatio(pixelRatio())
      composer.setSize(width, height)
      post = { composer, bloom }
      needsRender = true
    })
  }

  function disposePost(): void {
    if (!post) return
    post.bloom.dispose()
    post.composer.dispose()
    post = null
  }

  /** Runtime fallback to the 'low' render settings; nothing is rebuilt. */
  function downgrade(avgMs: number): void {
    if (lowMode) return
    lowMode = true
    disposePost()
    renderer.setPixelRatio(1)
    renderer.setSize(width, height, false)
    needsRender = true
    console.debug(`[TerrainScene] ${avgMs.toFixed(1)} ms/frame during a flight → low render settings (pixel ratio 1, no post)`)
  }

  /* ------------------------------------------------------------------ loop */

  let inView = true
  let contextLost = false
  const frameListeners = new Set<() => void>()
  const callListener = (cb: () => void) => cb()

  // Not while the dish page covers the home page (lib/pageCover).
  const running = () => !disposed && inView && !contextLost && !document.hidden && !isPageCovered()
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

  /** Step every province fade toward its target; eased weights go to the terrain and the lines. True while fading. */
  let hiStep = 0
  let hiTime = 0
  let hiChanged = false
  const addTarget = (code: string) => {
    if (!hiFade.has(code)) hiFade.set(code, 0)
  }
  const stepFade = (f: number, code: string) => {
    const on = hiTarget.has(code)
    if ((on && f === 1) || !terrain || !lines) return
    const next = on ? Math.min(1, f + hiStep) : Math.max(0, f - hiStep)
    const w = next * next * (3 - 2 * next)
    terrain.setProvinceHighlight(code, w)
    lines.setProvinceHighlight(code, w, hiTime)
    if (!on && next === 0) hiFade.delete(code)
    else hiFade.set(code, next)
    hiChanged = true
  }
  function updateHighlight(dt: number, t: number): boolean {
    if (!terrain || !lines) return false
    hiTarget.forEach(addTarget)
    hiStep = reducedMotion.matches ? 1 : dt / HIGHLIGHT_FADE_S
    hiTime = t
    hiChanged = false
    hiFade.forEach(stepFade)
    return hiChanged
  }

  let last = performance.now()
  let lastRender = 0
  /** Steam clock: advances only while the scene draws, so a pause never jumps the wisps. */
  let steamT = 3
  /** Settling work left over from the last frame (fades, camera height, marker easing): keeps the full rate. */
  let settling = true
  // Adaptive downgrade: frame intervals of consecutive full-rate frames.
  let prevFast = false
  let slowSum = 0
  let slowN = 0

  /**
   * One tick from gsap.ticker: GSAP updates its tweens (the camera flight calls setCamera) first in the same tick,
   * so every render uses this frame's camera, and the HUD listeners run right after the render with that same camera.
   */
  function frame(): void {
    const now = performance.now()
    if (!running()) {
      last = now
      prevFast = false
      return
    }
    const fast = needsRender || settling || camDirty
    const animate = !reducedMotion.matches
    if (!fast && (!animate || !loaded || now - lastRender < IDLE_FRAME_MS)) {
      prevFast = false
      return
    }
    // Clamped so a frame after a long pause (hidden tab) does not skip a fade.
    const dt = Math.min((now - last) / 1000, 0.1)
    if (!lowMode && fast && prevFast) {
      const interval = now - last
      if (interval < 250) {
        slowSum += interval
        slowN++
        if (slowSum >= 1000) {
          const avg = slowSum / slowN
          slowSum = slowN = 0
          if (avg > SLOW_FRAME_MS) downgrade(avg)
        }
      }
    }
    prevFast = fast
    last = now
    lastRender = now
    needsRender = false
    if (animate) steamT += dt

    let busy = updateHighlight(dt, steamT)
    if (hf && (desiredLon !== cam.lon || desiredLat !== cam.lat)) {
      desiredLon = cam.lon
      desiredLat = cam.lat
      desiredY = areaGroundY(cam.lon, cam.lat)
    }
    if (Number.isNaN(targetY) || reducedMotion.matches) targetY = desiredY
    else if (targetY !== desiredY) {
      const diff = desiredY - targetY
      targetY = Math.abs(diff) < 0.002 ? desiredY : targetY + diff * (1 - Math.exp(-dt / TARGET_EASE_S))
      busy = true
    }
    applyCamera()
    if (markers?.update(steamT, animate ? dt : 1, camera, cam.distance, fog.near, fog.far)) busy = true
    settling = busy

    if (post && !lowMode) post.composer.render()
    else renderer.render(scene, camera)
    lines?.afterRender()
    frameListeners.forEach(callListener)
    if (loaded && !announced) {
      announced = true
      onReady(api)
    }
  }

  gsap.ticker.add(frame)
  const wake = () => {
    needsRender = true
  }

  const ro = new ResizeObserver(() => resize())
  ro.observe(host)
  resize()
  const io = new IntersectionObserver(([entry]) => {
    inView = entry?.isIntersecting ?? true
    wake()
  })
  io.observe(host)
  document.addEventListener('visibilitychange', wake)
  const offCover = onPageCover(wake)
  reducedMotion.addEventListener('change', wake)
  const onLost = (e: Event) => {
    e.preventDefault()
    contextLost = true
    onContextLost()
  }
  canvas.addEventListener('webglcontextlost', onLost)

  /* ------------------------------------------------------------------ content */

  /**
   * Build the tour provinces' highlight outlines in idle time, one per idle slot, so lighting a stop the first
   * time never stalls a frame (Safari has no requestIdleCallback: a short timeout instead).
   */
  function prepareOutlines(): void {
    const queue = TERRAIN_STOPS.map((s) => s.provinceCode)
    const idle = (cb: () => void) => {
      if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(cb, { timeout: 1500 })
      else setTimeout(cb, 120)
    }
    const next = () => {
      const code = queue.shift()
      if (disposed || !lines || code === undefined) return
      lines.prepareProvince(code)
      needsRender = true
      idle(next)
    }
    idle(next)
  }

  // The data tier is fixed at load (a runtime downgrade only changes render settings, it never rebuilds).
  void Promise.all([loadHeightfield(tier), loadGeo()]).then(
    ([field, geo]) => {
      if (disposed) return
      hf = field
      terrain = buildTerrain(field, geo.country, geo.mainland, params, { tier })
      ensureOutputColorSpace(terrain.mesh.material)
      lines = buildLines(geo, field, params.exaggeration, { tier })
      lines.setResolution(width, height)
      lines.setProvincesVisible(params.showProvinces)
      markers = buildMarkers(TERRAIN_STOPS, field, params.exaggeration)
      markers.setActive(activeStop)
      scene.add(terrain.mesh, lines.group, markers.group)
      loaded = true
      prepareOutlines()
      targetY = Number.NaN
      desiredLon = Number.NaN
      camDirty = true
      needsRender = true
    },
    (err: unknown) => {
      console.error('[TerrainScene] failed to load data', err)
    },
  )
  syncPost()

  /* ------------------------------------------------------------------ API */

  const ndc = new Vector3()
  const api: TerrainSceneApi = {
    setCamera(state) {
      if (
        state.lon === cam.lon &&
        state.lat === cam.lat &&
        state.distance === cam.distance &&
        state.pitch === cam.pitch &&
        state.heading === cam.heading
      )
        return
      cam.lon = state.lon
      cam.lat = state.lat
      cam.distance = state.distance
      cam.pitch = state.pitch
      cam.heading = state.heading
      camDirty = true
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
        desiredLon = Number.NaN
      }
      lines?.setProvincesVisible(params.showProvinces)
      syncPost()
      needsRender = true
    },
    setActiveStop(id) {
      activeStop = id
      markers?.setActive(id)
      needsRender = true
    },
    setHighlightProvinces(codes) {
      hiTarget = new Set(codes)
      needsRender = true
    },
    onFrame(cb) {
      frameListeners.add(cb)
      needsRender = true
      return () => void frameListeners.delete(cb)
    },
    project(lon, lat, elevationM): ScreenPoint {
      if (camDirty) applyCamera()
      ndc.set(toX(lon), groundY(lon, lat, elevationM), toZ(lat)).project(camera)
      const sx = ((ndc.x + 1) / 2) * width
      const sy = ((1 - ndc.y) / 2) * height
      const visible = ndc.z > -1 && ndc.z < 1 && sx >= 0 && sx <= width && sy >= 0 && sy <= height
      return { x: sx, y: sy, visible }
    },
  }

  return {
    api,
    dispose() {
      disposed = true
      gsap.ticker.remove(frame)
      frameListeners.clear()
      ro.disconnect()
      io.disconnect()
      document.removeEventListener('visibilitychange', wake)
      offCover()
      reducedMotion.removeEventListener('change', wake)
      canvas.removeEventListener('webglcontextlost', onLost)
      terrain?.dispose()
      lines?.dispose()
      markers?.dispose()
      bgTex.dispose()
      disposePost()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}

/** After a lost WebGL context: rebuild attempts, and the wait before each (times the attempt number). */
const MAX_REBUILDS = 3
const REBUILD_DELAY_MS = 600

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
    let ctl: Controller | null = null
    let retry = 0
    let attempts = 0
    // The browser can take the WebGL context away (GPU reset, sleep and wake, too many canvases): the map would
    // stay blank. Build the scene again on a fresh context instead, a few times at most, a moment later.
    const build = () => {
      ctl?.dispose()
      ctl = null
      try {
        ctl = createController(
          host,
          c ?? DEFAULT_CAMERA,
          { ...DEFAULT_PARAMS, ...p },
          (api) => onReadyRef.current(api),
          onLost,
        )
      } catch (err) {
        console.error('[TerrainScene] WebGL unavailable', err)
        onReadyRef.current(null)
        onLost()
      }
    }
    const onLost = () => {
      if (attempts >= MAX_REBUILDS) return
      attempts += 1
      onReadyRef.current(null)
      window.clearTimeout(retry)
      retry = window.setTimeout(build, REBUILD_DELAY_MS * attempts)
    }
    build()
    return () => {
      window.clearTimeout(retry)
      ctl?.dispose()
      onReadyRef.current(null)
    }
  }, [])

  return <div ref={hostRef} className={className} aria-hidden="true" />
}
