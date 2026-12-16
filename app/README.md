# PrintSmart Arena — Desktop App

Windows desktop software for Xerox/print shops: customer scans the shop QR, uploads a PDF/photo from their phone, the order appears on the shop PC with sound + a daily token number, and the shop collects payment and presses **Approve = Print**.

Arena original product. Brand: PrintSmart Arena (Arena A logo + wordmark). Site: print.arenaai.in.

## Stack
- Electron 33 + plain HTML/CSS/JS renderer (no build step for the UI).
- Local HTTP server embedded in the Electron main process (`server/`), also runnable standalone.
- Cloud sync & auth (`cloud/`): `@supabase/supabase-js`, zero-dep `NodeWebSocket` (for Electron 33 / Node 20), `safeStorage`-encrypted `cloud-session.bin`, atomic `sync-outbox.json` with exponential backoff, Realtime + adaptive 15s/5s delta poll, pre-fetch cache, and Google PKCE / Email+Password auth.
- JSON persistence with atomic writes (`server/store.js`) in Electron `userData`.
- `qrcode` for the customer QR, `electron-updater` for updates.

## Dev
```bash
npm install
npm start        # server only (http://localhost:4180) for browser testing
npm run dev      # Electron app (starts its own server)
```

## Test
```bash
npm test             # 74 server/integration + P1–P6 offline checks (cross-platform, Node only)
npm run test:ui      # Electron self-test + 1366x768 13-view Dark/Light audit (SELFTEST OK + AUDIT_SCREENS_OK)
```

## Build & stage Windows installer (v1.6.0)
```bash
npm run dist:win       # -> dist/PrintSmart-Arena-Setup-1.6.0.exe + .blockmap + dist/latest.yml (applies @electron/fuses via afterPack.js)
npm run dist:win7      # -> dist-win7/PrintSmart-Arena-Legacy-Setup-1.6.0.exe (Win7/8 x64+ia32, Electron 22.3.27 via package.legacy.json)
npm run stage:release  # verifies sha512/size & stages .exe, .blockmap, latest.yml, release-info.json into ../site/updates/printsmart-arena/
```
`signAndEditExecutable` is `true`; the Arena icon + version metadata are applied to the exe (ProductName "PrintSmart Arena", Company "Arena"). On machines without Windows Developer Mode, electron-builder's `winCodeSign` toolset may need to be pre-seeded (it contains macOS symlinks that Windows can't extract without symlink privilege) at `%LOCALAPPDATA%\electron-builder\Cache\winCodeSign\winCodeSign-2.6.0`. See `../docs/INSTALL-TEST-CHECKLIST.md` for the Hinglish/English shop-PC install test checklist.

## Data & privacy
- Orders, settings and uploaded files live in `%APPDATA%\PrintSmart Arena\data` (JSON + `uploads/`), written atomically with `fsyncSync`, `.bak` recovery, and `.corrupt-<ts>` preservation on unrecoverable corruption.
- Files are deleted 1 hour after print/reject, stale unclaimed `Pending` uploads after 24h (active `Approved`/`PrintFailed` files are preserved), order records after 7 days.
- Shop admin API is protected by a per-install shop token (`pin:unlock` has a 30s cooldown after 5 wrong attempts); customer file access needs the order token and serves inline files with `Content-Security-Policy: default-src 'none'; sandbox` and `X-Frame-Options: DENY`.
- Uploads are limited to 25 MB per file (up to 20 files / 60 MB per order, `413` `Connection: close`), PDF/PPT/PPTX/DOC/DOCX/PNG/JPG/WEBP/BMP/GIF, magic-byte + OOXML `[Content_Types].xml` checked, `__proto__`-safe RFC 5987 multipart parsing, CORS `Origin: null` / invalid `Host` rejection, and rate-limited (including `/api/orders/:id`, `/files/*`, and `/api/qr`).
- Electron hardening includes a per-order duplicate-print guard, `fsyncSync` + `.bak` desktop settings durability, `pin:unlock` cooldown, unique temp HTML paths for concurrent poster preview/export, startup crash recovery (`Approved` -> `PrintFailed` with `crashRecoveredCount` banner), 1h `Reprint` (`print:reprint`) on `Printed` orders, and P2 silent `duplexMode` + `pdf.js` N-up (`1`/`2`/`4`) & page-range sheet rendering.

## Known limits (honest status)
- P1 Cloud + Auth and P2 Upload Pro are live on Supabase (`mehvmxjpwxhechmcqixu`) with offline LAN QR fallback (`qrMode: 'cloud' | 'lan'`). Pending manual steps: add Google OAuth Client ID/Secret in Supabase Dashboard (`Auth -> Providers -> Google`) and deploy `site/` to `print.arenaai.in` (owner sign-off).
- P3 Desktop Pro + Gen-Z QR Studio (`v1.3.0`) and P4 Packaging + Auto-Update + Trilingual Download Portal (`v1.4.0`, `deleteAppDataOnUninstall: false`, `stage:release`) are built and tested offline: 9 poster templates + styled vector QR + Telugu (`te`) UI/voice, B/W vs Colour printer routing & status health, Exam Rush Mode + shortcuts, Khata credit book, Live Queue Display (`/display`), WhatsApp owner alerts, `photoEnhance` image cleanup, and 30d/all Reports + CSV export.
- P5 Zero-Cost Licensing & Activation Studio (`v1.5.0`) is built and tested offline (`test/p5.js`): Ed25519 online leases (`14d` trial / `30d` paid) & offline `PSA1.*` activation keys (`scripts/issue-license.js`), 48h `TRIAL_STARTER` grace + `HKCU\Software\PrintSmartArena` Registry monotonic watermarks + `safeStorage` `lic.bin`, clock rollback/drift guards (`-5m` / `±30m`), `@electron/fuses` binary hardening (`afterPack.js`), hard `402` server/Electron gates (keeping CSV exports `200`), and `#view-plan` WhatsApp (`+91 7842076378`) plans (`₹149/1M`, `₹399/3M`, `₹699/6M`, `₹1,199/1Y`, `Lifetime Offline`).
- P6 Auto-Update UX, Arena (`arenaai.in`) Branding, Trilingual `/display`, `1366×768` Audit & Legacy Win7 Config (`v1.6.0`) is built and verified locally (`test/p6.js` + `npm run test:ui`): non-blocking `#updatePill`/`#updateCard` update UX, `ARENA_BADGE_SVG` across all 9 poster templates, favicons & `#helpArenaCard`/`#railArenaChip`, trilingual `/display` (`en`/`hi`/`te`), zero-overflow `1366×768` Dark/Light audit across 13 screens, and `package.legacy.json` (`Electron 22.3.27`, `x64`+`ia32` NSIS).
- UPI deep link is optional and only opens the customer's UPI app; the shop confirms payment (counter/UPI/Khata). Automated Razorpay/Cashfree webhooks are deferred until shop volume scales.
- Real dual-printer routing, jam/offline recovery, SmartScreen/Firewall flow on a fresh PC, uninstall/reinstall data survival, live auto-update, live Supabase `lease`/`ping` deploy, `site/` / R2 hosting deploy, Legacy Win7 (`dist:win7`) binary/OS run, and physical QR/display tests remain unverified on real hardware / live infra (see `../docs/INSTALL-TEST-CHECKLIST.md`).

## Layout
```
cloud/       Supabase auth, encrypted session, outbox, WebSocket, Realtime/delta sync
electron/    main process, preload, license.js, afterPack.js, print pipeline, QR & Poster Studio (qr.js, poster.js), shop UI (renderer/)
server/      HTTP server, store, Khata store (khata.js), multipart parser, pricing, security helpers
public/      customer upload page + live display board (/display) + download page + bundled pdf.js
scripts/     release staging helper (stage-release.js) + license CLI (issue-license.js)
shared/      constants used by all layers (incl. OWNER_WHATSAPP & PLAN_CATALOG)
test/        integration smoke test (smoke.js + p1.js + p2.js + p3.js + p4.js + p5.js + p6.js)
assets/      brand icons
```
