import { cn } from '@/lib/utils'

// Phase 0 setup check: tokens, fonts and the `.stage` remap. Placeholder, not the real hero.

const swatches = [
  'cream',
  'sand-light',
  'sand',
  'sand-gold',
  'gold-pale',
  'gold',
  'gold-deep',
  'teal-wash',
  'teal-glow',
  'teal',
  'teal-deep',
  'teal-night',
  'ink',
  'ink-soft',
  'plum',
  'plum-deep',
  'steam',
] as const

function StyleguidePage() {
  return (
    <main className="min-h-svh">
      <section className="stage flex flex-col items-center gap-4 px-6 py-24 text-center">
        <p className="font-caps text-sm font-medium uppercase leading-[1.3] tracking-[0.3em] text-gold-pale">
          Bangkok, 22–23/12/2026
        </p>
        <h1 className="font-display text-4xl font-bold leading-[1.15] text-gold md:text-6xl">
          PHỞ Việt Nam · A Heritage Journey
        </h1>
        <p className="font-script text-4xl leading-[1.4] text-steam">Hành trình di sản</p>
      </section>

      <section className="mx-auto flex max-w-5xl flex-col gap-10 px-6 py-16">
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6 lg:grid-cols-9">
          {swatches.map((name) => (
            <li key={name} className="flex flex-col gap-1">
              <span
                className={cn(
                  'block h-12 rounded-md border',
                  name === 'cream' || name === 'steam' ? 'border-ink/20' : 'border-transparent',
                )}
                style={{ backgroundColor: `var(--color-${name})` }}
              />
              <span className="text-xs font-medium tabular-nums tracking-[0.08em] text-ink-soft">
                {name}
              </span>
            </li>
          ))}
        </ul>

        <div className="flex flex-col gap-3 rounded-lg bg-card p-6">
          <p className="text-xl text-ink">Phở Nam Định · Hành trình di sản · Ở ệ ả ơ ư ạ</p>
          <p lang="th" className="text-xl text-ink">
            สวัสดี ไอน้ำหอมกรุ่น
          </p>
          <p className="font-script text-3xl leading-[1.4] text-gold-deep">Xin chào, Bangkok</p>
          <div className="flex gap-3 pt-2">
            <span className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
              Primary
            </span>
            <span className="rounded-md bg-secondary px-4 py-2 text-sm font-medium text-secondary-foreground">
              Secondary
            </span>
          </div>
        </div>
      </section>
    </main>
  )
}

export default StyleguidePage
