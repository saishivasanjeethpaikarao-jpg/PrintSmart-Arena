# PrintSmart Arena - Handover Prompt (19 Dec 2026)

You are continuing **PrintSmart Arena** - a real, sellable Windows desktop app for non-technical print/Xerox shops in India. Owner: Shiv.

**Working folder:** `D:\Kaveri Files\Desktop\PrintSMART-ARENA` (repo root; app in `app/`, website in `site/`, docs in `docs/`).
**Repo:** https://github.com/saishivasanjeethpaikarao-jpg/PrintSmart-Arena (branch `master`, public). **Push only with Shiv's explicit YES.**
**Domain:** print.arenaai.in (brand: arenaai.in) - never printsmart.arenaai.in, never arenaai.in alone.

---

## 1. Read first (in this order)

1. `docs/CURRENT-STATE.md` - what is built/verified/pending (source of truth for status).
2. `docs/FEATURE-TODO.md` - every feature from the owner docs + website audit, with build order and status.
3. `docs/OWNER-PWA.md` - the owner phone dashboard (`site/owner/`).
4. `docs/STARTUP-EXPERIENCE-PLAN.md` - the boot sequence (splash -> language -> mode/login -> device graph -> ready).
5. `docs/CONTEXT.md` - master context (product, rules, architecture).
6. `docs/DECISIONS.md` - decision log.
7. `docs/TECHNICAL-PLAN.md` - phases P0-P7.
8. `docs/DEPLOY-REVIEW.md` - exact Supabase deploy commands.
9. `docs/HOSTING-PLAN.md` - where the 101 MB installer goes (GitHub Release; R2 not enabled).
10. `docs/INSTALL-TEST-CHECKLIST.md` - real-hardware test gate + results table.
11. `supabase/README.md` - backend setup.

---

## 2. Product in one sentence

Customer scans the shop QR -> uploads PDF/photo from the phone -> exact price + token -> order pops on the shop PC -> shop collects money -> big **Approve = Print** -> silent print.

Owner can also approve from the phone (`print.arenaai.in/owner`) and see Khata / daily summary.

---

## 3. Rules (non-negotiable)

- Never copy code/branding from SmartPrinter (`smartprinter-arena/` is reference only - do not edit or copy).
- Payment is always collected at the counter first; UPI (shop's own ID / FamPay) is optional and never replaces counter collection.
- Never block printing on network/login failure; never lose an order (PrintFailed + Retry, file kept).
- Customer files auto-delete (1h after done, 24h stale). ID/photo images are cleared immediately after print and never go to the cloud.
- Never push to GitHub, deploy to any host, or spend money without Shiv's explicit YES in writing.
- Never change pricing (Rs.149/399/699/1,199 + Lifetime Offline) or the domain without Shiv.
- Report honestly what was tested and what was NOT. Real hardware tests can only be done by Shiv.

---

## 4. Current state (19 Dec 2026, verified)

- **App:** Electron 33, renderer `app/electron/renderer/` (workbench UI, EN/HI/TE), version **1.7.0** in `app/package.json` - the desktop source is now ahead of the published 1.7.0 build, so **v1.8.0 must be cut** (see section 6).
- **Tests:** `npm test` -> **85 checks** (`test/smoke.js` + `p1`-`p6` + `large-files.js`). `npm run test:ui` -> `SELFTEST OK` + `1366x768 AUDIT_SCREENS_OK overflows:[]`.
- **Release v1.7.0 is consistent everywhere:** GitHub Release `v1.7.0` (Latest) with `.exe`, `.blockmap`, `latest.yml` (1.7.0, size 101,147,752); `print.arenaai.in/updates/printsmart-arena/` redirects to the GitHub release (302). R2 is NOT enabled on the Cloudflare account.
- **Website deployed:** Cloudflare Pages project `printsmart-arena` -> print.arenaai.in (home, download, `/owner/` PWA, `/s/` all 200; Ink & Amber design, light default).
- **Supabase** project `mehvmxjpwxhechmcqixu`: migrations 001-003 live; `lease`, `ping`, `create-order` deployed to production (17 Dec, `ping` verified). **`004_p7_large_files.sql` still pending** (needs SQL Editor / DB password). Google OAuth enabled (do not redo).
- **Owner PWA** live at https://print.arenaai.in/owner/ - built and deployed by the main session. **Do not rebuild it.**

---

## 5. What is built - A to Z inventory

### 5a. Desktop app (Electron, `app/`)
- Counter workbench: queue-first UI, one ACTIVE JOB, exam Rush Mode + keyboard shortcuts, sound + voice token announcer (EN/HI/TE), batch mode, history + reports (today/week/month/all) + CSV export, peak-hours analytics, drawer tally (cash/UPI/Khata totals in `/api/reports` `payments`), Khata credit book.
- Approve = Print with printer preflight guard (jam / out of paper / offline refuses the job, order NOT marked Printed), B/W vs Colour routing (`printerBw` / `printerColour`), per-order override, reprint (1h), duplicate-print guard, restart-safe queue + crash recovery (Approved -> PrintFailed), PrintFailed + Retry, file auto-delete.
- Live Queue Display `/display` (trilingual, zero-leak) + QR Poster Studio (9 templates, QR styles, UPI QR, A4/A5/A6, export PNG/PDF).
- ID & Photo Studio: ID card duplex 85.6x54mm, passport/stamp photo grids, Cropper.js crop/rotate/flip/zoom/filters, cut guides, face guide, silent print.
- Counter preview + edit before Approve = Print (image editor modal, saves atomically over the upload; PDFs/Office keep "Open file").
- Mixed B/W + Colour splitter (LAN), finishing add-ons, bulk pricing tiers, printer health badges, multi-printer settings UI pieces, single-instance lock, PIN lock, themes (Vault palette), tray + auto-start.
- Startup boot flow M1-M5: splash with real progress -> language cards -> Local/Cloud mode-login -> live device-connect graph (node sheets, retry, test print) -> ready screen; Settings -> Device check re-runs it. `--boot-demo` audit hooks.
- Cloud sync: Supabase auth (email/password + Google PKCE loopback), encrypted session, outbox with coalescing/backoff, Realtime + adaptive poll, cloud order merge (tokenNo preserved), Cloud vs LAN QR mode.
- Licensing: Ed25519 leases (`lease`), `PSA1.*` offline keys (`issue-license.js`), Registry watermark, clock checks, electron fuses, hard 402 gates that never block read-only accounting.
- Large files: 1 GB LAN chunked/resumable (SHA-256, offset resume, idempotency), 100 MB cloud cap path, 4 MB chunks.

### 5b. Customer pages
- LAN page `app/public/`: multi-file cart, PDF preview/page count, page range, duplex, N-up, A4 fit, exact bill, token, status tracking, UPI link, shop theme, photo editor (Cropper.js), splitter, finishing, bulk tiers, colour pages, confirm before discarding an active order.
- Cloud page `site/s/`: `/s/:branchId` checkout, resilient resumable XHR upload, 402 trial handling, reload recovery, EN/HI/TE, UPI link, pre-upload token + status page.

### 5c. Owner PWA (`site/owner/`, live)
- Email+password login and "Continue with Google" (Supabase OAuth).
- Live orders (5 s poll), order detail with previews (image inline, PDF iframe, signed URLs via owner RLS), image editor (Cropper.js; Apply saves the edited file back to `print-files` with x-upsert and patches `order_items` size/mime - price/status never touched).
- Arm-then-confirm **Approve & Print**, Khata, daily summary, EN/HI/TE, installable PWA (manifest + service worker), Ink & Amber design.

### 5d. Website (`site/`, deployed)
- Landing (Ink & Amber, three.js hero token journey, approve-print counter demo), download portal with setup-guide + promo films, SEO pages, `/s/` cloud checkout, `/owner/` PWA, `/updates/` release feed, redirects for `/desktop/x64/*` and the 101 MB installer -> GitHub Release.

### 5e. Backend (`supabase/`)
- 6 RLS tables (shops, branches, printers, orders, order_items, subscriptions) + `print-files` Storage RLS, RPCs (`bootstrap_shop`, `next_daily_token`, `get_public_branch`, `get_customer_order`, `get_expired_storage_paths`), Edge Functions `create-order`, `confirm-order`, `get-order`, `sweep-files`, `lease`, `ping`, keepalive cron worker (`infra/keepalive-worker/`).
- Migrations 001, 002, 003 live; **004 pending**.

### 5f. Release & docs
- NSIS x64 installer (unsigned), GitHub Release v1.7.0, staged update feed, legacy Win7 config (`package.legacy.json`, not built/tested).
- Docs: CONTEXT, PROJECT, TECHNICAL-PLAN, DECISIONS, CURRENT-STATE, FEATURE-TODO, OWNER-PWA, STARTUP-EXPERIENCE-PLAN, DEPLOY-REVIEW, HOSTING-PLAN, INSTALL-TEST-CHECKLIST, TESTING, SETUP-GUIDE, HANDOVER-PROMPT.

---

## 6. What remains (priority order)

1. **Cut v1.8.0** - desktop source is ahead of the published 1.7.0: bump `app/package.json` (+ `package.legacy.json` if needed), run `npm test` + `npm run test:ui`, `npm run dist:win`, `npm run stage:release`, replace the GitHub Release assets, update `latest.yml` + the `site/_redirects` exe redirect, deploy the site. Requires Shiv's YES.
2. **Push notifications + multi-device queue lock** - needs a Supabase migration (phone push when an order arrives, lock so two counters/phones can never print the same job). Also the customer-facing piece of the PWA story.
3. **Multi-counter smart dispatch** - one shop QR; each PC runs a small agent reporting printers + queue length with a fast heartbeat; dispatcher routes to the free PC/printer from cached state; split jobs can go to different PCs; manual reassignment. Owner-named counters/printers ("Counter 1 - B/W"), customer sees where the order went. One-approve lock across devices.
4. **WhatsApp bill + reorder** - official route only, opt-in, never expose personal numbers.
5. **Marketing kit** - poster/status creatives from shop name/QR, no fake offers.
6. **Token TV options** - extend `/display` (layouts, token + voice in EN/HI/TE).
7. **More languages** - Gujarati / Marathi / Tamil / Kannada, only quality-checked translations (never machine-translated).
8. **Owner and staff user roles** - staff sees only the counter, owner sees reports/settings.
9. **Cloud `/s/` page + `create-order` parity** - mixed B/W+Colour splitter, finishing add-ons, bulk pricing tiers, colour-pages field (LAN has them; cloud does not yet).
10. **Pre-upload token polish** - expiry countdown on the customer page + auto-delete confirmation.
11. **Silent spooling page progress** - needs the SumatraPDF CLI decision (third-party GPLv3 binary) + real-printer test.
12. **Background cleaner (optional)** - manual colour fallback is free; a model/API only after Shiv approves cost + privacy.
13. **Plan limits table** (orders, printers, file size, users, analytics), **QR + WhatsApp portal**, **real UI screenshots / demo video** on the website, website pricing/language expansion after quality-checked translation.
14. **Shiv's real-hardware test pass** - fresh shop PC install (SmartScreen -> Run anyway, Defender, Firewall), dual printers + jam recovery, Android/iPhone QR, `/display` on a TV, auto-update from the live feed, uninstall/reinstall data survival (see `docs/INSTALL-TEST-CHECKLIST.md`).

### Parked / needs Shiv or the dashboard
- **Migration 004** (`004_p7_large_files.sql`) - run in the Supabase SQL Editor (or DB password).
- **Push + lock migration** - needs Supabase DB access.
- **Code-signing certificate** - removes the SmartScreen warning (money decision).
- **Win7/8 legacy build** - only if a real shop needs it.
- **SumatraPDF** for per-page print progress - owner decision.

---

## 7. How to work

After every change: `node --check` the touched JS, then `npm test` (must stay green), and `npm run test:ui` if renderer/main changed. After every build: audit for bugs, fix, re-test, then `npm run dist:win` + `npm run stage:release`. Update `docs/CURRENT-STATE.md` and `docs/FEATURE-TODO.md` when behaviour changes. The Owner PWA lives in `site/owner/` - see `docs/OWNER-PWA.md`; do not rebuild it.

## 8. Technical gotchas learned

- `app/test/p6.js` asserts the EXACT number of `T.en` keys in `renderer/app.js` (currently **494**). Adding i18n keys means updating that number.
- Renderer CSP is `img-src 'self' data:` - **no blob: URLs**. Read picked files as data URLs (`FileReader`), never `URL.createObjectURL`.
- The PowerShell `shell` tool chokes on inline `node -e "..."` with regex/quotes - write a temp `.cjs` file and run `node file.cjs` instead. Very long inline commands with many quotes can also come back mangled.
- Files mix CRLF/LF; handle line endings explicitly when scripting edits.
- `site/s/vendor/pdf.min.mjs` must be deployed with the site or every PDF shows "corrupt" (the SPA fallback returns HTML with 200).
- The site is deployed and can be ahead of/behind this repo - verify at print.arenaai.in before claiming.
- Prereq for testing the exe: Windows SmartScreen -> More info -> Run anyway (unsigned); code-signing cert not purchased.
- Local Electron on this PC needs `app.commandLine.appendSwitch('no-proxy-server')` when loading a localhost HTTP server (system proxy otherwise breaks `loadURL`).

## 9. Owner's style

Shiv writes short Hinglish messages and often sends docs/screenshots. Act on the attached docs, keep answers in simple English/Hinglish, and always confirm before destructive or public actions.
