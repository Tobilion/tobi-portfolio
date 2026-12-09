# Mobile Performance & Reliability Audit — Prompt

Paste everything below this line into a fresh agent session (or hand it to another engineer).

---

## Your role

You are auditing this repository (React 19 + TypeScript + Vite 8 portfolio, deployed on Vercel at
https://tobiloba-jagun-portfolio.vercel.app/) for one cluster of user-reported mobile problems.
This pass is **diagnosis only**. Do not change source code. Produce an evidence-backed report that
a follow-up session can implement from.

The site works on desktop. The report is specifically about phones.

## Non-negotiable rules

1. **Read-only.** Do not edit `src/`, `index.html`, `vite.config.js`, `package.json`, or CSS in this
   pass. If you must run a temporary experiment to prove a cause, do it in a throwaway copy outside
   the repo (or with `git stash`), and revert before you finish. The working tree must be clean when
   you stop.
2. **No guesses presented as causes.** Every finding needs (a) a file and line reference, and
   (b) a measurement, a captured error, or a reproducible observation. Label each finding
   `CONFIRMED`, `LIKELY`, or `RULED OUT`. If you cannot verify something here, label it
   `UNVERIFIED` and write the exact test a person with a phone should run.
3. **Do not propose deleting features to make symptoms disappear.** Lenis smooth scroll, the Spline
   hero, and the visual effects are intentional. A mobile-only degradation is acceptable only if
   you prove the feature causes the problem and document the visual cost and the breakpoint.
4. **Do not touch shared CSS or global layout** unless the evidence points there. This codebase has
   a history of layout/scroll regressions from "small cleanups". One change, one cause.
5. **Preserve** LTR/RTL (English/Arabic toggle), light/dark themes, 320px to 1440px widths, and
   keyboard/focus behaviour in any fix you propose.
6. **No new dependencies** for the audit. Use the browser's own tooling.

## Repository context

- Stack: React 19, TypeScript (mixed JS/TS), Vite 8 with Rolldown, Tailwind CSS v4 (no config file,
  CSS-first), Framer Motion 12, Lenis 1.3, `@splinetool/react-spline`, EmailJS.
- Routes are single-page hash anchors (`#hero`, `#about`, ...). There is no `vercel.json`.
- Lazy-loaded sections in `src/App.tsx` (About, Skills, Experience, Projects, Blog, GitHubActivity,
  Contact, Footer), each wrapped in `ErrorBoundary` with `fallback={null}` and `Suspense` with
  `SectionFallback` (`min-h-screen` spinner placeholder).
- Commands: `npm run build`, `npm run typecheck`, `npm run lint`, `npm run preview`.
- Existing audit notes live in `AUDIT_PROMPT.md`, `CLAUDE.md`, and `AGENTS.md`. Read them first so
  you do not re-report issues that were already fixed or knowingly deferred.

## The three reported symptoms (verbatim)

> "the scrolling is slow when I was trying to use it on my phone the entire thing felt laggy and
> kind of didn't load well and I was seeing website crashed also trying to download my resume
> redirected me to null"

Translate that into three separate failure modes and investigate each independently. Do not assume
one cause explains all three, but explicitly check whether they share one.

---

## How to reproduce

1. Build and serve the production bundle over your LAN:
   `npm run build`, then `npm run preview -- --host`.
2. Open `http://<your-LAN-IP>:4173` on a real phone on the same network. Test the **deployed**
   Vercel URL too, because the bug may be deployment-specific, not code-specific.
3. Capture evidence:
   - Android: USB debugging + `chrome://inspect`, DevTools Performance panel with CPU throttling
     at 4x and 6x, "Screenshots" and "WebGL" enabled.
   - iOS: Safari Web Inspector on a Mac (or `ios_webkit_debug_proxy` on Windows), plus a screen
     recording of the scroll and the crash.
   - Always record: device model, OS version, browser and version, network type (Wi-Fi/4G/3G),
     whether the browser was an in-app webview (Instagram, WhatsApp, LinkedIn, TikTok), and whether
     the "crash" was a tab reload, an iOS "problem repeatedly occurred" page, or a section silently
     disappearing.
4. Measure before you theorise. Write down the baseline numbers first (see "Measurements to
   capture"), then form hypotheses.

## Measurements to capture

- Initial load on a throttled profile: transferred bytes, decoded JS bytes (gzip/brotli), number of
  requests, DOMContentLoaded, LCP, TBT, CLS, INP.
- 10-second continuous scroll: average FPS, dropped frames, total main-thread time, number and
  duration of long tasks (> 50 ms), layout count, style recalc count, paint/composite count.
- Idle 30 seconds with no interaction: CPU usage, whether any animation loop still runs.
- GPU memory / layer count if available (`about:gpu` on Android, Web Inspector layers on iOS).
- Every network request that fails or takes > 1s, including third-party.
- Console: every error, warning, `webglcontextlost`, React error, and failed dynamic import.

---

## Symptom 1 — Mobile scrolling is slow and the page feels laggy

Investigate each suspect below. For each, say whether it is confirmed, likely, or ruled out, and
show the measurement that decided it. Do not skip a suspect without stating why.

**1.1 Lenis configuration.** `src/providers/LenisProvider.tsx`

- `syncTouch: true` makes Lenis intercept touch scrolling and emulate momentum. Confirm whether it
  is active on the test device (it is gated by `window.innerWidth < 768`, which is evaluated once
  at mount and never updates on orientation change or mobile browser chrome resize).
- The `requestAnimationFrame` loop runs forever, even when the page is idle and when the user is
  scrolling natively. Measure idle CPU with the page open and untouched.
- `duration`, `touchMultiplier`, and `wheelMultiplier` are set per breakpoint; verify they are
  actually applied and do not fight native momentum.
- Test the exact same page with Lenis temporarily removed in a throwaway copy. That is the control
  experiment for "is smooth scrolling the cost, or is the page simply heavy?"

**1.2 The Spline hero.** `src/components/ui/splite.tsx`, `src/components/sections/Hero.tsx`

- `dist/assets/spline-*.js` was **4.45 MB minified** in the last local build. Verify the current
  number and the gzip/brotli size, and confirm whether that chunk is downloaded on a 375px device.
- `SplineScene` mounts the 3D scene after `requestIdleCallback` on **every** device. There is no
  mobile check, no `prefers-reduced-motion` check, and no `navigator.connection` check. Confirm the
  scene and its remote `.splinecode` asset load on a phone.
- Check `https://prod.spline.design/.../scene.splinecode` transfer size, whether it blocks the main
  thread, and whether the WebGL context is lost on mobile (listen for `webglcontextlost`).
- Test with `spline.design` blocked in DevTools: does the fallback render, and does scroll improve?

**1.3 CSS compositing cost.** This is the most likely scroll-killer on mid-range Android.

Enumerate every expensive effect that is on screen while scrolling, and measure the cost of each:
- `backdrop-filter` on every glass card, navbar, and button (`backdrop-blur-md`, `backdrop-blur-xl`,
  `backdrop-blur-2xl`). There are at least 12 occurrences. A backdrop filter forces the browser to
  re-sample the area behind the element every frame while content moves.
- `backdrop-filter: url("#container-glass")` at `src/components/ui/liquid-glass-button.tsx:118`.
  SVG-reference backdrop filters are unsupported or extremely expensive on mobile browsers.
  Verify what the device actually does with it (blank, black, slow) and whether the Resume button
  sits in a fixed header while it is applied.
- Three full-bleed `GlowOrb`s with `filter: blur(220px)` in `Hero.tsx:52-54`, plus a full-bleed
  `feTurbulence` noise overlay at `Hero.tsx:57-62`.
- Infinite animations: `animate-ping` (Navbar availability pill, Contact dot, Blog dot, solar-system
  rings), the `shine` keyframe at `liquid-glass-button.tsx:301`, the bobbing scroll indicator at
  `Hero.tsx:173-180`, and the orbiting planets in `src/components/ui/solar-system.tsx`.
- Count elements with `will-change` and any large `blur()`/`drop-shadow`. Each can create a
  composited layer; too many layers exhausts mobile GPU memory.

For each item, do the temporary removal test and record the FPS delta. Do not report "backdrop
filter is heavy" as a finding without that number.

**1.4 Per-frame JavaScript during scroll.**
- `ScrollProgressBar` (`src/components/ui/ScrollProgressBar.tsx:8-9`) subscribes with `useScroll()`
  and drives a spring on every frame.
- `Hero` runs `useScroll` + `useTransform` on three properties (`Hero.tsx:36-43`).
- `Navbar.tsx:25-29` attaches a raw `scroll` listener that calls `setScrolled` on **every** scroll
  event with no `requestAnimationFrame` throttle and no early return, re-rendering the fixed
  header (and its backdrop filter) continuously.
- The scroll-spy in `src/components/ui/tubelight-navbar.tsx` and `useSectionInView` observers.
- `useTextScramble` in the hero and the role-cycle `setInterval`.

Measure script time attributable to each during a scroll trace. Check for forced synchronous
layout (e.g. reading `scrollHeight` / `getBoundingClientRect` inside a scroll handler).

**1.5 Asset weight and sizing.**
- `public/Images/hero-3d.jpeg` is 2.07 MB and `project1.jpeg` is 1.63 MB. Check whether they are
  served responsively (`srcset`/`sizes`), whether `loading="lazy"` is applied below the fold, and
  what a 375px-wide phone actually downloads.
- Check font loading: are web fonts render-blocking? Any layout shift on swap?
- Confirm the total bytes for a first mobile visit, cold cache, on Slow 4G.

**1.6 Mobile viewport units.**
- `min-h-screen` is used for the hero and for all seven `SectionFallback` placeholders. On iOS
  Safari `100vh` includes the URL bar, so these sections change height as the bar collapses, which
  can present as scroll jumping. Confirm with a trace and a screen recording while the address bar
  hides/shows.

## Symptom 2 — "Kind of didn't load well" and "website crashed"

First, define the failure. Ask the user (or reproduce) which of these it was:
- the tab reloaded itself / "Aw, Snap" / iOS "a problem repeatedly occurred" → memory or GPU crash;
- a section silently vanished → an `ErrorBoundary` swallowed a render error;
- the page stayed short and could not scroll, or showed long blank spinners → chunk loading;
- the whole page went white → uncaught error or failed dynamic import.

Then audit:

**2.1 Silent failures are by design right now.** Every section is wrapped in
`<ErrorBoundary fallback={null}>` (`App.tsx:36-44`) and the 3D canvas has another one at
`Hero.tsx:149`. A failing section renders nothing and logs nothing the user can see. Enumerate
every `ErrorBoundary` and confirm whether each one reports its error anywhere. A crash that leaves
no trace is indistinguishable from "it didn't load".

**2.2 Memory pressure / OOM.** Check for:
- Lenis instance not destroyed, or multiple instances created (React 19 StrictMode double-invokes
  effects in development; verify production behaviour).
- Intervals in `Hero.tsx:22-34` and `Experience.tsx:34`; timers in `useTextScramble`; the recursive
  `requestAnimationFrame` in Lenis that is never paused when the tab is hidden.
- The Spline canvas: confirm it is disposed on unmount, whether the WebGL context is released, and
  whether navigating away and back leaks a second context. Mobile browsers cap WebGL contexts
  aggressively (often 8, sometimes fewer); exceeding it force-loses the oldest context.
- Long-session test: 5 minutes of scrolling, background the tab for 2 minutes, return, interact.
  Record memory before/after on Android (`chrome://inspect` memory timeline).

**2.3 Chunk loading on a flaky connection.**
- There are seven `React.lazy` imports. On a slow or interrupted connection a dynamic `import()`
  rejects; React then throws and the boundary returns `null`. Confirm what the user sees.
- Confirm whether all chunks are requested at once or on scroll, how many there are, and their
  sizes. A failed chunk is not retried; note that.
- `SectionFallback` is `min-h-screen`, so seven pending sections reserve seven screens of blank
  scroll area while the user scrolls through spinners. Confirm whether this is the "didn't load
  well" experience on 3G.

**2.4 Third-party dependencies at runtime.** Spline CDN, EmailJS, GitHub API (in
`GitHubActivity`), Google Fonts, and the sitemap/service-worker if any. Check for requests that
block, time out, or fail on mobile networks, and whether a failed request throws inside a render.

**2.5 Environment-specific failures.** Test in an in-app webview (open the URL inside WhatsApp or
Instagram), not just Chrome/Safari. Webviews often lack WebGL, block popups, and cap memory lower.
Also test with battery saver enabled, which can throttle rAF on some Android builds.

## Symptom 3 — The Resume / Download CV button "redirected me to null"

Two handlers open the CV with `window.open`:
- `src/components/layout/Navbar.tsx:90` — the `Resume →` button in the fixed header;
- `src/components/sections/About.tsx:161` — the `Download CV` button.

Both call `window.open("/Tobiloba_Jagun_CV.pdf", "_blank")`.

Audit in this order:

**3.1 Does the file exist where the browser asks for it?** The file is present locally at
`public/Tobiloba_Jagun_CV.pdf` (5,494 bytes, starts with `%PDF-1.3`, and it is copied into `dist/`).
Verify the deployed URL returns `200`, `Content-Type: application/pdf`, and the same byte length:
`curl -I https://tobiloba-jagun-portfolio.vercel.app/Tobiloba_Jagun_CV.pdf`.
A 404, an HTML response, or a Vercel rewrite to `index.html` would render as a broken viewer and can
surface as `null`/`about:blank`. Check the deployed commit includes the PDF commit (`29c41d5`).
Also check `.vercelignore`, `.gitignore`, and any build step that could drop `public/`.

**3.2 Reproduce the tap on each surface.** Header button and About button, separately, on iOS
Safari, Android Chrome, and one in-app webview. Record the URL that appears in the new tab and any
console message. `window.open` returns `null` when the popup is blocked; note whether anything in
the click path can break the user-gesture requirement:
- the button is wrapped in `MagneticButton` (`src/components/ui/MagneticButton.tsx`) and in
  `LiquidButton`/`MetalButton` (`src/components/ui/liquid-glass-button.tsx`), which attach mouse and
  touch handlers. Confirm none of them calls `preventDefault`, re-renders before the click, or
  defers the open into a timeout/promise, which would cause the popup to be blocked.
- iOS Safari blocks new-tab PDFs from script in some contexts; in-app webviews frequently cannot
  render PDFs at all, which looks exactly like "redirected to null".

**3.3 The implementation is wrong for the stated intent.** The About button says "Download CV" but
opens a new tab; there is no `download` attribute and no real anchor, so long-press → "Save link"
is unavailable on mobile. Confirm what a plain
`<a href="/Tobiloba_Jagun_CV.pdf" download>` does on each device, and whether it fixes the
symptom without any JavaScript. Check whether `window.open` is called without `noopener` and
whether the returned window is used anywhere (it is not, so the `null` return is silently ignored).

**3.4 Check for redirects or middleware.** There is no `vercel.json` in the repo. Confirm there is
no rewrite, no `/api/*` middleware touching static files, and no service worker intercepting
navigations. Check the Network tab for a redirect chain when the PDF is requested.

---

## Evidence already gathered (verify each, do not trust it)

These were observed in the working tree on the date this prompt was written. Re-confirm before
citing them in your report.

| Observation | Location |
|---|---|
| Spline chunk was 4.45 MB minified in the last local build | `dist/assets/spline-*.js` |
| Main entry chunk 264.6 KB, motion chunk 139.6 KB, CSS 96.3 KB | `dist/assets/` |
| Lenis uses `syncTouch: true`, mobile check at mount only | `src/providers/LenisProvider.tsx:10-23` |
| Spline mounts on all devices after idle, 3 s timeout | `src/components/ui/splite.tsx:48-75` |
| `backdrop-filter: url("#container-glass")` on every liquid/metal button | `src/components/ui/liquid-glass-button.tsx:118` |
| Infinite shine animation inside every MetalButton | `src/components/ui/liquid-glass-button.tsx:301` |
| Three `blur(220px)` orbs plus full-bleed noise overlay in hero | `src/components/sections/Hero.tsx:52-62` |
| Navbar sets state on every scroll event | `src/components/layout/Navbar.tsx:25-29` |
| Seven lazy sections, each `min-h-screen` fallback | `src/App.tsx:19-25, 37-44` |
| `ErrorBoundary fallback={null}` everywhere | `src/App.tsx:36-44`, `Hero.tsx:149` |
| Hero image 2.07 MB JPEG / 0.72 MB WebP; project image 1.63 MB | `public/Images/` |
| CV exists, valid PDF, 5,494 bytes, copied to `dist/` | `public/Tobiloba_Jagun_CV.pdf` |
| Both CV handlers use `window.open` with no fallback | `Navbar.tsx:90`, `About.tsx:161` |

## Output format

Write the report as `MOBILE_AUDIT_REPORT.md` in the repo root (report only, no source edits):

1. **Executive summary** — three bullets, one per symptom, naming the most likely cause.
2. **Reproduction matrix** — device, OS, browser/webview, network, result, console output.
3. **Findings table** — ID, symptom, severity (`critical` / `high` / `medium`), file:line, evidence,
   confidence (`CONFIRMED` / `LIKELY` / `UNVERIFIED`), proposed minimal fix, visual/behavioural risk.
4. **Top three root causes**, ranked by measured impact, with the number that proves each one.
5. **What was ruled out and why** — especially anything that looked guilty but measured cheap.
6. **Fix plan** — smallest change first, one logical change per commit, each with a verification
   step and a rollback step. Do not apply it here.
7. **Device-only tests still needed** — exact steps, so the site owner can run them.
8. **Raw measurements** — paste the trace summaries and numbers, not just conclusions.

## Acceptance criteria for the eventual fixes

Use these to judge the proposed plan. Do not mark the audit complete unless the plan can meet them.

- A 10-second continuous scroll on a mid-range Android at 4x CPU throttle has no long task over
  100 ms and no sustained frame drops below 50 FPS.
- Idle CPU with the page loaded and untouched is near zero (no always-on animation loop).
- First mobile visit ships well under 300 KB of gzipped JS before the 3D scene, and the 3D scene
  does not load at 375px unless the device opts in or the user requests it.
- No tab reload, no "page unresponsive", no lost WebGL context after 5 minutes of scrolling and
  backgrounding/restoring.
- Tapping Resume on iOS Safari, Android Chrome, and WhatsApp's in-app browser opens a real PDF at a
  real URL, with a working fallback if the viewer cannot display it.
- Console is free of errors after a full scroll and a CV download.
- LTR and RTL layouts, light and dark themes, and 320px width all still render and scroll correctly.
