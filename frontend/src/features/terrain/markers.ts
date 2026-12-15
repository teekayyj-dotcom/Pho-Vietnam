/**
 * Stop markers in the "ink wash on silk" look: a small sand-gold ink drop lying on the ground (slightly irregular
 * edge, a darker pooled rim, a faint wash bleeding around it) and a thin wisp of phở steam rising from it: three soft
 * translucent ribbons that curl and fade as they climb, drawn procedurally in one camera-facing quad (cylindrical
 * billboard: it turns about y only, so the steam always rises straight up). No textures; one time uniform shared by
 * every marker animates them all.
 *
 * The active stop eases (≈0.7 s) to a larger drop and a taller, denser wisp; the others stay quiet. Sizes scale with
 * camera distance so markers keep a roughly constant screen size. update() allocates nothing.
 */
import { Color, DoubleSide, Group, Mesh, PlaneGeometry, ShaderMaterial, type Camera } from 'three'

import { TERRAIN_PALETTE as P, lonLatToWorld, type TerrainStop } from './contract'
import type { Heightfield } from './heightmap'

/** Sizes at a camera distance of 900 km (km). */
const DOT_RADIUS = 7
const WISP_HEIGHT = 78
const WISP_WIDTH = 46
/** Active stop: drop and wisp scale. */
const ACTIVE_DOT = 1.4
const ACTIVE_WISP = 1.4
/** Seconds for a marker to ease between quiet and active. */
const ACTIVE_EASE_S = 0.7

/** Steam: warm white, a touch of cream (brand "steam" token). */
const STEAM = new Color(P.coast)
const GOLD = new Color(P.markerCore)
/** Pooled rim of the drop: the gold, darker and warmer, like ink drying at the edge. */
const GOLD_DEEP = new Color(P.markerCore).multiplyScalar(0.55)

const vertex = /* glsl */ `
  varying vec2 vUv;
  varying float vDepth;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`

const common = /* glsl */ `
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uTime;
  uniform float uSeed;
  uniform float uActive;
  varying vec2 vUv;
  varying float vDepth;
  float fogFade() { return 1.0 - smoothstep(uFogNear, uFogFar, vDepth); }
`

const dotFragment = /* glsl */ `
  uniform vec3 uGold;
  uniform vec3 uGoldDeep;
  ${common}
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float a = atan(p.y, p.x);
    // Ink drop: a slightly wobbly edge (fixed per stop), soft but crisp enough to read as a seal.
    float edge = 0.5 + 0.035 * sin(a * 3.0 + uSeed) + 0.022 * sin(a * 7.0 + uSeed * 2.3);
    float aa = fwidth(r) * 1.5;
    float body = 1.0 - smoothstep(edge - aa, edge + aa, r);
    float rim = smoothstep(edge - 0.2, edge - 0.02, r) * body;
    // Faint wash bleeding into the silk around the drop; breathes very slowly.
    float breathe = 0.85 + 0.15 * sin(uTime * 0.6 + uSeed);
    float bleed = (1.0 - smoothstep(edge, 1.0, r)) * (1.0 - body) * (0.16 + 0.2 * uActive) * breathe;
    vec3 col = mix(uGold, uGoldDeep, rim * 0.55);
    float alpha = body * (0.78 + 0.22 * uActive) + bleed;
    gl_FragColor = vec4(col, alpha * fogFade());
    #include <colorspace_fragment>
  }
`

const wispFragment = /* glsl */ `
  uniform vec3 uSteam;
  ${common}
  void main() {
    float x = vUv.x;
    float y = vUv.y;
    float t = uTime;
    float acc = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float ph = uSeed + fi * 2.1;
      // Ribbons start together at the drop and part as they rise, curling more the higher they get.
      float cx = 0.5 + (fi - 1.0) * 0.05 * y;
      cx += (0.05 + 0.2 * y) * y * sin(y * (4.2 + fi * 1.3) - t * (0.55 + 0.12 * fi) + ph);
      cx += 0.07 * y * sin(t * 0.23 + ph);
      float w = mix(0.06, 0.17, y);
      float d = (x - cx) / w;
      float ribbon = exp(-d * d);
      // Breaks up into soft puffs travelling upward.
      float puff = 0.55 + 0.45 * sin(y * 8.0 - t * 1.1 + ph * 3.0);
      acc += ribbon * puff * (0.6 - 0.15 * fi);
    }
    // Soft saturation instead of a hard sum, so overlapping ribbons never build a bright core at the drop.
    float fade = smoothstep(0.02, 0.22, y) * (1.0 - smoothstep(mix(0.22, 0.36, uActive), 0.95, y));
    float alpha = (1.0 - exp(-acc * 1.3)) * fade * mix(0.12, 0.3, uActive);
    gl_FragColor = vec4(uSteam, alpha * fogFade());
    #include <colorspace_fragment>
  }
`

interface Marker {
  stop: TerrainStop
  dot: Mesh
  wisp: Mesh
  dotMat: ShaderMaterial
  wispMat: ShaderMaterial
  /** Eased activeness 0..1, and its target. */
  act: number
  target: number
}

export interface Markers {
  group: Group
  setActive(id: string | null): void
  setExaggeration(exag: number): void
  /**
   * Per rendered frame: steam time, active easing (dt in s), billboard + size from the camera, fog range.
   * Returns true while a marker is still easing between quiet and active (the caller keeps rendering).
   */
  update(time: number, dt: number, camera: Camera, distance: number, fogNear: number, fogFar: number): boolean
  dispose(): void
}

export function buildMarkers(stops: readonly TerrainStop[], hf: Heightfield | null, exag: number): Markers {
  const group = new Group()
  const dotGeom = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
  const wispGeom = new PlaneGeometry(1, 1).translate(0, 0.5, 0)
  // Shared by every material: one write per frame animates all markers.
  const uTime = { value: 0 }
  const uFogNear = { value: 1e5 }
  const uFogFar = { value: 2e5 }

  const material = (fragmentShader: string, seed: number, extra: Record<string, { value: unknown }>) =>
    new ShaderMaterial({
      vertexShader: vertex,
      fragmentShader,
      uniforms: { uTime, uFogNear, uFogFar, uSeed: { value: seed }, uActive: { value: 0 }, ...extra },
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    })

  const markers: Marker[] = stops.map((stop, i) => {
    const seed = 1.3 + i * 2.17
    const dotMat = material(dotFragment, seed, { uGold: { value: GOLD }, uGoldDeep: { value: GOLD_DEEP } })
    const wispMat = material(wispFragment, seed, { uSteam: { value: STEAM } })
    const dot = new Mesh(dotGeom, dotMat)
    const wisp = new Mesh(wispGeom, wispMat)
    dot.renderOrder = 4
    wisp.renderOrder = 5
    dot.frustumCulled = wisp.frustumCulled = false
    group.add(dot, wisp)
    return { stop, dot, wisp, dotMat, wispMat, act: 0, target: 0 }
  })

  /** Highest ground within ~8 km of the stop, so the flat drop does not sink into a slope. */
  function groundMax(lon: number, lat: number): number {
    if (!hf) return 0
    let m = hf.sampleMax(lon, lat)
    const dLon = 0.075
    const dLat = 0.072
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4
      m = Math.max(m, hf.sampleMax(lon + Math.cos(a) * dLon, lat + Math.sin(a) * dLat))
    }
    return Math.max(0, m)
  }

  function setExaggeration(e: number): void {
    for (const m of markers) {
      const [x, z] = lonLatToWorld(m.stop.lon, m.stop.lat)
      const y = groundMax(m.stop.lon, m.stop.lat) * (e / 1000) + 0.3
      m.dot.position.set(x, y, z)
      m.wisp.position.set(x, y, z)
    }
  }
  setExaggeration(exag)

  return {
    group,
    setActive(id) {
      for (const m of markers) m.target = m.stop.id === id ? 1 : 0
    },
    setExaggeration,
    update(time, dt, camera, distance, fogNear, fogFar) {
      uTime.value = time
      uFogNear.value = fogNear
      uFogFar.value = fogFar
      const s = distance / 900
      const step = dt / ACTIVE_EASE_S
      let easing = false
      for (let i = 0; i < markers.length; i++) {
        const m = markers[i]
        if (m.act !== m.target) {
          m.act = m.target > m.act ? Math.min(m.target, m.act + step) : Math.max(m.target, m.act - step)
          easing = true
        }
        const a = m.act * m.act * (3 - 2 * m.act)
        m.dotMat.uniforms.uActive.value = a
        m.wispMat.uniforms.uActive.value = a
        m.dot.scale.setScalar(DOT_RADIUS * s * (1 + (ACTIVE_DOT - 1) * a))
        const ws = 1 + (ACTIVE_WISP - 1) * a
        m.wisp.scale.set(WISP_WIDTH * s * ws, WISP_HEIGHT * s * ws, 1)
        m.wisp.rotation.y = Math.atan2(camera.position.x - m.wisp.position.x, camera.position.z - m.wisp.position.z)
      }
      return easing
    },
    dispose() {
      dotGeom.dispose()
      wispGeom.dispose()
      for (const m of markers) {
        m.dotMat.dispose()
        m.wispMat.dispose()
      }
    },
  }
}
