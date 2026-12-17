# PrintSmart Arena — Complete Project Context (A to Z)

> **Purpose of this file:** everything needed to resume this project in ANY AI model, app, or machine without losing context. Read this top-to-bottom, then look at the canonical source files. If in doubt, the code in `app/` is the source of truth; this doc explains intent and decisions.

**Last updated:** 2026-12-15 · **Repo:** https://github.com/saishivasanjeethpaikarao-jpg/PrintSmart-Arena · **Local folder:** `D:\Kaveri Files\Desktop\PrintSMART-ARENA`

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
Sell subscription software to print-shop owners (**1 Month ₹149**, **3 Months ₹399**, **6 Months ₹699**, **1 Year ₹1,199**, plus **Lifetime Offline / Custom** via WhatsApp `+91 7842076378`). 30-day free trial (with 48h offline starter grace), then paid. Target first: Parul University stationary / print shops. English reel ads and a demo kit for promotion.

## 3. Brand & domain
- Product name: **PrintSmart Arena** (Arena original — never copy SmartPrinter code/branding/assets).
- Brand assets: Arena A logo (`logo.jpeg` in the root, `app/assets/icon.png` 512px, `tray.png` 32px, `site/assets/qr.png`).
- Brand colours: violet **#BD62FD** (accent) / **#7E03FC** (primary) / **#5314E7** (deep) on black **#07060C**. Per-shop themes come from the Palette Vault (see `docs/DECISIONS.md`).
- Site: **print.arenaai.in** — landing + download + setup guide + releases portal (`site/`).
- Update feed: `https://print.arenaai.in/updates/printsmart-arena` (electron-updater generic feed).
- App ID: `in.arenaai.printsmartarena` · Installers: `PrintSmart-Arena-Setup-<version>.exe` (NSIS Win10/11 x64, Electron 33) and legacy config `app/package.legacy.json` (`PrintSmart-Arena-Legacy-Setup-<version>.exe`, NSIS Win7/8 x64+ia32, Electron 22.3.27).

## 4. Target users & use cases
- **Shop owners** in Xerox / stationery shops (Hindi/English, limited technical skills) — see `Arena-Print-Antigravity-Plan.md` section 4 for UX rules.
- **Customers** — university students and faculty sending handouts/notes; no account, works on slow 4G.
- **First target shops**: Parul University stationary/print area.

## 5. What is built (P0 + P1 Cloud + P2 Upload Pro + P3 Desktop Pro + P4 Packaging & Portal + P5 Zero-Cost Licensing + P6 Polish & Legacy Config)
| Layer | State |
|---|---|
| Electron desktop app shell (Counter / History / Khata / Settings / Help / Plan) | ✅ built, self-tested (`1366×768` Dark & Light, 0 overflows) |
| First-run welcome + 3-step wizard (details → printer → QR poster) | ✅ built |
| P5 Zero-Cost Anti-Crack Licensing (`app/electron/license.js`, `supabase/functions/lease/`, `app/scripts/issue-license.js`, `HKCU\Software\PrintSmartArena`, `safeStorage` `lic.bin`): 48h `TRIAL_STARTER` grace -> `NEEDS_ONLINE`, Ed25519 signed 14d trial / 30d paid leases, `PSA1.*` offline activation keys (`*` / `machineHash` / 12-char `machineCode`), `lifetime_offline` (forever offline + yearly Cloud QR add-on), `CLOCK_ROLLBACK` (`-5m`) & `CLOCK_WRONG` (`±30m` without wiping existing leases), `REVOKED` / `DEVICE_LIMIT`, hard `402` server & Electron gates (`POST /api/orders`, `/approve`, `executePrintOrder`, `poster:print`, `display:open`) while keeping read-only CSV export `200`, plus `@electron/fuses` (`app/electron/afterPack.js`) | ✅ built + tested (offline suite; live Supabase deploy pending) |
| P5 Plan & Activation Studio + Website Pricing (`#view-plan`, `site/index.html`): `1M ₹149`, `3M ₹399` (Save ₹48), `6M ₹699` (Save ₹195), `1Y ₹1,199` (Save ₹589), `Lifetime Offline / Custom`, pre-filled WhatsApp `+91 7842076378`, Machine Code copy, offline `PSA1.*` key activator, and Cloudflare free-tier keepalive cron (`infra/keepalive-worker/`, `ping`) | ✅ built + tested (worker/migration deploy pending) |
| App lock (shop chooses PIN 4–8 digits or password, scrypt hashed, gates Settings/History) | ✅ built + tested |
| Vault themes (violet default + cobalt/emerald/orange/pink), dark/light, per-shop customisation | ✅ built |
| Tray app, auto-start (`setLoginItemSettings`), single instance, auto-update wiring (`latest` / `beta` channel, `allowDowngrade: false`) | ✅ built (unsigned build) |
| Queue-first flow: one ACTIVE JOB, Exam Rush Mode (smallest-sheet priority + `Enter`/`K`/`R`/`W` shortcuts), multi-file orders (up to 20 files/order), aggregated sound + Voice Token Announcer (`en-IN`/`hi-IN`/`te-IN`), daily token numbers (local time), counter file check + bill adjust + `photoEnhance` scan cleanup, Cash/UPI/Khata settlement, 1-click WhatsApp alerts, history + 30d/all reports + CSV export, batch printing, 1h Reprint on `Printed` orders | ✅ built + tested |
| Multi-printer routing & health (`app/electron/print.js`): B/W (`printerBw`) vs Colour (`printerColour`) routing + per-order override, Windows/CUPS status classification (`Ready`/`Printing`/`Paper Jam`/`Out of Paper`/`Offline`/`Error`) in topbar & settings | ✅ code + unit-tested (needs real dual printers) |
| Khata credit book (`app/server/khata.js`, `/api/khata*`, `POST /api/orders/:id/payment`, `#view-khata`): atomic `khata.json` + `.bak` + `.corrupt-<ts>` quarantine, search, charge/settle math, per-order dedupe, 200-entry cap | ✅ built + tested |
| Live Queue Display Screen (`/display`, `/display.js`, `/api/display`, `display:open`): high-contrast TV/tablet queue board polling every 3s with chime & Shop QR (zero filenames/file URLs/tokens leaked) | ✅ built + tested |
| Hardened local server: per-install shop token, order tokens, rate limits (including `/api/orders/:id`, `/files/*`, `/api/qr`, `/api/display`), 25 MB/file (60 MB order) cap + `Connection: close` on 413, magic-byte + OOXML `[Content_Types].xml` checks, CORS `Origin: null` & `Host` validation, CSP + sandbox headers on `/files/*`, zero-copy/`__proto__`-safe RFC 5987 multipart, `fsyncSync` + `.corrupt-<ts>` atomic persistence, file auto-delete (1h after print, 24h stale Pending while preserving `Approved`/`PrintFailed`, print-queue sweep) | ✅ built + tested |
| Electron hardening: per-order duplicate-print guard, `fsyncSync` + `.bak` desktop settings durability, `pin:unlock` 30s brute-force cooldown after 5 failures, `before-quit` server stop, unique `randomUUID()` temp HTML paths, cross-origin token stripping, LibreOffice existence check, startup crash recovery (`Approved` → `PrintFailed` with `crashRecoveredCount` banner) | ✅ built + tested |
| P1 Supabase backend (`supabase/`, project `mehvmxjpwxhechmcqixu`): 6 RLS-protected tables (`shops`, `branches`, `printers`, `orders`, `order_items`, `subscriptions`), `bootstrap_shop`/`next_daily_token`/`get_public_branch`/`get_customer_order`/`get_expired_storage_paths` RPCs, private `print-files` bucket + Storage RLS, 4 Edge Functions (`create-order`, `confirm-order`, `get-order`, `sweep-files`) | ✅ live-verified (incl. two-shop RLS isolation) |
| P1 Desktop Cloud Sync & Auth (`app/cloud/`): `@supabase/supabase-js` + zero-dep `NodeWebSocket` (Node 20/Electron 33), `safeStorage`-encrypted `cloud-session.bin`, Email+Password & Google OAuth PKCE loopback (`127.0.0.1`), `Cloud` vs `Offline Wi-Fi` QR mode switch, Realtime + adaptive 15s/5s delta poll, pre-fetch magic-byte verified cache, atomic `sync-outbox.json` with coalescing & exponential backoff | ✅ built + tested |
| P1 Cloud customer upload page (`site/s/`): `/s/:branchId` (<40 KB initial, zero build tools), resilient XHR upload with retry/409 recovery, `402` trial handling, `sessionStorage` reload recovery, Hinglish/English/Telugu toggle, UPI link | ✅ built locally, NOT deployed |
| P2 Upload Pro (`app/public/` + `site/s/` + `app/server/` + `app/electron/` + `supabase/002_p2_print_options.sql`): lazy-loaded `pdf.js` (`6.5.438`) page preview (`< 1 / N >` canvas), automatic PDF page count, corrupt/locked PDF rejection, page range (`1-5, 8`), duplex (`1-Side` / `2-Side`), pages-per-sheet (`1`, `2`, `4`), A4 auto-fit, and silent Electron duplex + N-up print rendering | ✅ built + live on Supabase + tested |
| Customer page (mobile-first, Hinglish/English/Telugu, multi-file cart, exact bill, token, status tracking + refresh recovery, photo/PDF preview, shop theme sync, UPI deep link) | ✅ built + tested |
| Gen-Z QR Poster Studio (`app/electron/qr.js` + `poster.js`): 9 templates (`neon`, `brutal`, `campus`, `hologram`, `standee`, `inksaver`, `bold`, `split`, `minimal`), QR styles (`square`/`dots`/`rounded`/`diamond`) & eye styles (`sharp`/`rounded`/`leaf`), center QR badge (1–6 chars), Gen-Z tagline chips, A4/A5/A6, Hinglish/English/Bilingual/Telugu, custom color/headline/note, inline UPI ID -> auto QR + standalone UPI QR PNG export, 50%–200% + Fit vector zoom, Cloud/LAN toggle, Print + Save PNG + Save PDF | ✅ built + tested |
| Installer build (NSIS x64, `@electron/fuses` via `afterPack.js`, `deleteAppDataOnUninstall: false`) — `app/dist/PrintSmart-Arena-Setup-1.7.0.exe` + `latest.yml` + `stage:release` + Legacy Win7 config (`app/package.legacy.json`, `npm run dist:win7`) | ✅ v1.7.0 built & staged locally (unsigned; Legacy Win7 binary/OS run unverified) |
| P6 Auto-Update Recommendation UX, Arena (`arenaai.in`) Brand Marks/Favicons, Trilingual `/display`, & `1366×768` Audit (`#updatePill`, `#updateCard`, `#updateProgressFill`, `update:checking/available/progress/none/ready/ready-meta/error`, `ARENA_BADGE_SVG` across 9 poster templates, `#helpArenaCard`/`#railArenaChip`, `DISPLAY_T` EN/HI/TE, `1366×768` 13-view Dark/Light audit) | ✅ built + self-tested (`0` overflows at `1366×768`) |
| print.arenaai.in site (landing + trilingual download portal + SmartScreen SVG guide + video slot + install checklist + `/updates/printsmart-arena/` + `/desktop/x64/*` + `/s/:branchId` + Arena `arenaai.in` badges/favicons) | ✅ built & staged locally, NOT deployed (R2/CDN large-installer hosting TBD if needed) |
| Real printer/phone/payment/firewall/SmartScreen/hot-crash/Win7-PC tests | ⏳ not done on real hardware (see `docs/INSTALL-TEST-CHECKLIST.md`) |

## 6. What is NOT built / pending deploy & hardware verification
| Phase | Scope |
|---|---|
| P1 manual dashboard / deploy follow-ups | Add Google OAuth Client ID/Secret in Supabase Dashboard -> Auth -> Providers -> Google; deploy `site/` to `print.arenaai.in` (owner sign-off; Cloudflare R2/object storage optional for large `.exe` CDN hosting) |
| P4 remaining polish (manual/hardware) | Code-signing certificate for `.exe` (removes SmartScreen warning), record & drop in 2-min walkthrough video URL, real shop-PC install pass via `docs/INSTALL-TEST-CHECKLIST.md` |
| P5 deploy & optional gateway | Apply `003_p5_licensing.sql`, set `ED25519_PRIVATE_PKCS8` + deploy `lease` / `ping` / `create-order` Edge Functions, deploy `infra/keepalive-worker/` cron; optional future Razorpay/Cashfree webhook checkout |
| P6 remaining hardware / legacy verification | Run `npm run dist:win7` (`app/package.legacy.json` Electron 22.3.27 `x64`+`ia32`) and test on a real Windows 7 SP1 / 8 shop PC if legacy customers request it; optional future dynamic ink pricing |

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
  cloud/                          Supabase auth, encrypted session, outbox, WebSocket, Realtime/delta sync
  electron/                       main process, preload, license.js, afterPack.js, print.js, qr.js, poster.js, renderer/
  server/                         local server: index.js, store.js, khata.js, multipart.js, pricing.js, security.js
  shared/constants.js             constants: limits, statuses, payment modes, languages, trial days, themes, OWNER_WHATSAPP, PLAN_CATALOG
  public/                         customer upload page + live display board + download page (HTML/CSS/JS)
  package.legacy.json               Windows 7/8 Electron 22.3.27 (x64+ia32) NSIS build config
  test/                           smoke.js + p1.js + p2.js + p3.js + p4.js + p5.js + p6.js (74-check offline integration suite)
  scripts/                        stage-release.js (atomic release staging) + issue-license.js (PSA1.* keys, --apply, --export-csv)
  assets/                         icons (icon.png, tray.png, branding board)
  docs/                           app README
infra/keepalive-worker/           free Cloudflare Cron Worker (0 6 */2 * *) keeping Supabase free tier awake
supabase/                         P1/P2/P5 SQL migrations, RLS, RPCs, and 6 Deno Edge Functions (incl. lease & ping)
site/                             print.arenaai.in static site + /s/:branchId cloud upload page
docs/                             project docs (this set)
smartprinter-arena/               original reference prototype (do NOT copy its code into the app)
```

## 9. How to run / test / build
```bash
cd app
npm install
npm start           # local server only (http://localhost:4180)
npm run dev         # desktop app (starts its own server, port 4180+)
npm test            # 74 server/integration + P1–P6 offline checks (cross-platform)
npm run test:ui     # Electron self-test + 1366x768 13-view Dark/Light audit (AUDIT_SCREENS_OK + SELFTEST OK)
npm run dist:win    # builds dist/PrintSmart-Arena-Setup-1.7.0.exe + latest.yml (with @electron/fuses)
npm run dist:win7   # legacy Windows 7/8 NSIS x64+ia32 build via package.legacy.json (Electron 22.3.27)
npm run stage:release # verifies & stages .exe, .blockmap, latest.yml, release-info.json into site/updates/printsmart-arena/
```
Site preview: `npx serve site` (opens print.arenaai.in locally).

## 10. Security & data notes
- Shop admin API is protected by a per-install shop token (`x-shop-token` header). Customer file access needs the per-order token; file downloads never expose files across orders.
- Uploads: 25 MB max per file (up to 20 files / 60 MB total per order), PDF/PPT/PPTX/DOC/DOCX/PNG/JPG/WEBP/BMP/GIF, magic-byte check, rate limit 10/min + 60/hour, per-shop rate card drives pricing.
- Orders, settings, pinHash stored atomically with `.bak` rollback.
- App stores data in `%APPDATA%\PrintSmart Arena\data` — survive defaults on uninstall (don't delete silently; add a "delete shop data" option later).
- Trial starts on first run; new uploads are gated (402) after expiry but prints are never blocked.
- Pushing to GitHub: never commit uploads/, data/, or real tokens; `.gitignore` covers them.

## 11. Decisions (see docs/DECISIONS.md for full log)
- Product name: PrintSmart Arena (Arena). Domain: print.arenaai.in (not arenaai.in).
- First target: Parul University stationary/print shops. English reels later.
- Local LAN-first architecture for P0; Supabase comes at P1 (not before).
- Counter-pay first, UPI optional (shop confirms payment). FamPay is the account used to start receiving UPI money; eventually Razorpay/Cashfree + bank account for subscription revenue.
- PIN/password chosen by each shop; 30-day trial then paid; plan via print.arenaai.in.
- Vault palette for themes; shop customisation via settings.
- App stores data locally; uninstall keeps data; reinstall restores.
- No email/account to open the app for shops; Plan page appears when trial expires.
- Original SmartPrinter prototype kept as reference (never copy its code).

## 12. Current state / what's next
- P0 + P1 Cloud + P2 Upload Pro + P3 Desktop Pro & Gen-Z QR Studio + P4 Packaging/Download Portal + P5 Zero-Cost Licensing + P6 Auto-Update UX, Arena Branding, Trilingual `/display`, 1366×768 Polish & Legacy Win7 Config (`v1.6.0`) are complete and verified locally (see `docs/CURRENT-STATE.md` and `docs/INSTALL-TEST-CHECKLIST.md`).
- **Next:** Apply `supabase/migrations/003_p5_licensing.sql` + set `ED25519_PRIVATE_PKCS8` & deploy `lease`/`ping`/`create-order` Edge Functions + deploy `infra/keepalive-worker/`, deploy `site/` (with staged `updates/printsmart-arena/` or Cloudflare R2 if hosting `.exe` separately) to `print.arenaai.in` (owner sign-off), add Google OAuth Client ID/Secret in Supabase Dashboard, and run the shop-PC install + dual-printer hardware pass using `docs/INSTALL-TEST-CHECKLIST.md`.
- **Pending decisions to confirm with Shiv (owner):** signer certificate for `.exe`, Google OAuth credentials, Supabase P5 migration/deploy, Cloudflare R2 / hosting deploy sign-off for `print.arenaai.in`, and whether to build/ship `dist:win7` for Win7 shops.

## 13. Hand-off checklist for a new AI / teammate
1. Read this file fully. Then `docs/PROJECT.md`, `docs/TECHNICAL-PLAN.md`, `docs/DECISIONS.md`, `docs/CURRENT-STATE.md`.
2. `cd app && npm install && npm test` — should be 74 checks green.
3. `npm run dev` or `npm run test:ui` — app must boot.
4. Never delete or rename things without reason; never commit uploads/data; never paste secrets.
5. When you change behavior, update the docs (and this file's date).
