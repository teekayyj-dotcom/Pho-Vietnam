import { useEffect, useRef } from 'react'

import { addLoadTask } from '@/features/loader/preload'
import { bunnyConfigured, bunnyVideo } from '@/lib/bunny'
import { prefersReducedMotion } from '@/lib/motion'
import { cn } from '@/lib/utils'

type Props = {
  /** Bunny Stream video GUID. */
  videoId: string
  /** Start playback only once this is true (e.g. after the loading screen). Default: true. */
  play?: boolean
  className?: string
}

/** Bunny's HLS ladder tops out at 1080p; the progressive MP4s at 1080p too. */
const MAX_HEIGHT = 1080

/**
 * Rendition height the element actually needs on screen. The video is `object-cover`, so a 16:9 frame
 * must cover both the box's height and its width, at the device pixel ratio (capped at 2: more is wasted
 * bandwidth for a background).
 */
function neededHeight(el: HTMLElement): number {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = el.clientWidth || window.innerWidth
  const h = el.clientHeight || window.innerHeight
  return Math.max(h, (w * 9) / 16) * dpr
}

/**
 * Muted, looping, full-bleed background video from Bunny Stream.
 *
 * Sharp from the first frame: plain adaptive streaming starts at the lowest rendition and steps up, which
 * shows as a blurry opening. Here hls.js loads only the rendition the screen needs (locked: it never steps
 * down to a softer one), buffers well ahead, and the loading screen waits (up to its hard cap)
 * until that first segment can play. Where hls.js cannot run (old iOS), a progressive MP4 of the right size
 * is used instead of native HLS, for the same reason.
 *
 * Reduced motion: only the poster frame is shown and no video is loaded.
 * Pauses while off-screen or while the tab is hidden.
 */
export function BunnyBackgroundVideo({ videoId, play = true, className }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const reduced = prefersReducedMotion()
  const enabled = bunnyConfigured && !reduced

  // Attach the source and let the loading screen wait for the first playable (sharp) data.
  useEffect(() => {
    const video = videoRef.current
    if (!video || !enabled) return
    video.muted = true // set the property too: autoplay policies check it, not the attribute

    const target = Math.min(neededHeight(video), MAX_HEIGHT)
    const mp4 = bunnyVideo.mp4(videoId, target > 720 ? 1080 : target > 480 ? 720 : 480)
    let destroyed = false
    let hls: { destroy(): void } | null = null

    addLoadTask(
      new Promise<void>((resolve) => {
        const settle = () => {
          video.removeEventListener('canplay', settle)
          video.removeEventListener('error', settle)
          resolve()
        }
        video.addEventListener('canplay', settle)
        video.addEventListener('error', settle)
      }),
    )

    import('hls.js/light')
      .then(({ default: Hls }) => {
        if (destroyed) return
        if (!Hls.isSupported()) {
          video.src = mp4
          return
        }
        const instance = new Hls({
          // Nothing loads until the start rendition is chosen (MANIFEST_PARSED below).
          autoStartLoad: false,
          // We pick the start rendition ourselves; the screen-size cap would only lower it.
          capLevelToPlayerSize: false,
          testBandwidth: false,
          startFragPrefetch: true,
          // Buffer well ahead, so the clip is already downloaded (sharp) by the time it is scrolled to.
          maxBufferLength: 60,
        })
        hls = instance

        instance.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
          // Smallest rendition that covers the screen, else the largest there is.
          const levels = data.levels.map((level, index) => ({ index, height: level.height }))
          const sorted = [...levels].sort((a, b) => a.height - b.height)
          const pick = sorted.find((level) => level.height >= target) ?? sorted[sorted.length - 1]
          if (pick) {
            instance.startLevel = pick.index
            // Lock it (manual level: ABR off). Left to ABR, one slow early segment drops it to 480p and the
            // blurry segments already buffered are what shows when the visitor scrolls to the video. A slow
            // network now waits for sharp frames instead of showing soft ones.
            instance.loadLevel = pick.index
          }
          instance.startLoad()
        })
        instance.on(Hls.Events.ERROR, (_event, data) => {
          if (!data.fatal) return
          instance.destroy()
          hls = null
          video.src = mp4
        })
        instance.loadSource(bunnyVideo.hls(videoId))
        instance.attachMedia(video)
      })
      .catch(() => {
        if (!destroyed) video.src = mp4
      })

    return () => {
      destroyed = true
      hls?.destroy()
      video.removeAttribute('src')
      video.load()
    }
  }, [videoId, enabled])

  // Play only when allowed, on screen and the tab is visible.
  useEffect(() => {
    const video = videoRef.current
    if (!video || !enabled) return
    let onScreen = true

    const sync = () => {
      if (play && onScreen && !document.hidden) {
        video.play().catch(() => {
          /* autoplay refused (e.g. Low Power Mode): the poster stays */
        })
      } else {
        video.pause()
      }
    }

    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true
      sync()
    })
    // Watch the enclosing section, not the video: a fixed-position video (still-video parallax) is always
    // "on screen" by its own box, even when its section has scrolled away and clips it out.
    observer.observe(video.closest('section') ?? video)
    document.addEventListener('visibilitychange', sync)
    sync()

    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
    }
  }, [play, enabled])

  if (!bunnyConfigured) return null

  return (
    <video
      ref={videoRef}
      aria-hidden="true"
      tabIndex={-1}
      muted
      loop
      playsInline
      preload={enabled ? 'auto' : 'none'}
      poster={bunnyVideo.thumbnail(videoId)}
      disablePictureInPicture
      disableRemotePlayback
      className={cn('pointer-events-none h-full w-full object-cover', className)}
    />
  )
}
