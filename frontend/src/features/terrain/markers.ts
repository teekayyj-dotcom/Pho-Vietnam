/**
 * Stop markers: concentric pulsing rings lying on the ground (plum, sand-gold centre dot) and a soft vertical
 * light beam rising from each (plum glow with a sand-gold core, additive, fading upward). The beam is a
 * cylindrical billboard (turns about y to face the camera). Sizes scale with camera distance so markers keep a
 * roughly constant screen size; the active stop is larger and brighter.
 */
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Group,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  type Camera,
} from 'three'

import { lonLatToWorld, TERRAIN_PALETTE as P, type TerrainStop } from './contract'
import type { Heightfield } from './heightmap'

/** Sizes at a camera distance of 900 km (km). */
const RING_RADIUS = 15
const BEAM_HEIGHT = 95
const BEAM_WIDTH = 16
const ACTIVE_SCALE = 1.45

const fogVertex = /* glsl */ `
  varying vec2 vUv;
  varying float vDepth;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`

const fogFade = /* glsl */ `
  uniform float uFogNear;
  uniform float uFogFar;
  float fogFade() { return 1.0 - smoothstep(uFogNear, uFogFar, vDepth); }
`

const ringFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uCore;
  uniform float uTime;
  uniform float uIntensity;
  varying vec2 vUv;
  varying float vDepth;
  ${fogFade}
  float ring(float r, float at, float halfW) {
    float fw = fwidth(r);
    return 1.0 - smoothstep(halfW, halfW + fw * 1.5, abs(r - at));
  }
  void main() {
    float r = length(vUv * 2.0 - 1.0);
    if (r > 1.0) discard;
    float waves = 0.0;
    for (int i = 0; i < 3; i++) {
      float ph = fract(uTime * 0.28 + float(i) / 3.0);
      float k = 1.0 - ph;
      waves += ring(r, mix(0.16, 0.98, ph), 0.012) * k * k;
    }
    float inner = ring(r, 0.2, 0.018);
    float halo = exp(-r * r * 18.0) * 0.55;
    float dotCore = 1.0 - smoothstep(0.055, 0.085, r);
    vec3 col = uColor * (waves * 1.6 + inner * 1.4 + halo) + uCore * dotCore * 1.5;
    gl_FragColor = vec4(col * uIntensity * fogFade(), 1.0);
  }
`

const beamFragment = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uCore;
  uniform float uIntensity;
  uniform float uTime;
  varying vec2 vUv;
  varying float vDepth;
  ${fogFade}
  void main() {
    float x = (vUv.x - 0.5) * 2.0;
    float y = vUv.y;
    float glow = exp(-x * x * 6.0);
    float core = exp(-x * x * 90.0);
    float fade = pow(1.0 - y, 1.5) * smoothstep(0.0, 0.03, y);
    float shimmer = 0.9 + 0.1 * sin(uTime * 2.1 - y * 9.0);
    vec3 col = (uColor * glow * 1.9 + uCore * core * 0.9) * fade * shimmer;
    gl_FragColor = vec4(col * uIntensity * fogFade(), 1.0);
  }
`

interface Marker {
  stop: TerrainStop
  ring: Mesh
  beam: Mesh
  ringMat: ShaderMaterial
  beamMat: ShaderMaterial
  active: boolean
}

export interface Markers {
  group: Group
  setActive(id: string | null): void
  setExaggeration(exag: number): void
  /** Per frame: pulse time, billboard + size from the camera, fog range. */
  update(time: number, camera: Camera, distance: number, fogNear: number, fogFar: number): void
  dispose(): void
}

export function buildMarkers(stops: readonly TerrainStop[], hf: Heightfield | null, exag: number): Markers {
  const group = new Group()
  const ringGeom = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
  const beamGeom = new PlaneGeometry(1, 1).translate(0, 0.5, 0)
  const color = new Color(P.marker)
  const core = new Color(P.markerCore)

  const material = (fragmentShader: string) =>
    new ShaderMaterial({
      vertexShader: fogVertex,
      fragmentShader,
      uniforms: {
        uColor: { value: color },
        uCore: { value: core },
        uTime: { value: 0 },
        uIntensity: { value: 1 },
        uFogNear: { value: 1e5 },
        uFogFar: { value: 2e5 },
      },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
    })

  const markers: Marker[] = stops.map((stop) => {
    const ringMat = material(ringFragment)
    const beamMat = material(beamFragment)
    const ring = new Mesh(ringGeom, ringMat)
    const beam = new Mesh(beamGeom, beamMat)
    ring.renderOrder = 4
    beam.renderOrder = 5
    ring.frustumCulled = beam.frustumCulled = false
    group.add(ring, beam)
    return { stop, ring, beam, ringMat, beamMat, active: false }
  })

  function setExaggeration(e: number): void {
    for (const m of markers) {
      const [x, z] = lonLatToWorld(m.stop.lon, m.stop.lat)
      const y = (hf ? Math.max(0, hf.sampleMax(m.stop.lon, m.stop.lat)) : 0) * (e / 1000) + 0.4
      m.ring.position.set(x, y, z)
      m.beam.position.set(x, y, z)
    }
  }
  setExaggeration(exag)

  return {
    group,
    setActive(id) {
      for (const m of markers) m.active = m.stop.id === id
    },
    setExaggeration,
    update(time, camera, distance, fogNear, fogFar) {
      const s = distance / 900
      for (const [i, m] of markers.entries()) {
        const a = m.active ? ACTIVE_SCALE : 1
        m.ring.scale.setScalar(RING_RADIUS * s * a)
        m.beam.scale.set(BEAM_WIDTH * s * a, BEAM_HEIGHT * s * (m.active ? 1.35 : 1), 1)
        m.beam.rotation.y = Math.atan2(camera.position.x - m.beam.position.x, camera.position.z - m.beam.position.z)
        for (const mat of [m.ringMat, m.beamMat]) {
          mat.uniforms.uTime.value = time + i * 0.77
          mat.uniforms.uIntensity.value = m.active ? 1.6 : 0.85
          mat.uniforms.uFogNear.value = fogNear
          mat.uniforms.uFogFar.value = fogFar
        }
      }
    },
    dispose() {
      ringGeom.dispose()
      beamGeom.dispose()
      for (const m of markers) {
        m.ringMat.dispose()
        m.beamMat.dispose()
      }
    },
  }
}
