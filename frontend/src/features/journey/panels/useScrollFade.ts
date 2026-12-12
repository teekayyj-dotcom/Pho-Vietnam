import { type RefObject, useEffect, useState } from 'react'

export interface ScrollFade {
  /** The content is taller than the box: the box scrolls on its own. */
  overflows: boolean
  /** Scrolled to (or within a few px of) the end. */
  atEnd: boolean
}

/**
 * Watches a scroll box. While its content fits, nothing changes and wheel / touch scroll passes through
 * to the page (the journey is scroll-driven). Only when it overflows does the caller mark it
 * `data-lenis-prevent` so it can be scrolled, and fade its bottom edge until the end is reached.
 */
/** `resetKey`: change it when the scroll box element itself is swapped (e.g. a layout change). */
export function useScrollFade(ref: RefObject<HTMLElement | null>, resetKey?: unknown): ScrollFade {
  const [state, setState] = useState<ScrollFade>({ overflows: false, atEnd: true })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => {
      const overflows = el.scrollHeight - el.clientHeight > 2
      const atEnd = !overflows || el.scrollTop + el.clientHeight >= el.scrollHeight - 4
      setState((s) => (s.overflows === overflows && s.atEnd === atEnd ? s : { overflows, atEnd }))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    for (const child of el.children) ro.observe(child)
    el.addEventListener('scroll', measure, { passive: true })
    return () => {
      ro.disconnect()
      el.removeEventListener('scroll', measure)
    }
  }, [ref, resetKey])

  return state
}
