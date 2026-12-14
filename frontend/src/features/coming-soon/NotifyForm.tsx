import { useId, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

import { NOTIFY_ENDPOINT, NOTIFY_FORM_NAME } from './config'

type Status = 'idle' | 'invalid' | 'sending' | 'done' | 'error'

async function send(form: HTMLFormElement): Promise<void> {
  const body = new URLSearchParams()
  for (const [key, value] of new FormData(form)) body.append(key, String(value))

  // `vite dev` has no form handler: pretend, so the states can be designed and tested locally.
  if (import.meta.env.DEV && !import.meta.env.VITE_NOTIFY_ENDPOINT) {
    console.info('[notify] dev mode, not sent:', Object.fromEntries(body))
    await new Promise((resolve) => setTimeout(resolve, 700))
    return
  }

  // Netlify Forms takes url-encoded bodies only (no JSON).
  const res = await fetch(NOTIFY_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  })
  if (!res.ok) throw new Error(`notify: HTTP ${res.status}`)
}

/**
 * "Notify me": email in a steam pill with a teal-deep button, as in the layout reference.
 * Our own validation (`noValidate`), so messages follow the page language instead of the browser's.
 * Spam: Netlify's honeypot field. The visitor's page language is sent along, so news goes out in it.
 */
export function NotifyForm({ className }: { className?: string }) {
  const { t, i18n } = useTranslation()
  const [status, setStatus] = useState<Status>('idle')
  const inputRef = useRef<HTMLInputElement>(null)
  const doneRef = useRef<HTMLParagraphElement>(null)
  const inputId = useId()
  const hintId = useId()
  const messageId = useId()

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (status === 'sending') return
    const input = inputRef.current
    if (!input) return
    input.value = input.value.trim()
    if (!input.value || !input.checkValidity()) {
      setStatus('invalid')
      input.focus()
      return
    }
    setStatus('sending')
    try {
      await send(event.currentTarget)
      setStatus('done')
      // The form is replaced by the thank-you line: move focus there so keyboard users are not lost.
      requestAnimationFrame(() => doneRef.current?.focus())
    } catch {
      setStatus('error')
    }
  }

  if (status === 'done') {
    return (
      <p
        ref={doneRef}
        tabIndex={-1}
        role="status"
        className={cn(
          'mx-auto max-w-md rounded-2xl bg-steam/10 px-6 py-3.5 text-center text-[0.95rem] leading-snug text-steam ring-1 ring-gold-pale/35 outline-none',
          className,
        )}
      >
        {t('comingSoon.notify.done')}
      </p>
    )
  }

  const invalid = status === 'invalid'
  const message =
    status === 'invalid' ? t('comingSoon.notify.invalid') : status === 'error' ? t('comingSoon.notify.error') : ''

  return (
    <form
      name={NOTIFY_FORM_NAME}
      method="POST"
      action={NOTIFY_ENDPOINT}
      data-netlify="true"
      netlify-honeypot="bot-field"
      noValidate
      onSubmit={onSubmit}
      className={cn('mx-auto w-full max-w-md', className)}
    >
      <input type="hidden" name="form-name" value={NOTIFY_FORM_NAME} />
      <input type="hidden" name="lang" value={i18n.resolvedLanguage ?? 'en'} />
      <p hidden>
        <label>
          Leave this empty: <input name="bot-field" tabIndex={-1} autoComplete="off" />
        </label>
      </p>

      <label htmlFor={inputId} className="sr-only">
        {t('comingSoon.notify.label')}
      </label>
      <div
        className={cn(
          'flex items-center gap-1 rounded-full bg-steam p-1 pl-5 shadow-[0_12px_32px_-18px_var(--color-teal-night)] ring-2 ring-transparent',
          'transition-[box-shadow] duration-300 ease-(--ease-silk) focus-within:ring-gold-pale',
          invalid && 'ring-plum focus-within:ring-plum',
        )}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="email"
          name="email"
          required
          autoComplete="email"
          inputMode="email"
          spellCheck={false}
          placeholder={t('comingSoon.notify.placeholder')}
          aria-invalid={invalid || undefined}
          aria-describedby={`${messageId} ${hintId}`}
          onChange={() => {
            if (status === 'invalid' || status === 'error') setStatus('idle')
          }}
          className="h-11 min-w-0 flex-1 [@media(max-height:440px)]:h-9 bg-transparent text-[0.95rem] text-ink outline-none placeholder:text-ink-soft"
        />
        <button
          type="submit"
          aria-disabled={status === 'sending' || undefined}
          className={cn(
            'h-11 shrink-0 rounded-full [@media(max-height:440px)]:h-9 bg-teal-deep px-5 text-[0.78rem] font-semibold tracking-[0.12em] text-steam uppercase',
            'transition-colors duration-300 ease-(--ease-silk) hover:bg-teal-night',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-pale',
            status === 'sending' && 'cursor-wait opacity-80',
          )}
        >
          {status === 'sending' ? t('comingSoon.notify.sending') : t('comingSoon.notify.submit')}
        </button>
      </div>

      {/*
        One slot under the pill: the privacy note, or the error in its place (the page is one screen tall, so
        nothing gets a line of its own). The alert is always rendered, empty when calm, so screen readers
        announce it when it appears. On short screens the note is screen-reader-only and the slot keeps one line.
      */}
      <div className="relative mt-2 min-h-[1.3em]">
        <p
          id={messageId}
          role="alert"
          className="absolute inset-x-0 top-0 text-center text-[0.85rem] leading-snug text-gold-pale empty:hidden"
        >
          {message}
        </p>
        <p
          id={hintId}
          className={cn(
            'mx-auto text-center text-[clamp(0.68rem,3vw,0.78rem)] leading-relaxed whitespace-pre-line text-steam/80 [@media(max-height:600px)]:sr-only',
            message && 'invisible',
          )}
        >
          {t('comingSoon.notify.privacy')}
        </p>
      </div>
    </form>
  )
}
