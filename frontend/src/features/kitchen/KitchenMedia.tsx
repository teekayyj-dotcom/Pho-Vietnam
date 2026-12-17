import { Camera, CirclePlay } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

import { bunnyConfigured, bunnyVideo } from '@/lib/bunny'
import { prefersReducedMotion } from '@/lib/motion'
import { cn } from '@/lib/utils'

import type { MediaSpec } from './stages'

interface KitchenMediaProps {
  media: MediaSpec
  /** Dark panels get a teal placeholder with a hairline, light panels a sand one. */
  dark: boolean
  alt?: string
  /** Small label chip, bottom-left (e.g. the dish name). */
  caption?: ReactNode
  /** Drawn over the frame (the steam ribbons). */
  overlay?: ReactNode
  round?: boolean
  className?: string
}

/**
 * One frame of the kitchen story: a dish photo, a looping Bunny clip, or, until the asset exists, a tinted
 * placeholder. Always fills its box (the layout sizes the box), `object-cover`.
 */
export function KitchenMedia({ media, dark, alt = '', caption, overlay, round, className }: KitchenMediaProps) {
  const frame = cn('relative size-full overflow-hidden', round && 'rounded-full', className)

  let body: ReactNode
  if (media.videoId && bunnyConfigured) {
    body = <KitchenVideo videoId={media.videoId} />
  } else if (media.photo) {
    body = (
      <img
        src={media.photo.src}
        srcSet={media.photo.srcSet}
        sizes={round ? '160px' : '(min-width: 1024px) 45vw, 100vw'}
        width={media.photo.width}
        height={media.photo.height}
        alt={alt}
        loading="lazy"
        decoding="async"
        className="size-full object-cover"
        style={media.focus ? { objectPosition: media.focus } : undefined}
      />
    )
  } else {
    body = <Placeholder media={media} dark={dark} round={round} />
  }

  return (
    <div className={frame}>
      {body}
      {overlay}
      {caption ? (
        <span className="absolute bottom-3 left-3 bg-ink/85 px-2.5 py-1 font-caps text-[0.66rem] font-semibold tracking-[0.12em] text-steam uppercase lg:bottom-4 lg:left-4">
          {caption}
        </span>
      ) : null}
    </div>
  )
}

function Placeholder({ media, dark, round }: { media: MediaSpec; dark: boolean; round?: boolean }) {
  const Icon = media.type === 'video' ? CirclePlay : Camera
  const video = media.type === 'video'
  return (
    <div
      aria-hidden="true"
      className={cn(
        'flex size-full flex-col justify-between p-[clamp(0.75rem,1.4vw,1.25rem)] font-caps text-[0.68rem] leading-normal font-semibold tracking-[0.08em] uppercase',
        video ? 'bg-teal-night text-gold-pale' : 'bg-sand text-ink',
        video && dark && 'border border-gold-pale/35 bg-ink',
        round && 'items-center justify-center p-2 text-center',
      )}
    >
      <Icon className="size-6 shrink-0 lg:size-7" strokeWidth={1.4} />
      {import.meta.env.DEV && !round ? <span>{media.note}</span> : null}
    </div>
  )
}

/**
 * Muted looping clip. Nothing loads until the frame nears the viewport; it plays only while on screen and the tab
 * is visible. Reduced motion: the poster frame only.
 */
function KitchenVideo({ videoId }: { videoId: string }) {
  const ref = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = ref.current
    if (!video || prefersReducedMotion()) return
    video.muted = true
    let onScreen = false

    const sync = () => {
      if (onScreen && !document.hidden) {
        if (!video.src) video.src = bunnyVideo.mp4(videoId, 720)
        video.play().catch(() => {
          /* autoplay refused: the poster stays */
        })
      } else {
        video.pause()
      }
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry?.isIntersecting ?? false
        sync()
      },
      { rootMargin: '0px 25% 0px 25%' },
    )
    io.observe(video)
    document.addEventListener('visibilitychange', sync)
    return () => {
      io.disconnect()
      document.removeEventListener('visibilitychange', sync)
      video.pause()
    }
  }, [videoId])

  return (
    <video
      ref={ref}
      aria-hidden="true"
      tabIndex={-1}
      muted
      loop
      playsInline
      preload="none"
      poster={bunnyVideo.thumbnail(videoId)}
      disablePictureInPicture
      disableRemotePlayback
      className="pointer-events-none size-full object-cover"
    />
  )
}
