# Coming-soon page

The pre-launch page at `/:lang/coming-soon`: a one-screen teal stage with the logo, a countdown to the event and a "notify me" email form.
Built 2026-12-13 on branch `feature/coming-soon` (first commit `bdcdb61`), after a layout reference supplied by the client
(centred logo, big title, lead, countdown, email pill, icon row), set in the official identity (architecture §8).
Route and deployment notes: architecture §4.1 and §11.

**Status (2026-12-13):** built and verified. The "explore the journey" link and the icon row are **temporarily off** (§7).
The opening hour, the owner of the email list and the Netlify form setting are still open (§11).

## 1. Files

| File | Role |
|---|---|
| `frontend/src/pages/ComingSoonPage.tsx` | The page: layout, entrance and ambient motion, scroll lock, tab title. Lazy chunk (≈ 4 KB gz) |
| `frontend/src/features/coming-soon/config.ts` | Event dates, pre-launch switch, form name and endpoint (all overridable, §9) |
| `frontend/src/features/coming-soon/useCountdown.ts` | Shared one-second clock and the pure `countdownAt()` (phases, d/h/m/s) |
| `frontend/src/features/coming-soon/Countdown.tsx` | The countdown display and its accessible text |
| `frontend/src/features/coming-soon/NotifyForm.tsx` | The email form: validation, states, Netlify post |
| `frontend/src/features/coming-soon/ShareActions.tsx`, `ics.ts` | Share / copy link / add-to-calendar row and the `.ics` builder. **Not rendered at the moment** (§7) |
| `frontend/src/features/coming-soon/comingSoon.css` | Page-only CSS: stage gradient, scroll lock, gold numerals, digit tick, logo glow |
| `frontend/public/__forms.html` | Hidden static copy of the form, so Netlify registers it at deploy time (§6) |
| `frontend/src/vite-env.d.ts` | Types for the `VITE_*` variables |
| `frontend/src/i18n/locales/{en,th,vi}.json` → `comingSoon.*` | All copy (§8) |

Routing: `App.tsx` adds the route, and in pre-launch mode makes every `/:lang` page land on it. `LangLayout.tsx` hides the site header on this route
(the page has its own language switch).

## 2. Layout and identity

Top to bottom, centred in one column:

1. **Kicker**: `hero.kicker` (*BANGKOK, 22–23/12/2026*), Montserrat 500 caps, tracking 0.3em, `gold-pale`.
2. **Logo**: `logo-dark-rim.webp`, the dark-ground logo whose PHỞ and bowl carry a hairline cream rim, over a soft cream radial glow (`.cs-logo::before`) that lifts
   the teal PHỞ off the stage. The logo is always the artwork, never live text (§8.3). *The webp and its CSS are not committed yet (§11).*
3. **Title** (`h1`): the phase title (*Sắp ra mắt / Coming soon / เร็ว ๆ นี้*), Montserrat 700 caps, tracking 0.06em, `steam`, line-height 1.3 (Vietnamese stacked marks on capitals).
4. **Lead**: one or two lines, `steam/90`, `text-balance`.
5. **Countdown**: days : hours : minutes : seconds. Montserrat 700 tabular numerals with `--gradient-gold` (the token reserved for large numerals on teal),
   colons in `gold-pale/45`, caps labels in `gold-pale`. A changed digit settles in with a 560 ms drop (`.cs-digit-tick`, no bounce).
6. **Email pill**: `steam` pill, `teal-deep` button (steam text), focus ring `gold-pale`, error ring `plum`. Under it, one line holds the privacy note, or an error in its place.
7. **Language switch**: top right, `tone="stage"`.

Background: `.stage` remapped tokens plus `.cs-stage`, a radial gradient whose glow sits behind the logo (50% 24%), so the countdown and the form sit on `teal-deep`
(small text ≥ 7:1). Two layers of the identity ribbon wave along the bottom (back mirrored at 15%, front at 70%).
The line-art phở bowl was tried on the right and **removed on request** (2026-12-13). No photo background: the reference's photo-and-overlay look is replaced by the poster's teal stage (§8.4: no photo-realism with line art).

Motion (GSAP, only with `prefers-reduced-motion: no-preference`, after the loader): logo blurs in, copy rises in a 0.16 s stagger, waves glide in from the sides,
then the waves drift slowly (13–15 s yoyo, paused off-screen and in hidden tabs). Under reduced motion everything is visible and still; the digit tick is off.

## 3. One screen, no scrolling

The page must never scroll, vertically or horizontally (client request, 2026-12-13).

- `<main>` is `fixed inset-0 overflow-hidden`, and while the page is mounted `<html>` carries `.cs-locked` (`overflow: hidden; overscroll-behavior: none`,
  no rubber-banding). A class, not an inline style, because the loader saves and restores inline `overflow` on `<html>`.
- Every size and gap is a `clamp()` on viewport height (`svh`), e.g. logo `clamp(4.25rem, min(34vw, 20svh), 14rem)`, title `clamp(1.5rem, min(9vw, 6.5svh), 4rem)`,
  digits `clamp(1.75rem, min(11vw, 8.5svh), 5rem)`.
- Short screens drop the extras rather than overflow: **≤ 600 px high**, the lead and the privacy note become screen-reader-only (still read, still the field's description);
  **≤ 440 px** (landscape phones), the top padding shrinks, the logo is `16svh` wide and the pill is 36 px high.
- Phones keep room at the top for the language switch; from `sm` the switch sits beside the centred column.
- Messages never take a line of their own: the form error replaces the privacy note; the (currently hidden) share row's "link copied" floats above the icons.

Verified (production build, headless Chrome, after the entrance had settled), en / th / vi: 1440×900, 1366×768, 1280×720, 1280×600, 1024×768, 768×1024, 390×844,
375×667, 360×640, 320×568, 844×390, 667×375. Scroll in both directions is 0 everywhere; the language switch never overlaps the kicker.
Thai is the tightest case (global `:lang(th)` line-height 1.7).

**Thai line-height:** the global rule `:lang(th) { line-height: 1.7 }` is unlayered, so it beats Tailwind's `leading-*` utilities. The countdown digits reset it with
`.cs-digits:lang(th), .cs-digits:lang(th) *` (higher specificity), otherwise the labels drift far below the numbers.

## 4. Phases and countdown

| Phase | When (Asia/Bangkok) | Title / lead | Countdown |
|---|---|---|---|
| `before` | until 22/12/2026 00:00 | Coming soon · the journey is almost ready | shown |
| `live` | 22/12 00:00 → 24/12 00:00 | Happening now · open in Bangkok today | hidden |
| `after` | from 24/12/2026 00:00 | Thank you · thanks for joining | hidden |

- The countdown runs to **midnight Bangkok time on 22/12**, because the opening hour is not confirmed (§11). Change it with `VITE_EVENT_START`, not in code.
- One shared timer for every subscriber, aligned to the next whole second (no drift, no skipped digits), re-synced when a hidden tab becomes visible, stopped when unused.
  Remaining time is rounded up, so 0 shows only at the start itself.
- **Accessibility** (MDN `timer` role, WebAIM discussion): the ticking digits are `aria-hidden`. A `role="timer"` (implicitly `aria-live="off"`, so it never chatters),
  labelled by a hidden `h2`, holds one sentence that changes once a minute, e.g. *"Còn 8 ngày, 1 giờ và 48 phút nữa là sự kiện khai mạc tại Bangkok"*.
  Units and plurals come from `Intl.NumberFormat` (`style: "unit"`) and `Intl.ListFormat` in the page language, so there are no plural keys to keep in parity.
- The tab title follows the phase (`<title> · PHỞ Việt Nam: …`) and the site title returns when leaving the page.

## 5. Pre-launch mode

`VITE_SITE_MODE=coming-soon` at build time (Netlify → Site configuration → Environment variables): every `/:lang` page, including unknown paths, lands on
`/:lang/coming-soon`. The language gate at `/` still shows on a first visit. Launch = remove the variable and redeploy. Verified: `/th` and `/vi/anything` both land on the page.

## 6. "Notify me" form

**Why Netlify Forms:** the site is a static SPA on Netlify (`netlify.toml`), so Netlify Forms collects submissions with no backend, no third-party account and a
built-in honeypot. Alternatives considered: a third-party form service (another processor of personal data), or no email capture at all (the client layout asks for it).

How it works:
- Netlify registers forms by parsing static HTML at deploy time and cannot see forms rendered by React, so `public/__forms.html` holds a hidden copy declaring
  the form `notify` and all its fields. **Keep the field names in both places in sync.**
- The page posts **url-encoded** (Netlify does not accept JSON) to `/__forms.html`. Posting to that static path, not `/`, keeps the SPA fallback out of the way.
- Fields: `form-name=notify`, `email`, `lang` (the page language, so news can go out in it), `bot-field` (honeypot, must stay empty).
- Own validation (`noValidate` + `checkValidity()`), so messages follow the page language instead of the browser's.
- States: idle → invalid (plum ring, message in place of the privacy note, focus back to the field) → sending (button text changes, `aria-disabled`) →
  done (the form is replaced by a thank-you line, which receives focus) or error (message, the field keeps its value).
- Privacy note under the pill (also the field's `aria-describedby`): the email is used only for news about this event and never shared. This is the minimum for
  a list of personal data under Thailand's PDPA and Vietnam's Decree 13/2023; the client should confirm the wording and who holds the list (§11).

Hosting:
- **Netlify: form detection must be switched on** (Forms → Enable form detection), otherwise posts fail and the page shows its error message.
  Submissions are visible to whoever owns the Netlify site.
- **Docker / nginx image** (`infra/`): there is no form handler. Set `VITE_NOTIFY_ENDPOINT` to an endpoint accepting the same fields, or the form will show its error.
- **`vite dev`**: with no `VITE_NOTIFY_ENDPOINT`, submissions are simulated (700 ms, logged to the console) so the states can be designed locally.
- Caveat: `vite preview` answers a POST to a static file with 200, so the form "succeeds" there without sending anything.

## 7. Temporarily off

Removed from the page on 2026-12-13 at the client's request. The code and copy are kept so they can return in minutes.

| Piece | What it did | How to restore (in `ComingSoonPage.tsx`) |
|---|---|---|
| "Explore the journey" link | Small caps link under the form to `/:lang`, hidden in pre-launch mode | Under the form, when `!COMING_SOON_MODE`: `<Link to={`/${lang}`}>{t("comingSoon.explore")}</Link>` (caps, `gold-pale`, underlined) |
| Icon row | The layout's social row, as actions that work today: **Share** (Web Share API, only where available: LINE, Zalo, Messenger…), **Copy link** (`/<lang>` of this site), **Add to calendar** (all-day `.ics`, 22–23/12, hidden after the event) | After the centred column, in a `shrink-0` block: `<ShareActions calendar={phase !== "after"} />` |

Why not social links: the event has no official social accounts yet and the site uses client-supplied assets only (§8.3), so no account URLs or brand icons were
invented. If the client supplies official accounts, they can join this row.

The `.ics` file (`ics.ts`) follows RFC 5545: all-day `DTSTART;VALUE=DATE:20261222`, exclusive `DTEND` `20261224`, TEXT escaping, lines folded at 75 octets
without splitting a UTF-8 character. Tested with Vietnamese text.

## 8. Copy

Keys under `comingSoon.*` in `src/i18n/locales/{en,th,vi}.json` (NFC, key parity checked by `npm run check:content`). Main lines:

| Key | vi | en | th |
|---|---|---|---|
| `before.title` | Sắp ra mắt | Coming soon | เร็ว ๆ นี้ |
| `before.lead` | Hành trình di sản của phở Việt Nam sắp bắt đầu. Hẹn gặp bạn tại Bangkok, 22–23/12/2026. | The heritage journey of Vietnamese phở is almost ready. See you in Bangkok, 22–23 December 2026. | การเดินทางแห่งมรดกของเฝอเวียดนามใกล้จะเริ่มต้นแล้ว พบกันที่กรุงเทพฯ 22–23 ธันวาคม 2026 |
| `live.title` | Đang diễn ra | Happening now | กำลังจัดขึ้น |
| `after.title` | Cảm ơn bạn | Thank you | ขอบคุณ |
| `countdown.days … seconds` | Ngày · Giờ · Phút · Giây | Days · Hours · Minutes · Seconds | วัน · ชั่วโมง · นาที · วินาที |
| `notify.submit` | Nhận tin | Notify me | แจ้งเตือนฉัน |
| `notify.done` | Cảm ơn bạn! Chúng tôi sẽ báo tin khi hành trình bắt đầu. | Thank you! We'll write to you when the journey opens. | ขอบคุณ! เราจะแจ้งให้คุณทราบเมื่อการเดินทางเริ่มต้น |
| `notify.privacy` | Chúng tôi chỉ dùng email này để gửi tin về sự kiện và không chia sẻ với bất kỳ ai. | We'll only use your email to send news about this event, and we never share it. | เราจะใช้อีเมลนี้เพื่อแจ้งข่าวเกี่ยวกับงานนี้เท่านั้น และจะไม่เปิดเผยแก่ผู้อื่น |

Also: `live.lead`, `after.lead`, `countdown.title` / `remaining`, `notify.label` / `placeholder` / `sending` / `invalid` / `error`, and the currently unused
`share.*`, `calendar.*`, `explore`. Thai dates use the Gregorian year 2026, as the hero kicker does. As with all copy, Vietnamese is the source; Thai should get a native review.

## 9. Configuration

| Variable | Default | Effect |
|---|---|---|
| `VITE_SITE_MODE` | unset | `coming-soon`: every `/:lang` page lands on this page (§5) |
| `VITE_EVENT_START` | `2026-12-22T00:00:00+07:00` | Countdown target, start of `live` |
| `VITE_EVENT_END` | `2026-12-24T00:00:00+07:00` | Start of `after` (exclusive end of the event) |
| `VITE_NOTIFY_ENDPOINT` | `/__forms.html` | Where the form posts (url-encoded) |

All are read at build time: changing one needs a redeploy.

## 10. Research behind the decisions (2026-12-13)

- Netlify Forms with an SPA: static skeleton file, url-encoded AJAX, hidden `form-name` field rendered by the component, post to a static path.
  [Netlify Forms setup](https://docs.netlify.com/forms/setup) · [Netlify KB: forms without a backend](https://www.netlify.com/knowledge-base/how-to-handle-form-submissions-on-netlify-without-a-backend/) ·
  [Netlify forum: which URL to fetch](https://answers.netlify.com/t/when-using-ajax-to-submit-a-netlify-form-what-url-do-i-fetch/101250)
- Accessible countdown: `timer` role is silent by default; announce at intervals, whole value (`aria-atomic`), named by a label.
  [MDN: timer role](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Roles/Timer_Role) · [MDN: live regions](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/ARIA_Live_Regions)
- Event / coming-soon pages: short form (email only), countdown next to the main action, add-to-calendar and share as secondary actions, mobile first.
  [AddEvent: event landing page](https://www.addevent.com/blog/how-to-build-an-event-landing-page-no-code) · [Webflow: coming-soon pages](https://webflow.com/blog/coming-soon-landing-page)
  (vendor blogs: practical guidance, not measured data).

## 11. Open items

| Item | Owner | Notes |
|---|---|---|
| Opening hour on 22/12 | client | Until then the countdown runs to 00:00 Bangkok. Set `VITE_EVENT_START` |
| Who holds the email list, and the privacy wording | client | Personal data for an event co-organised by the Ministry of Foreign Affairs and the Embassy (PDPA / Decree 13/2023) |
| Enable Netlify form detection | site owner | Without it the form only shows its error message |
| Commit `logo-dark-rim.webp` and the `.cs-logo` CSS | dev | The page uses them but they are not committed yet; the committed page used the previous `logo-gold.png`, which has since been deleted |
| Bring back the explore link and the icon row | client | §7 |
| Official social accounts, organiser emblems | client | Not on the page; only client-supplied files may be used (§8.3) |
| Native Thai review of the copy | client | §8 |
