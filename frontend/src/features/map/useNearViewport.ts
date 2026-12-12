import { type RefObject, useEffect, useState } from 'react'

/** True once the element comes within `rootMargin` of the viewport (stays true). Used to lazy-load the map. */
export function useNearViewport<T extends Element>(ref: RefObject<T | null>, rootMargin = '100%'): boolean {
  // Without IntersectionObserver (very old browsers) load immediately.
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    const el = ref.current
    if (!el || near) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true)
          io.disconnect()
        }
      },
      { rootMargin },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [ref, rootMargin, near])

  return near
}
