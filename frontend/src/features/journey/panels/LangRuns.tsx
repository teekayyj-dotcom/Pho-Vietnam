import { parseLangRuns } from '@/lib/text'

/** Renders `<vi>…</vi>` runs of a locale string with lang="vi" (same as JourneySection's helper). */
export function LangRuns({ text }: { text: string }) {
  return (
    <>
      {parseLangRuns(text).map((run, i) =>
        run.lang ? (
          <span key={i} lang={run.lang}>
            {run.text}
          </span>
        ) : (
          run.text
        ),
      )}
    </>
  )
}
