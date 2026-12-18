import { useEffect, useRef, type RefObject } from 'react'

import { addLoadTask } from '@/features/loader/preload'
import { bunnyConfigured, bunnyVideo } from '@/lib/bunny'
import { prefersReducedMotion } from '@/lib/motion'
import { cn } from '@/lib/utils'

type Props = {
  /** Bunny Stream video GUID. */
  videoId: string
  /** Start playback only once this is true (e.g. after the loading screen). Default: true. */
  play?: boolean
  /**
   * Play with sound. Browsers refuse audible autoplay until the visitor has interacted with the page; then
   * the video plays muted and its sound comes on at the first click, tap or key press. Default: false.
   */
  sound?: boolean
  /** Told whether the sound is actually heard (false while muted, refused or paused). */
  onAudibleChange?: (audible: boolean) => void
  /** Receives the <video> element (e.g. for a sound toggle that must unmute inside its own click). */
  mediaRef?: RefObject<HTMLVideoElement | null>
  className?: string
}

/** Events that count as user activation (HTML spec): after one of them, audible playback is allowed. */
const ACTIVATION_EVENTS = ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'] as const

/** A gesture on an element marked with this attribute (the sound toggle) does not unmute: it decides itself. */
const SOUND_CONTROL = '[data-sound-control]'

/** Bunny's HLS ladder tops out at 1080p; the progressive MP4s at 1080p too. */
const MAX_HEIGHT = 1080

/** Seconds of stall (playing wanted, no data) after which the locked rendition gives way to adaptive streaming. */
const STALL_S = 2.5
/** Fatal network errors retried before falling back to the progressive MP4. */
const NETWORK_RETRIES = 2

/** A slow or data-saving connection, where it reports one (Chrome, Android): start small and stay adaptive. */
function slowNetwork(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  return !!c && (c.saveData === true || /(^|-)(2g|3g)$/.test(c.effectiveType ?? ''))
}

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
 * Unreliable networks (client feedback 2026-12-18: "the video loads sometimes, depending on the network"): the lock
 * is only a start. On a slow or data-saving connection it starts at 480p and stays adaptive; anywhere, if playback
 * stalls for STALL_S the lock is released so hls.js steps down instead of waiting for sharp frames that never
 * come; fatal network errors are retried and media errors recovered before falling back to the MP4.
 *
 * Reduced motion: only the poster frame is shown and no video is loaded.
 * Pauses while off-screen or while the tab is hidden.
 */
export function BunnyBackgroundVideo({ videoId, play = true, sound = false, onAudibleChange, mediaRef, className }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const onAudibleRef = useRef(onAudibleChange)
  useEffect(() => {
    onAudibleRef.current = onAudibleChange
  }, [onAudibleChange])
  const reduced = prefersReducedMotion()
  const enabled = bunnyConfigured && !reduced

  // Attach the source and let the loading screen wait for the first playable (sharp) data.
  useEffect(() => {
    const video = videoRef.current
    if (!video || !enabled) return
    video.muted = true // set the property too: autoplay policies check it, not the attribute

    const slow = slowNetwork()
    const target = slow ? 480 : Math.min(neededHeight(video), MAX_HEIGHT)
    const mp4 = bunnyVideo.mp4(videoId, target > 720 ? 1080 : target > 480 ? 720 : 480)
    let destroyed = false
    let hls: { destroy(): void } | null = null
    let stallTimer = 0
    let unlock: (() => void) | null = null
    // Playing is wanted but no data comes: after STALL_S, let the stream step down (once).
    const onWaiting = () => {
      window.clearTimeout(stallTimer)
      stallTimer = window.setTimeout(() => unlock?.(), STALL_S * 1000)
    }
    const onFlowing = () => window.clearTimeout(stallTimer)
    video.addEventListener('waiting', onWaiting)
    video.addEventListener('stalled', onWaiting)
    video.addEventListener('playing', onFlowing)
    video.addEventListener('timeupdate', onFlowing)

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
            // blurry segments already buffered are what shows when the visitor scrolls to the video. On a slow
            // connection it stays adaptive from the start, and a stall releases the lock (`unlock`).
            if (!slow) instance.loadLevel = pick.index
          }
          instance.startLoad()
        })
        unlock = () => {
          unlock = null
          instance.loadLevel = -1
          instance.nextLoadLevel = 0
        }
        let retries = 0
        instance.on(Hls.Events.ERROR, (_event, data) => {
          if (!data.fatal) return
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR && retries < NETWORK_RETRIES) {
            retries += 1
            unlock?.()
            instance.startLoad()
            return
          }
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR && retries < NETWORK_RETRIES) {
            retries += 1
            instance.recoverMediaError()
            return
          }
          instance.destroy()
          hls = null
          unlock = null
          video.src = slow ? bunnyVideo.mp4(videoId, 480) : mp4
        })
        instance.loadSource(bunnyVideo.hls(videoId))
        instance.attachMedia(video)
      })
      .catch(() => {
        if (!destroyed) video.src = mp4
      })

    return () => {
      destroyed = true
      window.clearTimeout(stallTimer)
      video.removeEventListener('waiting', onWaiting)
      video.removeEventListener('stalled', onWaiting)
      video.removeEventListener('playing', onFlowing)
      video.removeEventListener('timeupdate', onFlowing)
      hls?.destroy()
      video.removeAttribute('src')
      video.load()
    }
  }, [videoId, enabled])

  // Play only when allowed, on screen and the tab is visible; with sound when asked and the browser allows it.
  useEffect(() => {
    const video = videoRef.current
    if (!video || !enabled) return
    let onScreen = true
    let disposed = false
    let waitingForGesture = false

    const report = () => onAudibleRef.current?.(!video.muted && !video.paused)

    const stopWaiting = () => {
      if (!waitingForGesture) return
      waitingForGesture = false
      for (const type of ACTIVATION_EVENTS) document.removeEventListener(type, onGesture, true)
    }
    const waitForGesture = () => {
      if (waitingForGesture) return
      waitingForGesture = true
      for (const type of ACTIVATION_EVENTS) document.addEventListener(type, onGesture, true)
    }
    function onGesture(event: Event) {
      if (event.target instanceof Element && event.target.closest(SOUND_CONTROL)) return
      stopWaiting()
      sync()
    }

    const sync = () => {
      if (!(play && onScreen && !document.hidden)) {
        video.pause()
        report()
        return
      }
      video.muted = !sound
      video
        .play()
        .then(() => {
          if (!disposed) report()
        })
        .catch(() => {
          if (disposed) return
          if (!video.muted) {
            // Audible autoplay refused: play muted now, unmute at the visitor's first gesture.
            video.muted = true
            waitForGesture()
            video
              .play()
              .catch(() => {
                /* autoplay refused altogether (e.g. Low Power Mode): the poster stays */
              })
              .finally(() => {
                if (!disposed) report()
              })
          } else {
            report()
          }
        })
    }

    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true
      sync()
    })
    // Watch the enclosing section, not the video: a fixed-position video (still-video parallax) is always
    // "on screen" by its own box, even when its section has scrolled away and clips it out.
    observer.observe(video.closest('section') ?? video)
    document.addEventListener('visibilitychange', sync)
    if (!sound) stopWaiting()
    sync()

    return () => {
      disposed = true
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
      stopWaiting()
    }
  }, [play, sound, enabled])

  if (!bunnyConfigured) return null

  return (
    <video
      ref={(el) => {
        videoRef.current = el
        if (mediaRef) mediaRef.current = el
      }}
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
