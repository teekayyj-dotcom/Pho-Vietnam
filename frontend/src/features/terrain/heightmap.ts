/**
 * vn-height.png → metres on the CPU (contract.ts: 'rg16', metres = R * 256 + G - 32768, sea = 0 m).
 * The PNG is decoded without colour conversion or premultiplication so the bytes arrive untouched.
 * Two files, same bbox and encoding: the full grid (0.0125°/px, tier 'high') and a half grid (0.025°/px, 2×2 mean,
 * tier 'low' = phones: ¼ the bytes to fetch and decode, ¼ the mesh). Each heightfield carries its own meta, so
 * every consumer must read degPerPx / width / height from `hf.meta`, never from the contract constants.
 * Memoised per tier: one fetch + decode per page load.
 */
import heightSmUrl from '@/assets/geo/vn-height-sm.png?url'
import metaSmJson from '@/assets/geo/vn-height-sm.json'
import heightUrl from '@/assets/geo/vn-height.png?url'
import metaJson from '@/assets/geo/vn-height.json'

import { decodeHeight, type HeightmapMeta } from './contract'
import type { QualityTier } from './quality'

export interface Heightfield {
  meta: HeightmapMeta
  /** Row-major, row 0 = north, metres. */
  data: Float32Array
  /** Bilinear height in metres at lon/lat (0 outside the grid). */
  sample(lon: number, lat: number): number
  /** Highest of the four pixel centres around lon/lat: an upper bound for the terrain mesh there. */
  sampleMax(lon: number, lat: number): number
}

const FILES: Record<QualityTier, { url: string; meta: HeightmapMeta }> = {
  high: { url: heightUrl, meta: metaJson as HeightmapMeta },
  low: { url: heightSmUrl, meta: metaSmJson as HeightmapMeta },
}

async function decode(url: string, meta: HeightmapMeta): Promise<Float32Array> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Failed to load heightmap: ${res.status}`)
  const bitmap = await createImageBitmap(await res.blob(), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
  })
  const { width, height } = bitmap
  if (width !== meta.width || height !== meta.height) {
    bitmap.close()
    throw new Error(`Heightmap is ${width}×${height}, meta says ${meta.width}×${meta.height}`)
  }
  let pixels: Uint8ClampedArray
  if (typeof OffscreenCanvas !== 'undefined') {
    const ctx = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('2D canvas unavailable')
    ctx.drawImage(bitmap, 0, 0)
    pixels = ctx.getImageData(0, 0, width, height).data
  } else {
    const c = document.createElement('canvas')
    c.width = width
    c.height = height
    const ctx = c.getContext('2d', { willReadFrequently: true })
    if (!ctx) throw new Error('2D canvas unavailable')
    ctx.drawImage(bitmap, 0, 0)
    pixels = ctx.getImageData(0, 0, width, height).data
  }
  bitmap.close()
  const out = new Float32Array(width * height)
  for (let i = 0; i < out.length; i++) out[i] = decodeHeight(pixels[i * 4], pixels[i * 4 + 1])
  return out
}

function makeField(meta: HeightmapMeta, data: Float32Array): Heightfield {
  const { west, north, width: W, height: H, degPerPx: d } = meta
  const at = (c: number, r: number) =>
    data[Math.min(H - 1, Math.max(0, r)) * W + Math.min(W - 1, Math.max(0, c))]
  /** Continuous pixel coordinates (pixel centres at integers). */
  const px = (lon: number, lat: number): [number, number] => [(lon - west) / d - 0.5, (north - lat) / d - 0.5]
  const inside = (fx: number, fy: number) => fx > -1 && fy > -1 && fx < W && fy < H
  return {
    meta,
    data,
    sample(lon, lat) {
      const [fx, fy] = px(lon, lat)
      if (!inside(fx, fy)) return 0
      const c = Math.floor(fx)
      const r = Math.floor(fy)
      const tx = fx - c
      const ty = fy - r
      const top = at(c, r) * (1 - tx) + at(c + 1, r) * tx
      const bottom = at(c, r + 1) * (1 - tx) + at(c + 1, r + 1) * tx
      return top * (1 - ty) + bottom * ty
    },
    sampleMax(lon, lat) {
      const [fx, fy] = px(lon, lat)
      if (!inside(fx, fy)) return 0
      const c = Math.floor(fx)
      const r = Math.floor(fy)
      return Math.max(at(c, r), at(c + 1, r), at(c, r + 1), at(c + 1, r + 1))
    },
  }
}

const cache = new Map<QualityTier, Promise<Heightfield>>()

/** Heightfield for a quality tier (default 'high' = full grid; 'low' = half grid). */
export function loadHeightfield(tier: QualityTier = 'high'): Promise<Heightfield> {
  let p = cache.get(tier)
  if (!p) {
    const { url, meta } = FILES[tier]
    p = decode(url, meta)
      .then((data) => makeField(meta, data))
      .catch((err: unknown) => {
        cache.delete(tier)
        throw err
      })
    cache.set(tier, p)
  }
  return p
}
