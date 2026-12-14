# Current State — 2026-12-14

## Done and verified (automatic)
- Server integration suite: `npm test` in `app/` → **25/25 green**
  - health/service pages + CSP + logo + download-page branding
  - public shop info (no token leak)
  - QR PNG + wizard rate flow drives pricing + UPI id validation/publication
  - fake PDF rejected, extension/type mismatch rejected, path traversal blocked
  - token-gated list/file/status; approve/invalid transition; printed; done
  - admin token auth, rate limit, persistence across restart
  - 30-day trial gate (upload 402 after expiry)
  - PIN hashing/verification/no secret leak
- Electron self-test (`npm run test:ui`): boots the app, renders counter UI with 5 seeded orders (2 new / 2 waiting), checks navigation to Settings/History/Welcome, settings IPC round-trip, QR generation, poster preview, 5 theme swatches.
- Windows installer: `dist/PrintSmart-Arena-Setup-1.0.0.exe` + `latest.yml` (unsigned; SmartScreen warning expected).
- Site build: printsmart.arenaai.in landing + download + setup + releases page (feed-driven). Not deployed.

## Verified manually (dev)
- App shell navigation, welcome screen, counter layout, settings page, poster preview/print (in-dev run).

## NOT verified yet — requires real hardware
- Printer printing (any order): needs real printer on a real shop PC.
- QR scan from Android + iPhone (needs phone on same Wi-Fi).
- Paper jam / empty / printer off (expect PrintFailed + Retry).
- PC restart mid-queue (orders recovered).
- Internet off + upload via LAN (P3 offline mode).
- Installer on a fresh shop PC (SmartScreen path).
- Cloud auth/storage/RLS (P1).

## Known limitations (honest)
- unsigned .exe (SmartScreen warning until code signing)
- local LAN-only: no cloud sync, no cross-device sharing
- payment is cash/UPI deep link only; no gateway confirmations, no receipts
- no multi-printer routing yet (P3)
- no PDF page-count yet (P2) — customer enters page count manually, counter verifies
- no legacy Win7 build (modern Win10/11 x64 only)
- no Telugu UI / voice yet

## Recommended next steps (in order)
1. Sign .exe (get cert; electron-builder needs Developer Mode/admin on this machine).
2. Real shop-PC + printer test pass (see docs/TESTING.md).
3. P1 Supabase schema + shop-owner auth + cloud orders + 24h file auto-delete.
4. Deploy printsmart.arenaai.in + publish `latest.yml` + `.exe` to the update feed.
5. P2 upload pro (preview, page-count, duplex), P3 desktop pro, P5 payments, P6 polish.
