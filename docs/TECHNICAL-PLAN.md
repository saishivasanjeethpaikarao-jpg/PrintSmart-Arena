# Technical Plan — PrintSmart Arena

## 1. Guiding constraints
- Shop PCs are often old/low-RAM — keep the app light and the flow simple.
- Non-technical shop owners — big buttons, plain words, fast setup, no settings maze.
- Core flow must work on a shop Wi-Fi with no internet.
- Privacy by default — never keep customer files after print/reject.

## 2. Phases (from the original plan + what we added)

### P0 — Hardened local app (DONE 2026-12-13)
Scope: desktop app shell (Counter/History/Settings/Help/Plan), 3-step wizard, 30-day trial gate, PIN lock, Vault themes, tray + auto-start, print pipeline with fallback, customer page, customizable QR poster, atomic JSON store, hardened server (token auth, rate limits, 25 MB cap + magic-byte checks, CSP, atomic persistence, file auto-delete), 25-check test suite, Windows installer build.

### P1 — Cloud + auth (NEXT)
- Supabase(Postgres/Auth/Storage/Realtime) schema: `shops`, `branches`, `printers`, `orders`, `subscriptions` + RLS per shop.
- Shop-owner login (email/Google). Global branch QR link `/s/:branchId`.
- Signed file storage with 24h auto-delete; two-shop isolation test.
- Keep counter-pay approval.

### P2 — Upload pro
- pdf.js preview, auto page-count, page range, duplex, pages-per-sheet, A4 auto-fit, live price from shop rates.
- Test 1-page, 50-page, corrupt, and 30 MB files.

### P3 — Desktop pro + feel
- Multi-printer routing (B/W vs colour), printer status (jam/empty), active-job recovery, offline LAN queue, Telugu UI + voice, WhatsApp order alert, exam-rush mode, khata/credit book, display screen.

### P4 — Packaging + download portal
- Signed .exe, Hinglish SmartScreen screenshots, setup guide video, real update channel + releases page on printsmart.arenaai.in.

### P5 — Payments + subscription
- Razorpay/Cashfree (validated UPI) as shop-optional prepay; subscription + wallet credits; gating with grace period; plain-language expiry screen. Never block printing mid-order. Sandbox tests only.

### P6 — Polish / beat SmartPrinter
- Hindi/Telugu, customer status page, queue display page, reports (today ₹/pages), legacy Win7 build, screenshot-pass at shop-PC resolution.

## 3. Data model
```
shop settings (JSON): shopId, shopName, bwRate, colourRate, upiId, publicBaseUrl, theme,
  darkMode, language, pinType, pinHash, pinSalt, trialStartedAt, licenseKey,
  posterLang, posterShowRates, posterShowUpi, posterSize, shopToken (per-install), tokenDate, tokenSeq
order (JSON): id (16 hex), token (32 hex), tokenNo (daily int), shop, shopName, customer, phone,
  file, saved, mime, size, copies, pages, colour, rate, price, status,
  created, updatedAt, finishedAt, printedAt, fileDeleted, rejectedReason
files (PNG/JPG/PDF) stored in data/uploads/, deleted by TTL sweep
```

## 4. IPC surface (Electron)
- settings:get / settings:save — shop settings (token + hashes never leave the main process)
- orders:list / orders:act (approve/reject/done/printed/failed) — admin-authenticated
- print:order — serialized print queue, printer validation, PrintFailed state on error
- poster:preview / poster:print — QR poster (exact template used both)
- pin:status / pin:unlock / pin:lock / pin:set / pin:clear
- license:status — trial status + pin status
- update:check / update:install — electron-updater

## 5. Security posture
- Per-install shop token in `%APPDATA%\PrintSmart Arena\data\settings.json`; every admin API call needs `x-shop-token`.
- Per-order tokens gate customer status + file download.
- scrypt PIN/password hashing (per-shop salt).
- Path traversal blocked; static serving constrained to public/; no symlinks trusted.
- CSP on HTML pages; CORS limited to same-origin + localhost; OPTIONS preflight only for local dev origins.
- Rate limiting on upload (10/min, 60/hour) and admin API (120/min).
- No email/account to open the app for shops — plan page appears when trial expires.
- Never log shop token, customer files, or order tokens.

## 6. Error handling contract
- Never lose an order: print failure → PrintFailed + Retry + fallback opens file.
- Atomic JSON writes with .bak rollback; uploads validated before write; sweep on startup.
- Every customer-facing error in plain words + a Call support path.
- IPC handlers never throw raw — return { ok, reason }.
