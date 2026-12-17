# Arena Print — Antigravity Execution Plan
### Xerox/print-shop QR software for non-technical shops (Arena original — do not copy SmartPrinter code/branding/assets)

**Goal:** Customer scans shop QR → uploads PDF/photo from phone → order pops on shop PC with sound → shop collects money → one big **Approve = Print** button → prints automatically. No WhatsApp file hunting, personal number private.

**Existing prototype:** `~/workspace/smartprinter-arena/` (Electron UI, wizard, QR poster, upload server, NSIS config — .exe unbuilt, no cloud/payment yet). Start from it, don't restart from zero.

---

## 1. Reverse-engineering findings (public sources only, 13 Dec 2026)
Full report: `~/workspace/smartprinter-arena/REVERSE-ENGINEERING-REPORT.md`
- SmartPrinter Desktop v1.0.5, 4 Electron builds: Modern x64/x86 (Win10/11, Electron 31.7.7) + Legacy x64/x86 (Win7 SP1/8/8.1, Electron 22.3.27), installers ~128–153 MB, per-channel `latest.yml` auto-update (electron-updater pattern), tray app, background update applied on restart.
- Download portal: Downloads / Setup Guide / Releases / Server Online, setup video, SmartScreen + antivirus + Win7 SP1 troubleshooting written for non-technical users.
- Main product: React + Supabase + Cashfree; branch QR `/s/:branchid`, upload/preview/status/display pages, multi-printer, printer status (jam/empty), active-job recovery, subscription + wallet, dynamic ink pricing (cartridge yield + PDF pixel density, min/max per-side caps).
- Exact subscription prices not public in page text — do not quote competitor pricing.
- **Lessons:** old shop PCs matter (legacy build), update server matters, setup help matters as much as features, counter-pay approval is the core trust step.

## 2. Architecture (target)
```
Customer phone ──QR──> Upload page (branch link, no app install)
                          │  file + copies/B&W-colour/duplex/pages
                          ▼
Cloud: Auth (shop owner) · DB (shops, branches, printers, orders) · Storage (files, auto-delete)
       Realtime order push · Payment (UPI/Cashfree/Razorpay, optional) · Subscription/wallet
                          ▼
Shop PC: Electron desktop app (tray, sound + Windows notification, printer list/status)
         Approve = silent print to selected printer · offline queue · auto-update
                          ▼
Printer (existing Windows driver — no new hardware)
```
- **Stack:** Electron + React/Vite (desktop + web), Supabase (Postgres/Auth/Storage/Realtime) or Firebase, Cashfree/Razorpay for UPI, electron-builder NSIS, generic update feed on own domain (e.g. `arenaai.in/updates/arena-print/<channel>/latest.yml`), pdf.js for preview/page-count.
- **Channels:** modern-x64 first; add x86 + legacy (Electron 22) only after 5 paying shops ask.
- **Security:** per-shop auth, signed upload URLs, file auto-delete after print/24h, no customer account needed, order PIN/token on QR link, rate-limit uploads.

## 3. Features by phase
**Phase 1 — Sellable MVP (1 shop, counter-pay):** shop signup/login, branch QR + printable poster, upload (PDF/JPG/PNG ≤25 MB, copies, B/W-colour, duplex, page range, auto page-count, price estimate from shop rates), desktop app (wizard: shop rates → printer select + test print → QR poster; sound/notification; Approve=Print/Reject; today stats ₹), download page + setup guide (Hinglish), auto-update feed, .exe built + tested on real Windows + printer.
**Phase 2 — Money:** UPI online payment before print (optional per shop), subscription plans + wallet/credits, order history/reports, multi-printer routing (B/W vs colour printer), printer status + job recovery after crash/power cut, customer status page ("Printing… Done, collect at counter").
**Phase 3 — Beat SmartPrinter:** Hindi/Telugu full UI + voice prompts, offline mode (LAN upload when internet down), dynamic ink pricing opt-in, display screen for queue, legacy Win7 build, WhatsApp order alerts to owner, setup video + remote-install support.

## 4. User-friendly UX rules (shop people are not technical)
- Install: one .exe, double-click, desktop shortcut, auto-start with Windows, tray icon. SmartScreen guide with screenshots in Hinglish.
- Setup ≤2 minutes, 3 screens only: shop name+rates → printer (auto-detected, big Test Print) → QR poster print. No settings maze.
- Daily screen: giant order cards (name, pages, ₹), one huge green **Approve = Print**, red Reject. Sound + flashing taskbar on new order.
- Language toggle Hindi/English (Telugu Phase 3). Every error in plain words + "Call support" button.
- Customer page: scan → choose file → copies/colour → price big → Send. No login, works on slow 4G, Hindi labels.

## 5. Antigravity prompts (paste one phase at a time)
**P0 Context (paste first):**
> You are building Arena Print in ~/workspace/smartprinter-arena (existing Electron prototype — read README.md and REVERSE-ENGINEERING-REPORT.md first). Original product, do not copy SmartPrinter code/branding/assets. Users are non-technical Indian Xerox shop owners: Hinglish labels, big buttons, 3-step setup. Never break Approve=Print flow. Report what you changed + how you tested after each phase. Do not deploy or publish without my yes.

**P1 Cloud + auth:** > Add Supabase schema (shops, branches, printers, orders, subscriptions) with RLS, shop-owner email/Google login, branch QR link /s/:branchId, signed file storage with 24h auto-delete. Migrate upload page + desktop app from in-memory demo shop to real branch orders with realtime push. Keep counter-pay approval. Test: two shops cannot see each other's orders/files.

**P2 Upload pro:** > Add pdf.js preview, auto page-count, page range, duplex, pages-per-sheet, A4 auto-fit, shop rate card (B/W/colour per side), live price total, upload limits + clear Hindi errors. Test with 1-page, 50-page, corrupt, and 30 MB files.

**P3 Desktop pro:** > Electron: auto-start, tray, sound + Windows notification + taskbar flash, printer list/status via getPrintersAsync, silent print with copies/duplex/colour to selected printer, fallback dialog, offline order queue + retry, active-job recovery after restart, electron-updater generic feed with channels. Test print failure paths — order must never be lost.

**P4 Packaging + download portal:** > electron-builder NSIS one-click installer, desktop/Start shortcuts, download page (Server Online, version/size from latest.yml, setup guide + SmartScreen/antivirus help in Hinglish, setup video placeholder), update channels /desktop/x64/latest.yml. Build .exe on Windows and give me install-test checklist.

**P5 Payments + subscription:** > Add UPI payment (Cashfree/Razorpay) as shop-optional prepay, subscription plans + wallet credits, payment/subscription gating in desktop app with grace period and plain-language expiry screen. Never block printing mid-order. Test success/failure/refund paths in sandbox only.

**P6 Polish/beat:** > Hindi/Telugu UI, customer status page, queue display page, reports (today/week ₹, pages), WhatsApp owner alert, legacy Electron 22 build config. Screenshot every screen at shop-PC resolution and fix overflow.

## 6. Testing (Windows + printer — mandatory before selling)
- Real Windows 10/11 PC + real printer: install .exe (SmartScreen path), wizard, test print, QR scan from Android+iPhone, PDF/photo, B/W+colour, duplex, 20 copies, paper jam/empty, printer off, internet off/on, PC restart mid-queue, update from old version.
- Old PC test (low RAM, Win7 if legacy build). Slow 4G upload test. Two shops isolation test.
- Pilot: 1 friendly shop free for 7 days, watch first 20 orders, fix top 3 confusions before charging.

## 7. Pricing & selling to shops (Shiv decides final price)
- Market signals (other QR-print tools, public): ~₹99–199/month, yearly ~₹999, some ₹30/month or ₹2,999 once. SmartPrinter exact price not public.
- Suggested Arena test offer: 7-day free trial → ₹149/month or ₹999/year, free QR poster + remote setup, per-page print price is shop's own. Annual discount + referral month free.
- Sell: demo in shop in 5 minutes (scan→print), leave poster, WhatsApp follow-up day 2/7. Target: Xerox shops near colleges/hostels first. No fake claims; show live print.

## 8. Links
- Reference (study only, don't copy): https://software.smartprinter.in/ · https://smartprinter.in/ · Reel: https://www.instagram.com/reel/Dg44foWpfeo/
- Electron printing: https://www.electronjs.org/docs/latest/api/web-contents (webContents.print silent/deviceName, getPrintersAsync)
- Electron: https://www.electronjs.org/docs/latest · electron-builder: https://www.electron.build/ · NSIS: https://www.electron.build/nsis · Auto-update: https://www.electron.build/auto-update
- Supabase: https://supabase.com/docs · pdf.js: https://mozilla.github.io/pdf.js/ · Cashfree: https://www.cashfree.com/docs/ · Razorpay: https://razorpay.com/docs/
- QR: https://www.npmjs.com/package/qrcode · SumatraPDF silent print fallback: https://www.sumatrapdfreader.org/docs/Command-line-arguments

## 9. Feature matrix — Theirs / Ours / Extra (13 Dec 2026, public sources)
Legend: ✅ have · 🔜 planned phase · ⭐ Arena extra (not in SmartPrinter public feature set) · — not present publicly

| # | Feature | SmartPrinter (theirs) | Arena Print (ours) |
|---|---|---|---|
| **Customer upload** | | | |
| 1 | Shop QR scan → upload page, no app/login | ✅ /s/:branchid | ✅ LAN + P1 Cloud `/s/:branchId` (`site/s/`, pending deploy) |
| 2 | PDF/JPG/PNG upload from phone | ✅ | ✅ ≤25 MB |
| 3 | PDF preview (pdf.js), auto page-count | ✅ | ✅ P2 bundled + cloud lazy `pdf.js` (`6.5.438`) `< 1 / N >` preview + corrupt rejection |
| 4 | Copies, B/W–colour, page range | ✅ | ✅ P2 copies, colour, custom `pageRange` (`1-5, 8`) |
| 5 | Duplex, pages-per-sheet, A4 auto-fit | ✅ | ✅ P2 `1-Side`/`2-Side`, `1/2/4` per sheet, A4 auto-fit |
| 6 | Live price before sending | ✅ dynamic ink pricing | ✅ shop-rate + billable-sheet live price |
| 7 | Dynamic ink pricing (cartridge yield + pixel density, min/max caps) | ✅ | 🔜 opt-in only ⭐ transparent shop-set rates default |
| 8 | Upload limits + session guard | ✅ | ✅ 25 MB/file, 20 files, magic-byte + corrupt PDF blocked |
| 9 | Customer order status page | ✅ /status | 🔜 P2 |
| 10 | Queue display screen page | ✅ /display/:branchId | ✅ P3 `/display` + `/api/display` live queue board |
| 11 | Hindi/Telugu customer page labels | — | ⭐ ✅ English, Hinglish, Telugu (`en`/`hi`/`te`) |
| 12 | Voice-guided upload for low-literacy customers | — | ⭐ ✅ P3 Voice Token Announcer (`en-IN`/`hi-IN`/`te-IN`) |
| 13 | Photo→document scan cleanup (ID/Aadhaar copies) | — | ⭐ ✅ P3 `photoEnhance` image print filter |
| **Shop desktop software** | | | |
| 14 | Electron desktop app, tray, auto-start | ✅ | ✅ UI + P3 `setLoginItemSettings` auto-start |
| 15 | New-order pop-up + Approve = auto-print | ✅ | ✅ big Approve=Print |
| 16 | Sound + Windows notification | ✅ (inferred) | ✅ beep/notification/flash + voice |
| 17 | Multi-printer (B/W vs colour routing) | ✅ /printers | ✅ P3 `printerBw` / `printerColour` + per-job override |
| 18 | Printer status (jam/empty/test page) | ✅ | ✅ P3 `classifyPrinterStatus` + Test Print |
| 19 | Active-job recovery after crash | ✅ | ✅ P1 startup `Approved` → `PrintFailed` recovery |
| 20 | Offline queue when internet drops | — | ⭐ ✅ LAN fallback + `sync-outbox.json` backoff |
| 21 | 3-step Hinglish setup wizard + test print | Setup guide/video | ⭐ ✅ wizard, <2 min |
| 22 | Printable QR counter poster | QR given | ✅ P3 Gen-Z QR Studio (9 templates, QR styles/eyes/badge, A4/A5/A6, PNG/PDF/print) |
| 23 | Hindi/English/Telugu toggle, plain-word errors | — | ⭐ ✅ `en` / `hi` / `te` parity |
| 24 | Today stats (orders/₹ collected) | Dashboard | ✅ stats cards |
| 25 | Day/week/month reports, top customers | Dashboard | ✅ P3 `/api/reports` (`today`/`week`/`month`/`all`) + CSV export |
| 26 | WhatsApp alert to owner on new order | — (anti-WhatsApp pitch) | ⭐ ✅ P3 1-click `wa.me` owner/customer alert |
| 27 | Regular-customer khata/credit book | — | ⭐ ✅ P3 `KhataStore` + `#view-khata` + order dedupe |
| 28 | Exam-season rush mode (bulk notes, queue priority) | — | ⭐ ✅ P3 Exam Rush Mode + `Enter`/`K`/`R`/`W` shortcuts |
| **Cloud / money** | | | |
| 29 | Shop/branch/admin logins, multi-branch | ✅ | ✅ P1 Email + Google PKCE (`mehvmxjpwxhechmcqixu`, Google OAuth creds pending) |
| 30 | Supabase cloud orders + realtime push | ✅ | ✅ P1 6-table RLS + Edge Functions + Realtime/delta sync + two-shop isolation verified |
| 31 | Online payment (Cashfree) | ✅ | 🔜 optional future gateway; P5 ships WhatsApp UPI/activation (`+91 7842076378`) |
| 32 | Counter-pay first, no forced prepay | ✅ approve flow | ✅ core rule |
| 33 | Subscription + wallet/credits | ✅ | ✅ P5 zero-cost Ed25519 licensing + `PSA1.*` offline keys + 48h starter grace + Registry watermarks (`1M ₹149`, `3M ₹399`, `6M ₹699`, `1Y ₹1,199`, `Lifetime Offline`) |
| 34 | File auto-delete after print/24h (privacy) | Not stated publicly | ⭐ ✅ P0 + P1 `sweep-files` + P5 immediate post-print Storage delete |
| 35 | Free trial + referral month | Not stated publicly | ⭐ ✅ P5 30-day anti-farming trial (`trial_machines` + 48h starter) |
| **Distribution / support** | | | |
| 36 | 4 builds: Win10/11 x64/x86 + Win7 legacy x64/x86 | ✅ v1.0.5, 128–153 MB | ✅ modern x64 built (`v1.6.0`) + P6 `package.legacy.json` (`dist:win7` Electron 22 `x64`+`ia32` config; unbuilt/untested on Win7) |
| 37 | Auto-update per channel (latest.yml) | ✅ | ✅ P4 `latest` / `beta` generic feed + P6 in-app `#updatePill`/`#updateCard` UX (deploy pending) |
| 38 | Download portal + setup guide + video | ✅ | ✅ P4 trilingual portal + `#setupVideo` slot (walkthrough video TBD) |
| 39 | SmartScreen/antivirus help for non-technical | ✅ guide | ✅ P4 4-step SVG guide + `docs/INSTALL-TEST-CHECKLIST.md` |
| 40 | Remote-install support + WhatsApp support in Hindi/Telugu | Not stated publicly | ⭐ 🔜 selling point |
| 41 | English/Hindi promo reels + shop demo kit | Reel funnel (comment SHOP) | ⭐ 🔜 reels + 5-min in-shop demo |

**Arena differentiators to lead with (non-technical shops):** Hinglish/Telugu everything, <2-min wizard, counter-pay first, transparent shop-set rates (no surprise ink pricing), offline queue, privacy auto-delete, WhatsApp support + free remote setup/poster, khata book, exam-rush mode.

## 10. Order of work for Shiv
1. P0 + P1 Cloud & Auth + P2 Upload Pro + P3 Desktop Pro & Gen-Z QR Studio + P4 Packaging & Download Portal + P5 Zero-Cost Licensing + P6 Polish & Legacy Win7 Config (`v1.6.0`) are complete and verified locally (`PrintSmart-Arena-Setup-1.6.0.exe` built with `@electron/fuses` & staged into `site/updates/printsmart-arena/`, `74/74` `npm test` checks green, `npm run test:ui` `SELFTEST OK` + `AUDIT_SCREENS_OK` at `1366×768` with `0` overflows, `002_p2_print_options.sql` + P1/P2 Edge Functions live on Supabase; real shop-PC + dual-printer hardware pass, code-signing, and Win7 binary/OS run remain unverified via `docs/INSTALL-TEST-CHECKLIST.md`).
2. Pending deploy/config: apply `supabase/migrations/003_p5_licensing.sql` + set `ED25519_PRIVATE_PKCS8` and deploy `lease`/`ping`/`create-order` Edge Functions, deploy `infra/keepalive-worker/` Cloudflare cron, add Google OAuth Client ID/Secret in Supabase Dashboard (`Auth -> Providers -> Google`), deploy `site/` (with staged `updates/printsmart-arena/` or Cloudflare R2 if hosting large binaries separately) to `print.arenaai.in` (owner sign-off), and optionally drop in the 2-min walkthrough video URL + code-signing certificate.
3. Optional follow-ups: run `npm run dist:win7` + verify on Win7 hardware if requested, and add Razorpay/Cashfree webhook automation + opt-in dynamic ink pricing as shop volume grows.
