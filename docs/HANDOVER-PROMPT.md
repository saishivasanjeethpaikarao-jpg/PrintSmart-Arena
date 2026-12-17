# PrintSmart Arena - Handover Prompt (17 Dec 2026)

You are continuing **PrintSmart Arena** - a real, sellable Windows desktop app for non-technical print/Xerox shops in India. Owner: Shiv.

**Working folder:** `D:\Kaveri Files\Desktop\PrintSMART-ARENA` (repo root; app in `app/`, website in `site/`, docs in `docs/`).
**Repo:** https://github.com/saishivasanjeethpaikarao-jpg/PrintSmart-Arena (branch `master`, public). **Push only with Shiv's explicit YES.**

## Read first (in this order)

1. `docs/CURRENT-STATE.md` - what is built/verified/pending (source of truth for status).
2. `docs/FEATURE-TODO.md` - every feature from the 3 owner docs + website audit, with build order and status.
3. `docs/STARTUP-EXPERIENCE-PLAN.md` - the next big build: boot sequence (splash -> language -> mode/login -> animated device-connect graph -> ready), plus Windows matrix.
4. `docs/CONTEXT.md` - master context (product, rules, architecture).
5. `docs/DECISIONS.md` - decision log.
6. `docs/TECHNICAL-PLAN.md` - phases P0-P7.
7. `docs/DEPLOY-REVIEW.md` - exact Supabase deploy commands (pending owner YES).
8. `docs/HOSTING-PLAN.md` - where the 101 MB installer goes (GitHub Release vs R2).
9. `docs/INSTALL-TEST-CHECKLIST.md` - real-hardware test gate + results table.
10. `supabase/README.md` - backend setup.

## Product in one sentence

Customer scans the shop QR -> uploads PDF/photo from the phone -> exact price + token -> order pops on the shop PC -> shop collects money -> big **Approve = Print** -> silent print.

## Current state (17 Dec 2026, verified)

- App **v1.6.0**, Electron 33, renderer `app/electron/renderer/` (workbench UI, EN/HI/TE).
- `npm test` -> **84/84 checks** (`test/smoke.js` + `p1`-`p6` + `large-files.js`). `npm run test:ui` -> `SELFTEST OK` + `1366x768 AUDIT_SCREENS_OK overflows:[]`.
- Installer: `app/dist/PrintSmart-Arena-Setup-1.6.0.exe` (Arena icon + metadata), staged in `site/updates/printsmart-arena/`. **Site not deployed from this repo state.**
- Supabase project `mehvmxjpwxhechmcqixu`: migrations 001-003 live; **004 pending**; Edge Functions `lease`/`ping`/`create-order` redeploy pending. Google OAuth already enabled (owner-confirmed; do not redo).
- Domain: **print.arenaai.in** (brand arenaai.in) - not arenaai.in alone, and not printsmart.arenaai.in.
- Built on 16 Dec (LAN side): ID card duplex studio, mixed B/W+Colour splitter, passport/stamp photo grid, finishing add-ons, bulk pricing tiers, dual QR poster, printer preflight guard, single-instance lock, Arena violet palette, full emoji->SVG cleanup.

## Next priorities

1. **M1 startup experience** (see STARTUP-EXPERIENCE-PLAN.md): splash/boot overlay, language step, then the device-connect graph.
2. **Owner web dashboard (PWA)** at `print.arenaai.in/owner` - phone approval, Khata, reports. Web only; NO APK/iOS (owner: no spend).
3. **Multi-counter smart dispatch** - one QR, route to the free PC/printer using cached heartbeats; owner-named counters; customer sees where the order went; one-approve lock.
4. Remaining todo: reconciliation, WhatsApp bill/reorder, marketing kit, token TV options, more languages, owner/staff users, peak-hours analytics.
5. Deploy (owner YES): Supabase 004 + functions, site + installer hosting.

## Rules (non-negotiable)

- Never copy code/branding from SmartPrinter (`smartprinter-arena/` is reference only - do not edit or copy).
- Payment is always collected at the counter first; UPI (shop's own ID / FamPay) is optional and never replaces counter collection.
- Never block printing on network/login failure; never lose an order (PrintFailed + Retry, file kept).
- Customer files auto-delete (1h after done, 24h stale). ID/photo images are cleared immediately after print and never go to the cloud.
- Never push to GitHub, deploy to any host, or spend money without Shiv's explicit YES in writing.
- Never change pricing (Rs.149/399/699/1,199 + Lifetime Offline) or the domain without Shiv.
- Report honestly what was tested and what was NOT. Real hardware tests can only be done by Shiv.

## How to work

After every change: `node --check` the touched JS, then `npm test` (must stay green), and `npm run test:ui` if renderer/main changed. After every build: audit for bugs, fix, re-test, then `npm run dist:win` + `npm run stage:release`. Update `docs/CURRENT-STATE.md` and `docs/FEATURE-TODO.md` when behaviour changes.

## Technical gotchas learned

- `app/test/p6.js` asserts the EXACT number of `T.en` keys in `renderer/app.js` (currently **484**). Adding i18n keys means updating that number.
- Renderer CSP is `img-src 'self' data:` - **no blob: URLs**. Read picked files as data URLs (`FileReader`), never `URL.createObjectURL`.
- The PowerShell `shell` tool chokes on inline `node -e "..."` with regex/quotes - write a temp `.cjs` file and run `node file.cjs` instead.
- Files mix CRLF/LF; handle line endings explicitly when scripting edits.
- `site/s/vendor/pdf.min.mjs` must be deployed with the site or every PDF shows "corrupt" (the SPA fallback returns HTML with 200).
- The site is currently deployed and can be ahead of/behind this repo - verify at print.arenaai.in before claiming.
- Prereq for testing the exe: Windows SmartScreen -> More info -> Run anyway (unsigned); code-signing cert not purchased.

## Owner's style

Shiv writes short Hinglish messages and often sends docs/screenshots. Act on the attached docs, keep answers in simple English/Hinglish, and always confirm before destructive or public actions.
