# PrintSmart Arena — Complete Project Context (A to Z)

> **Purpose of this file:** everything needed to resume this project in ANY AI model, app, or machine without losing context. Read this top-to-bottom, then look at the canonical source files. If in doubt, the code in `app/` is the source of truth; this doc explains intent and decisions.

**Last updated:** 2026-12-14 · **Repo:** https://github.com/saishivasanjeethpaikarao-jpg/PrintSmart-Arena · **Local folder:** `D:\Kaveri Files\Desktop\PrintSMART-ARENA`

---

## 1. What this is
PrintSmart Arena is Windows desktop software for non-technical **Xerox / print shops** (India first).

The problem it solves:
- Customers send files over WhatsApp, the shop hunts through chat, printing is manual, prices are guessed, theft/confusion are constant.
- Shop owners know nobody's order, what's paid, or what's pending.

The solution (the core flow):
1. Shop installs one-click `.exe` → 2-minute wizard (shop name + rates → printer select + test print → QR poster print).
2. QR poster goes on the counter. Customers scan it — no install, no account.
3. Customer uploads PDF/photo from phone, picks copies/B-W-colour, sees an exact price, sends; gets a daily **token number** + exact bill.
4. Order pops on the shop PC (sound + notification + queue, one active job at a time).
5. Shop collects payment → presses **Approve = Print** → silent print to the selected printer.
6. Status moves to Done; file auto-deletes.

**Non-negotiable rules:** payment collection is always at the counter (counter-pay first, prepay optional); never block printing for network/auth failure; files are never kept forever; the app stays usable cash-only.

## 2. Business goal
Sell subscription software to print-shop owners (₹149/month or ₹999/year, suggested offer — Shiv decides final price). 30-day free trial, then paid. Target first: Parul University stationary / print shops. English reel ads and a demo kit for promotion.

## 3. Brand & domain
- Product name: **PrintSmart Arena** (Arena original — never copy SmartPrinter code/branding/assets).
- Brand assets: Arena A logo (`logo.jpeg` in the root, `app/assets/icon.png` 512px, `tray.png` 32px, `site/assets/qr.png`).
- Brand colours: violet **#BD62FD** (accent) / **#7E03FC** (primary) / **#5314E7** (deep) on black **#07060C**. Per-shop themes come from the Palette Vault (see `docs/DECISIONS.md`).
- Site: **printsmart.arenaai.in** — landing + download + setup guide + releases portal (`site/`).
- Update feed: `https://printsmart.arenaai.in/updates/printsmart-arena` (electron-updater generic feed).
- App ID: `in.arenaai.printsmartarena` · Installer: `PrintSmart-Arena-Setup-<version>.exe` (NSIS, x64).

## 4. Target users & use cases
- **Shop owners** in Xerox / stationery shops (Hindi/English, limited technical skills) — see `Arena-Print-Antigravity-Plan.md` section 4 for UX rules.
- **Customers** — university students and faculty sending handouts/notes; no account, works on slow 4G.
- **First target shops**: Parul University stationary/print area.

## 5. What is built (P0 + hardening)
| Layer | State |
|---|---|
| Electron desktop app shell (Counter / History / Settings / Help / Plan) | ✅ built, self-tested |
| First-run welcome + 3-step wizard (details → printer → QR poster) | ✅ built |
| 30-day trial gate (new uploads blocked after expiry; queued prints still allowed) | ✅ built + tested |
| App lock (shop chooses PIN 4–8 digits or password, scrypt hashed, gates Settings/History) | ✅ built + tested |
| Vault themes (violet default + cobalt/emerald/orange/pink), dark/light, per-shop customisation | ✅ built |
| Tray app, auto-start (packaged), single instance, auto-update wiring | ✅ built (unsigned build) |
| Queue-first flow: one ACTIVE JOB, aggregated sound/notification, daily token numbers, history, batch printing | ✅ built |
| Hardened local server: per-install shop token, order tokens, rate limits, 25 MB cap + magic-byte checks, CSP, atomic persistence, file auto-delete (1h after print, 24h stale) | ✅ built + tested |
| Customer page (mobile-first, Hinglish, exact bill, token, status tracking, UPI deep link) | ✅ built |
| Customizable QR poster (Hindi/English, rates on/off, UPI QR on/off, A4/A5) with exact preview | ✅ built + tested |
| Installer build (NSIS x64) — `app/dist/PrintSmart-Arena-Setup-1.0.0.exe` + `latest.yml` | ✅ built (unsigned) |
| printsmart.arenaai.in site (landing + download + setup guide + releases) | ✅ built locally, NOT deployed |
| Real printer/phone/payment/firewall/hot-crash tests | ⏳ not done on real hardware |

## 6. What is NOT built yet (plan)
| Phase | Scope |
|---|---|
| P1 Cloud + auth | Supabase (Postgres/Auth/Storage/Realtime) schema: shops, branches, printers, orders, subscriptions + RLS; shop-owner login (email/Google); global branch QR link `/s/:branchId`; signed storage + 24h auto-delete; two-shop isolation test |
| P2 Upload pro | pdf.js preview, auto page-count, page range, duplex, pages-per-sheet, A4 auto-fit, live price from shop rates |
| P3 Desktop pro | Multi-printer routing (B/W vs colour), printer status (jam/empty), active-job recovery, offline LAN queue, Telugu UI + voice, WhatsApp order alert, exam-rush mode, khata/credit book, display screen |
| P4 Packaging + download portal | Signed .exe, Hinglish SmartScreen screenshots, setup guide video, real update channel + releases page |
| P5 Payments + subscription | Razorpay/Cashfree (validated UPI), subscription + wallet, gating with grace period, plain-language expiry screen |
| P6 Polish | Hindi/Telugu everything, queue display page, reports (today ₹/pages), legacy Win7 build, screenshot-pass at shop-PC resolution |

## 7. Architecture (target)
```
Customer phone ──QR──> Upload page (served by the shop's local server, or cloud host)
                           │  file + copies / B-W-colour / pages / UPI link
                           ▼
Local server ── JSON persistence (atomic + rollback) · shop settings · orders · file store
                           ▼
Electron desktop app — tray, sound + notification, queue-first UI, silent print to selected printer
                           ▼
Windows printer (existing driver)
```
- Stack: Electron 33 + plain HTML/CSS/JS renderer (no build step) + Node local server in the same process + qrcode + electron-updater.
- Cloud target: Supabase + Razorpay/Cashfree (P1/P5).
- Print pipeline: verified download → hidden window render → `webContents.print` (silent) → fallback opens the file (never loses an order).

## 8. Repository layout (canonical)
```
Arena-Print-Antigravity-Plan.md   original plan (reference)
logo.jpeg, branding board.jpeg    brand assets
app/                              THE APP (source of truth)
  electron/                       main process, preload, print.js, poster.js, renderer/
  server/                         local server: index.js, store.js, multipart.js, pricing.js, security.js
  shared/constants.js             constants: limits, statuses, trial days, themes
  public/                         customer upload page + download page (HTML/CSS/JS)
  test/smoke.js                   25-check integration suite
  assets/                         icons (icon.png, tray.png, branding board)
  docs/                           app README
site/                             printsmart.arenaai.in static site
docs/                             project docs (this set)
smartprinter-arena/               original reference prototype (do NOT copy its code into the app)
```

## 9. How to run / test / build
```bash
cd app
npm install
npm start           # local server only (http://localhost:4180)
npm run dev         # desktop app (starts its own server, port 4180+)
npm test            # 25 server/integration checks (cross-platform)
npm run test:ui     # Electron self-test (DOM, navigation, QR, poster, settings round-trip)
npm run dist:win    # builds dist/PrintSmart-Arena-Setup-1.0.0.exe + latest.yml
```
Site preview: `npx serve site` (opens printsmart.arenaai.in locally).

## 10. Security & data notes
- Shop admin API is protected by a per-install shop token (`x-shop-token` header). Customer file access needs the per-order token; file downloads never expose files across orders.
- Uploads: 25 MB max, multipart 26 MB cap, PDF/PNG/JPG, magic-byte check, rate limit 10/min + 60/hour, 25 MB file cap, per-shop rate card drives pricing.
- Orders, settings, pinHash stored atomically with `.bak` rollback.
- App stores data in `%APPDATA%\PrintSmart Arena\data` — survive defaults on uninstall (don't delete silently; add a "delete shop data" option later).
- Trial starts on first run; new uploads are gated (402) after expiry but prints are never blocked.
- Pushing to GitHub: never commit uploads/, data/, or real tokens; `.gitignore` covers them.

## 11. Decisions (see docs/DECISIONS.md for full log)
- Product name: PrintSmart Arena (Arena). Domain: printsmart.arenaai.in (not arenaai.in).
- First target: Parul University stationary/print shops. English reels later.
- Local LAN-first architecture for P0; Supabase comes at P1 (not before).
- Counter-pay first, UPI optional (shop confirms payment). FamPay is the account used to start receiving UPI money; eventually Razorpay/Cashfree + bank account for subscription revenue.
- PIN/password chosen by each shop; 30-day trial then paid; plan via printsmart.arenaai.in.
- Vault palette for themes; shop customisation via settings.
- App stores data locally; uninstall keeps data; reinstall restores.
- No email/account to open the app for shops; Plan page appears when trial expires.
- Original SmartPrinter prototype kept as reference (never copy its code).

## 12. Current state / what's next
- P0 + hardening is complete and self-tested (see docs/CURRENT-STATE.md).
- **Next:** real-hardware test pass on a shop PC (printer, QR scan, jam, restart, firewall), then P1 cloud/auth, then deploy site + publish update feed.
- **Pending decisions to confirm with Shiv (owner):** final pricing, signer certificate for .exe, Supabase project setup, domain DNS/hosting for printsmart.arenaai.in.

## 13. Hand-off checklist for a new AI / teammate
1. Read this file fully. Then `docs/PROJECT.md`, `docs/TECHNICAL-PLAN.md`, `docs/DECISIONS.md`, `docs/CURRENT-STATE.md`.
2. `cd app && npm install && npm test` — should be 25 checks green.
3. `npm run dev` or `npm run test:ui` — app must boot.
4. Never delete or rename things without reason; never commit uploads/data; never paste secrets.
5. When you change behavior, update the docs (and this file's date).
