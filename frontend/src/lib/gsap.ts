/**
 * The ONLY place that imports GSAP plugins and registers them.
 * Everything else imports `gsap` / `ScrollTrigger` / `useGSAP` from here.
 */
import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin'
import { MorphSVGPlugin } from 'gsap/MorphSVGPlugin'
import { Observer } from 'gsap/Observer'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText, DrawSVGPlugin, MorphSVGPlugin, Observer)

gsap.defaults({ ease: 'power2.out', duration: 0.6 })

/** Shared easing vocabulary (docs/architecture.md §7.5). No elastic/bounce except the dewdrop condense. */
export const EASE = {
  reveal: 'power1.out',
  revealSoft: 'sine.out',
  ambient: 'sine.inOut',
  dewdrop: 'back.out(1.4)',
} as const

export { DrawSVGPlugin, gsap, MorphSVGPlugin, Observer, ScrollTrigger, SplitText, useGSAP }
