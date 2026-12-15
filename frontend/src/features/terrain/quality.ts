/**
 * Render quality tier for the terrain scene, shared by the scene (loop, post, pixel ratio), the terrain mesh
 * (grid density), the heightmap loader (full or small file) and the markers.
 *
 *   high: desktop / capable devices: full mesh, soft post pass allowed, pixel ratio ≤ 1.5.
 *   low:  phones, low-end devices, reduced data, or a device that cannot hold the frame rate: ~¼ mesh,
 *         no post-processing, pixel ratio 1, small heightmap.
 *
 * Detection is a first guess; the scene may downgrade high → low at runtime when frames are slow (never upgrades).
 */
export type QualityTier = 'high' | 'low'

export function detectQualityTier(): QualityTier {
  if (typeof window === 'undefined') return 'high'
  const q = new URLSearchParams(window.location.search).get('quality')
  if (q === 'low' || q === 'high') return q
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }
  const coarse = window.matchMedia('(pointer: coarse)').matches
  const small = Math.min(window.screen.width, window.screen.height) < 768
  const fewCores = (navigator.hardwareConcurrency ?? 8) <= 4
  const lowMemory = (nav.deviceMemory ?? 8) <= 4
  const saveData = nav.connection?.saveData === true
  return (coarse && small) || fewCores || lowMemory || saveData ? 'low' : 'high'
}
