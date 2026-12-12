import { type Dish, dishes, dishesByProvince } from '@/content'

/*
 * The journey's beat plan (docs/map-learnings.md §4, content-flow §5). Pure data, no d3: safe in the
 * main bundle. One dish = one chapter. The scroll container holds one `[data-beat]` element per beat,
 * in this order, separated by transit spacers; each beat holds the camera while it fills the viewport,
 * and the camera travels while a transit spacer scrolls past.
 *
 *   intro (home, the book handoff hold) → ch1 … ch7 → overview (Nam Định → Lái Thiêu, with Hoàng Sa and
 *   Trường Sa) → ch8 … ch9 → finale (home; unlocks free explore on the same map)
 *
 * Chapters in the same province (Hà Nội 2–6, TP.HCM 8–9) share one camera target: the camera flies in
 * once, then only the active pin and the panel change (short spacers, no camera move).
 */

export type BeatKind = 'intro' | 'chapter' | 'overview' | 'finale'

export interface Beat {
  kind: BeatKind
  /** Province codes the camera frames (chapter: the dish's province; overview: from + to). */
  codes: readonly string[]
  /** Dish index (0-based) whose panel shows while this beat is the nearest one; -1 = intro card. */
  chapter: number
  /** Position along the dish sequence, for the steam trail (segment j is drawn by `dishFloat - j`). */
  dishFloat: number
  /** How strongly visited trail segments fade (1: older segments down to 15 %, 0: none). */
  trailFade: number
  /** Frame closer (smaller minimum span): the province hosts several dishes, so its pins spread out. */
  tight: boolean
  /** Beat element height in svh: it holds for (height − 100) svh. Intro: replaced by the handoff hold. */
  heightSvh: number
  /** Spacer after this beat (svh) while the camera travels to the next one; 0 after the last. */
  transitSvh: number
}

/** Tuning (svh). */
export const BEAT_SVH = { chapter: 135, overview: 125, finale: 160, intro: 100 } as const
export const TRANSIT_SVH = { travel: 90, sameProvince: 45, sea: 80 } as const

/** The long leg that pulls back over the East Sea (Biển Đông) to frame both archipelagos. */
export const SEA_LEG: readonly [string, string] = ['pho-nam-dinh', 'pho-chay-lai-thieu']

const isSeaLeg = (a: Dish | undefined, b: Dish) => a?.id === SEA_LEG[0] && b.id === SEA_LEG[1]

function buildBeats(): Beat[] {
  const out: Omit<Beat, 'transitSvh'>[] = [
    { kind: 'intro', codes: [], chapter: -1, dishFloat: 0, trailFade: 1, tight: false, heightSvh: BEAT_SVH.intro },
  ]
  dishes.forEach((d, i) => {
    const prev = dishes[i - 1]
    if (prev && isSeaLeg(prev, d)) {
      out.push({
        kind: 'overview',
        codes: [prev.provinceCode, d.provinceCode],
        // The destination's panel takes over halfway through the pull-back.
        chapter: i,
        dishFloat: i - 0.5,
        trailFade: 1,
        tight: false,
        heightSvh: BEAT_SVH.overview,
      })
    }
    out.push({
      kind: 'chapter',
      codes: [d.provinceCode],
      chapter: i,
      dishFloat: i,
      trailFade: 1,
      tight: (dishesByProvince.get(d.provinceCode)?.length ?? 0) > 1,
      heightSvh: BEAT_SVH.chapter,
    })
  })
  const last = dishes.length - 1
  // The finale keeps the last chapter's panel until explore unlocks (the driver decides when it has settled).
  out.push({ kind: 'finale', codes: [], chapter: last, dishFloat: last, trailFade: 0.3, tight: false, heightSvh: BEAT_SVH.finale })

  return out.map((b, i) => {
    const next = out[i + 1]
    let transitSvh = 0
    if (next) {
      const same = b.kind === 'chapter' && next.kind === 'chapter' && b.codes[0] === next.codes[0]
      transitSvh = same ? TRANSIT_SVH.sameProvince : b.kind === 'overview' || next.kind === 'overview' ? TRANSIT_SVH.sea : TRANSIT_SVH.travel
    }
    return { ...b, transitSvh }
  })
}

export const BEATS: readonly Beat[] = buildBeats()

/** Index in BEATS of each dish's chapter beat (for "jump to chapter"). */
export const CHAPTER_BEAT_INDEX: readonly number[] = dishes.map((_, i) =>
  BEATS.findIndex((b) => b.kind === 'chapter' && b.chapter === i),
)

export const FINALE_BEAT_INDEX = BEATS.length - 1
