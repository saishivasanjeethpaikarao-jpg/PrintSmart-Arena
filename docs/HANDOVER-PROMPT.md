# Handover Prompt — PrintSmart Arena (22 Dec 2026)

Paste this whole file into a fresh AI session to resume the project with full context.

---

## 1. Identity & facts

- **Product:** PrintSmart Arena — Windows desktop print-shop software (India first). Customer scans shop QR → uploads PDF/photo from phone → exact price + token → order pops on shop PC → shop collects money → big **Approve = Print** → silent print. Owner can approve from the phone PWA too.
- **Owner:** Shiv (short English messages, often sends docs/screenshots; act on them, keep answers simple).
- **Repo:** https://github.com/saishivasanjeethpaikarao-jpg/PrintSmart-Arena (branch `master`, **public**). **Push only with Shiv's explicit YES.**
- **Local folder:** `D:\Kaveri Files\Desktop\PrintSMART-ARENA` (app in `app/`, website in `site/`, docs in `docs/`).
- **Domain:** `print.arenaai.in` (brand arenaai.in). NEVER printsmart.arenaai.in, never arenaai.in alone.
- **Supabase project:** `mehvmxjpwxhechmcqixu` (free tier).
- **Cloudflare Pages project:** `printsmart-arena` → print.arenaai.in.
- **App id:** `in.arenaai.printsmartarena` · installer `PrintSmart-Arena-Setup-<version>.exe` (NSIS x64, unsigned).

## 2. Non-negotiable rules

- Never copy code/branding from `smartprinter-arena/` (reference only, do not edit or copy).
- Payment is always collected at the counter first; UPI (shop's own ID / FamPay) is optional and never replaces counter collection.
- Never block printing on network/login failure; never lose an order (PrintFailed + Retry, file kept).
- Customer files auto-delete (1h after done, 24h stale). ID/photo images are cleared immediately after print and never go to the cloud.
- Never push to GitHub, deploy to any host, or spend money without Shiv's explicit YES in writing.
- Never change pricing (₹149/399/699/1,199 + Lifetime Offline) or the domain without Shiv.
- More languages only after quality-checked translations.
- Report honestly what was tested and what was NOT. Real hardware tests can only be done by Shiv.

## 3. Current state (verified 22 Dec 2026)

- **HEAD `f2cdab9`** on master, pushed. `app/package.json` version **1.9.0**.
- **Tests:** `npm test` (in `app/`) → **95 checks passed** (`smoke.js` + `p1`–`p6` + `features2.js` + `large-files.js`). `npm run test:ui` → **SELFTEST OK** + **AUDIT_SCREENS_OK overflows:[]** (14 screens at 1366×768, dark + light).
- **Release v1.9.0 live:** GitHub Release v1.9.0 (exe 101,192,998 B + blockmap + latest.yml); `print.arenaai.in/updates/printsmart-arena/latest.yml` = 1.9.0; installer link 302 → GitHub.
- **Site deployed:** home, `/owner/`, `/s/`, `/download` all 200; hero = big Download for Windows primary, no waiting-list buttons; hero price line "Free 30-day trial — full app, no card" (EN/HI/TE).
- **Supabase migrations 001–006 all applied** (history verified). 006 fixed `claim_order_lock` (see §6).
- **Edge Functions live:** `create-order`, `confirm-order`, `get-order`, `sweep-files`, `lease`, `ping`, `send-push`. `ping` verified 200. VAPID secrets set (`VAPID_PUBLIC_KEY/PRIVATE_KEY/SUBJECT`); public key is in `site/owner/app.js`.
- **Uncommitted local files (Shiv's own edits, leave alone):** `site/index.html`, `site/ink-amber.css` ("human button pass" styles). Not deployed. Ask before committing.
- **Install counts (honest):** no per-person tracking exists. Supabase: 1 shop, 1 branch, 1 subscription, 1 trial machine, 4 cloud orders. GitHub exe downloads: v1.9.0≈4, v1.8.0≈3, v1.7.0≈4 (includes test downloads). Offline LAN installs never phone home by design.

## 4. What is built (A–Z inventory)

### Desktop app (`app/`)
- Counter workbench: queue-first UI, one ACTIVE JOB, Exam Rush Mode + shortcuts, sound + voice token announcer (EN/HI/TE), batch mode, history + reports (today/week/month/all) + CSV export, peak-hours analytics, drawer tally (cash/UPI/Khata), Khata credit book.
- Approve = Print with printer preflight guard; B/W vs Colour routing; per-order override; reprint (1h) with reprint totals recorded; duplicate-print guard; restart-safe queue + crash recovery; PrintFailed + Retry; file auto-delete.
- Live Queue Display `/display` (trilingual, zero-leak) with Token TV options (banner, chime, font scale, UPI QR, counter label); QR Poster Studio (9 templates, QR styles, UPI QR, A4/A5/A6, export PNG/PDF) + **marketing kit** (4 creative templates: status rate card, counter standee, exam rush, UPI desk — preview/PNG/print).
- ID & Photo Studio: ID duplex 85.6×54 mm, passport/stamp grids, crop/rotate/flip/zoom/filters, cut guides, face guide, **manual background cleaner** (corner-sample feather, white/grey/blue, free, no API).
- Counter preview + edit before print (image editor); mixed B/W+Colour splitter; finishing add-ons; bulk tiers; printer health badges; single-instance lock; PIN lock + **staff PIN roles** (staff = counter only; permissions khata/reports/settings/refunds); themes; tray + auto-start.
- Startup boot flow M1–M5 (splash → language → mode/login → device graph → ready); `--boot-demo` audit.
- Cloud sync (Supabase auth, encrypted session, outbox, Realtime + poll, cloud order merge, Cloud vs LAN QR); licensing (Ed25519 leases, PSA1 keys, fuses, 402 gates); large files (1 GB LAN chunked/resumable, 100 MB cloud).

### Customer pages
- LAN `app/public/`: multi-file cart, PDF preview/page count, page range, duplex, N-up, A4 fit, exact bill, token, status tracking, UPI link, shop theme, photo editor (Cropper.js), splitter, finishing, bulk tiers, colour pages, **WhatsApp reorder link** (only if shop sets its WhatsApp number).
- Cloud `site/s/`: `/s/:branchId` checkout, resilient resumable upload, 402 handling, reload recovery, EN/HI/TE, UPI link, pre-upload token + status page, photo editor, **finishing / colour-pages / bulk tiers parity with LAN**.

### Owner PWA (`site/owner/`)
- Email+password and Google login; live orders (5 s poll); order detail with previews; image editor; two-step Approve & Print (**no longer claims the print lock**); Khata; daily summary; EN/HI/TE; installable; push subscribe button + in-page notifications + SW push handlers.

### Website (`site/`)
- Landing (Ink & Amber, three.js hero, approve-print demo), download portal (setup guide + films), SEO pages, `/s/`, `/owner/`, `/updates/` feed, redirects to GitHub Release.
- Deployed via Wrangler. `site/functions/updates/printsmart-arena/[[path]].js` proxies GitHub release assets with `RELEASE_TAG` (**must be bumped every release**). `site/_redirects` + `site/vercel.json` carry per-version exe redirects.

### Backend (`supabase/`)
- Tables: shops, branches, printers, orders, order_items, subscriptions, trial_machines, push_subscriptions + `print-files` Storage RLS.
- RPCs: bootstrap_shop, next_daily_token, get_public_branch, get_customer_order, get_expired_storage_paths, claim_order_lock.
- Functions: create-order, confirm-order, get-order, sweep-files, lease, ping, send-push.
- Migrations 001–006 applied.

## 5. Requirements Shiv already stated (product backlog)

From `opencode-task2-20261220.txt` (build order) and older owner docs:
1. Cloud `/s/` parity ✅
2. Push notifications + cross-device approve lock ✅ (delivery needs real phone test)
3. App UI/UX "print.arenaai.in level" ✅ pass done (1366×768 audit; smaller sizes not fully checked)
4. WhatsApp bill + reorder ✅, marketing kit ✅, staff roles ✅, Token TV ✅
5. Refund/reprint totals ✅, passport background cleaner manual ✅
6. Multi-counter smart dispatch (one shop QR, agents report printers/queue, dispatcher routes, split jobs, manual reassignment) — **not built**
7. Counter/printer names + customer assignment display (customer sees "Aapka order Counter 2 - Colour par gaya hai") — **partly (counter label exists, no dispatch)**
8. Push notifications customer-facing part / pre-upload expiry countdown + auto-delete confirmation on customer page — **not built**
9. Plan limits table (orders, printers, file size, users, analytics) — not built
10. QR + WhatsApp portal, more languages (Gujarati/Marathi/Tamil/Kannada, quality-checked only), website pricing/language expansion after translation, real screenshots/demo video on site
11. SumatraPDF per-page print progress (owner decision, GPLv3 third-party binary)
12. Background cleaner via model/API only if Shiv approves cost + privacy (manual one exists)
13. Multi-printer management UI polish

## 6. Lessons / gotchas (do not repeat)

- `claim_order_lock` (005) had `locked_by_device IS DISTINCT FROM device` which is TRUE when the column is NULL → every Approved cloud order was blocked ("approved on another device"). 006 rewrites it as a print-claim lease (fresh <90 s other-device lease blocks; finished orders unclaimable). The owner phone must NOT claim on approve; the desktop claims at print time and fails open offline.
- Renderer CSP is `img-src 'self' data:` — no blob: URLs; read files as data URLs.
- `p6.js` asserts the EXACT number of `T.en` keys in `renderer/app.js` (currently **561**) and p3/p5 pin unique HTML id counts (currently **377**). Update when adding keys/ids.
- Hidden BrowserWindows can capture a blank white page; wait for `ready-to-paint` before `capturePage` (fixed in print.js).
- Supabase CLI needs the repo as workdir (migrations dir) or `--workdir`; `--project-ref` is deprecated (`--remote=<ref>`); hosted writes need `--yes` in agent mode.
- Migration history can drift from the DB (SQL-editor applies); check with `supabase db query --read-only` before `db push`.
- PowerShell shell chokes on inline `node -e` with regex/quotes — write a temp `.cjs` and run it.
- The shell sometimes restarts with cwd `C:\`; always pass `workdir` for git/supabase commands.
- Files mix CRLF/LF.
- `site/s/vendor/pdf.min.mjs` must be deployed or PDFs show "corrupt".
- Unsigned exe → SmartScreen "More info → Run anyway". Code-signing cert not purchased.
- Local Electron on this PC needs `app.commandLine.appendSwitch('no-proxy-server')` for localhost HTTP.

## 7. How to work

- After every change: `node --check` touched JS → `npm test` (must stay green) → `npm run test:ui` if renderer/main changed.
- Build: `npm run dist:win` → `npm run stage:release`. Then GitHub Release + `latest.yml` + `_redirects`/`vercel.json` + `RELEASE_TAG` in the site proxy + site deploy (all need Shiv YES).
- Update `docs/CURRENT_STATE.md` and `docs/FEATURE-TODO.md` when behaviour changes.
- Deploy site: `npx -y wrangler pages deploy <clean copy> --project-name printsmart-arena` (deploy from a clean copy that excludes `*.exe`/`*.blockmap`; prefer the committed tree via `git archive`).

## 8. Docs index

- `docs/CONTEXT.md` (master context), `docs/CURRENT-STATE.md` (status truth), `docs/FEATURE-TODO.md` (backlog with build order), `docs/DECISIONS.md`, `docs/TECHNICAL-PLAN.md`, `docs/PROJECT.md`
- `docs/OWNER-PWA.md`, `docs/CUSTOMER-EDITOR.md`, `docs/STARTUP-EXPERIENCE-PLAN.md`
- `docs/DEPLOY-REVIEW.md` (Supabase commands), `docs/HOSTING-PLAN.md` (installer hosting), `docs/INSTALL-TEST-CHECKLIST.md` (hardware gate), `docs/TESTING.md`, `docs/SETUP-GUIDE.md`
- `supabase/README.md` (backend setup)

## 9. What remains (priority)

1. **Real hardware test pass (Shiv only):** fresh shop-PC install of 1.9.0 (SmartScreen → Run anyway, Defender, Firewall), dual printers + jam → Retry, phone QR Android/iPhone, `/display` on TV, uninstall/reinstall data survival, auto-update from live feed. Record in `docs/INSTALL-TEST-CHECKLIST.md`.
2. **Push delivery end-to-end:** tap Notifications on the phone, place a real order, confirm notification arrives (VAPID keys live, send-push deployed). Needs Shiv.
3. **Two-device approve lock real test** (PC + phone).
4. **Marketing kit HI/TE copy human check.**
5. **Multi-counter smart dispatch** (biggest unbuilt feature).
6. **Smaller-window screenshots / polish** (window min 1000×680; audit only at 1366×768).
7. Plan limits table, customer pre-upload expiry countdown, QR/WhatsApp portal, more languages (quality-checked), real screenshots/demo video on site, SumatraPDF decision.
8. **v1.10.0 release** when Shiv wants the next installer: the installed 1.9.0 exe already prints fine (the 006 fix is server-side), but `f2cdab9` polished the lock failure wording in `main.js` and the tests after 1.9.0 was built, so cut v1.10.0 to ship that plus any new work.

## 10. Owner's style

Short simple English messages. Send clear options and confirm before destructive or public actions. Always give honest done/not-done reports with proof.
