/**
 * Bunny Stream playback URLs. Playback only: the library ID and CDN hostname are public (they are in
 * every video URL). The library API key can upload and delete videos, so it never goes in the frontend.
 * Set both values in `frontend/.env.local` for dev and in Netlify → Environment variables for builds.
 */
const LIBRARY_ID = import.meta.env.VITE_BUNNY_LIBRARY_ID?.trim() || ''
const CDN_HOSTNAME = (import.meta.env.VITE_BUNNY_CDN_HOSTNAME?.trim() || '').replace(/^https?:\/\//, '').replace(/\/+$/, '')

export const bunnyConfigured = CDN_HOSTNAME !== ''

if (import.meta.env.DEV && !bunnyConfigured) {
  console.warn('[bunny] VITE_BUNNY_CDN_HOSTNAME is not set: Bunny Stream videos will not load.')
}

export const bunnyLibraryId = LIBRARY_ID

function base(videoId: string): string {
  return `https://${CDN_HOSTNAME}/${videoId}`
}

export const bunnyVideo = {
  /** Adaptive HLS master playlist (240p–1080p). */
  hls: (videoId: string) => `${base(videoId)}/playlist.m3u8`,
  /** Progressive MP4 (needs "MP4 fallback" on in the library; this video has 360p–1080p). */
  mp4: (videoId: string, height: 360 | 480 | 720 | 1080 = 720) => `${base(videoId)}/play_${height}p.mp4`,
  /** Poster frame. */
  thumbnail: (videoId: string) => `${base(videoId)}/thumbnail.jpg`,
}
