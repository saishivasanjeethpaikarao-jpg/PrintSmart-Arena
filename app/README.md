# PrintSmart Arena — Desktop App

Windows desktop software for Xerox/print shops: customer scans the shop QR, uploads a PDF/photo from their phone, the order appears on the shop PC with sound + a daily token number, and the shop collects payment and presses **Approve = Print**.

Arena original product. Brand: PrintSmart Arena (Arena A logo + wordmark). Site: printsmart.arenaai.in.

## Stack
- Electron 33 + plain HTML/CSS/JS renderer (no build step for the UI).
- Local HTTP server embedded in the Electron main process (`server/`), also runnable standalone.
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
npm test             # 23 server/integration checks (cross-platform, Node only)
npm run test:ui      # Electron self-test: renders the UI, checks DOM + wizard + QR + IPC round-trip, saves screenshots
```

## Build Windows installer
```bash
npm run dist:win     # -> dist/PrintSmart-Arena-Setup-<version>.exe + dist/latest.yml
```
`signAndEditExecutable` is `false` in this environment because electron-builder's signing tools need Windows Developer Mode / admin. Enable it on a build machine with that privilege (or add a code-signing certificate) before selling.

## Data & privacy
- Orders, settings and uploaded files live in `%APPDATA%\PrintSmart Arena\data` (JSON + `uploads/`).
- Files are deleted 1 hour after print/reject, stale unclaimed uploads after 24h, order records after 7 days.
- Shop admin API is protected by a per-install shop token; customer file access needs the order token.
- Uploads are limited to 25 MB, PDF/PNG/JPG, magic-byte checked, and rate-limited.

## Known limits (honest status)
- Local LAN mode only: phone and PC must share Wi-Fi; Windows Firewall must allow the app. Cloud (Supabase) is the next phase.
- UPI deep link is optional and only opens the customer's UPI app; the shop confirms payment (soundbox/counter). No gateway callbacks yet.
- Duplex/pages-per-sheet/page-range and PDF auto page-count are P2.
- Real printer/jam/offline tests must run on the shop PC hardware.

## Layout
```
electron/    main process, preload, print pipeline, shop UI (renderer/)
server/      HTTP server, store, multipart parser, pricing, security helpers
public/      customer upload page + download page (served on the LAN)
shared/      constants used by all layers
test/        integration smoke test
assets/      brand icons
```
