# Testing Checklist

## Automated (this machine) — PASSING
- `npm test` in `app/` (`test/smoke.js` + `test/p1.js` + `test/p2.js` + `test/p3.js` + `test/p4.js` + `test/p5.js` + `test/p6.js`): **74 checks**
  - health/page/CSP/logo/download-page
  - public shop info (no token leak)
  - QR PNG
  - upload PDF + correct shop-rate price
  - multi-file upload (PDF + PNG + PPTX + DOCX + WEBP) + per-item bill adjust + fake PPTX/ZIP (incl. missing `[Content_Types].xml`) rejected
  - fake PDF rejected (magic bytes), extension/type mismatch rejected
  - admin API locked without/with wrong shop token
  - admin order list, token not leaked
  - file download locked, owner token works, `/files/*` inline CSP (`default-src 'none'; sandbox`), `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`
  - CORS `Origin: null` and invalid `Host` header rejection
  - multipart `__proto__` safety, zero-copy view, RFC 5987 `filename*=`, escaped quotes
  - customer status, approve/invalid transition, printed, done
  - shop rate change (including decimals) drives pricing
  - counter bill adjustment + customer status sync
  - UPI id validation (400 on invalid) + publication
  - path traversal blocked
  - 30-day trial gate (402 after expiry) + PIN hashing/no secret leak
  - upload rate limit (10/min) + `/api/orders/:id` & `/files/*` rate limits (120/min) + `413` `Connection: close`
  - file auto-delete TTL sweep after print (deletes finished/stale `Pending`, preserves `PrintFailed` files)
  - persistence across restart (`fsyncSync`) + keep-alive `stop()` + `.corrupt-<ts>` preservation on corrupt JSON
  - P1 offline cloud & resilience checks (`test/p1.js`): `SyncOutbox` key coalescing/exponential backoff/reload, startup crash recovery (`Approved` -> `PrintFailed` + `crashRecoveredAt`), deterministic 16-hex `cloudIdToLocalId` + `upsertCloudOrder` (preserves cloud `tokenNo`), mocked `CloudClient` (`Uploading` skip, signed-URL pre-fetch magic-byte check, pending outbox guard, fake-PDF rejection), `qrMode` (`cloud` vs `lan`), `safeStorage` session encryption + fallback, and `site/s/app.js` `branchId` parsing + `/s/*` rewrites
  - P2 Upload Pro checks (`test/p2.js`): `parsePageRange` & `calculatePrice` (1-page, 50-page, `1-10, 21-30`, 2-up/4-up, duplex, invalid throws), real `pdfjs-dist` (`6.5.438`) 1-page & 50-page detection + corrupt PDF rejection, `/vendor/pdf.min.mjs` served (`200`), 1-page & 50-page PDF upload (`pageRange`, `duplex`, `2-up`, `detectedPages`, `fitA4`), invalid `pageRange` (`400`), >25 MB file (`413` `Connection: close`), `/adjust` P2 updates, and `node --check` on `public/app.js`, `site/s/app.js`, `renderer/app.js`
  - P3 Desktop Pro & Gen-Z QR Studio checks (`test/p3.js`): `qr.js` (`QR_STYLES`, `QR_EYES`, `buildQrSvg`, `qrToSvgDataUrl` with center badge & invalid hex fallback), `poster.js` (all 9 templates incl. `neon`, `brutal`, `campus`, `hologram`, Telugu `te` copy, A4/A5/A6), `KhataStore` (atomic persistence, `.corrupt-<ts>` quarantine, math, search, dedupe & 200-entry cap), P3 server APIs (`GET/POST/DELETE /api/khata*` + `x-shop-token` auth, `POST /api/orders/:id/payment` Khata dedupe, `GET /api/reports?range=today|week|month|all`, `/display` + `/display.js` + `/api/display` zero-leak privacy, `photoEnhance` & `printerTarget` persistence + `/adjust`), `print.js` (`pickPrinterForOrder` B/W vs Colour routing + `classifyPrinterStatus`), UI i18n parity (`T.en`/`T.hi`/`T.te`), `renderer/index.html` unique IDs (`197`), and `node --check` on all non-vendor JS files
  - P4 Packaging, Auto-Update, Download Portal & Release Staging checks (`test/p4.js`): `app/package.json` `>=1.4.0` NSIS invariants (`oneClick: true`, `deleteAppDataOnUninstall: false`, shortcuts, generic publish feed, `stage:release` script), `site/vercel.json` + `site/_redirects` (`/s/*` and `/desktop/x64/*` -> `/updates/printsmart-arena/*`), `site/app.js` `parseFeedYaml` & `fmtSize` (parses `latest.yml`/`beta.yml`, rejects missing fields & `../` traversal), `site/download.html` / `site/index.html` / `app/public/download.html` (unique IDs, zero `"aanewala"`, 4 SmartScreen/Defender/Firewall SVG mockups, `#setupVideo`, 5-item `#installChecklist`, channel selector, 65-key EN/HI/TE parity), and `stage-release.js` temp-dir tests (full, `beta` + `--meta-only`, `--dry-run`, missing/tampered `.exe` / `.blockmap` rejection)
  - P5 Zero-Cost Anti-Crack Licensing, Plans & Hard Gates checks (`test/p5.js`): `OWNER_WHATSAPP` (`+917842076378`) & `PLAN_CATALOG` (`1m: ₹149`, `3m: ₹399`, `6m: ₹699`, `1y: ₹1,199`, `lifetime_offline`, `custom`), `license.js` & `issue-license.js` `PUBLIC_KEY_PEM` parity + `>=1.5.0` + `afterPack.js` fuses, 48h `TRIAL_STARTER` -> `NEEDS_ONLINE` + `lic.bin` deletion blocked by Registry watermark, `CLOCK_ROLLBACK` (`< lastSeen - 5m`) & `CLOCK_WRONG` (`±30m` drift without wiping existing valid lease), online Ed25519 leases (`14d` trial, `30d` paid, `TRIAL_EXPIRED`, `SUBSCRIPTION_EXPIRED`, `REVOKED`, `DEVICE_LIMIT`), offline `PSA1.*` keys (`*`, `machineHash`, 12-char `machineCode` prefix, tampered signature rejected, `lifetime_offline` `allowed: true` + `cloudAllowed` gating), `PrintServer` `402` hard gates (`POST /api/orders`, `POST /api/orders/:id/approve`; `GET /api/orders`, `/api/reports`, `/api/khata`, `/api/license` -> `200`), Plan & Activation Studio UI cards/prices/WhatsApp links, `381`-key `T.en`/`T.hi`/`T.te` parity, `232` unique HTML IDs, and `node --check` on non-vendor JS files
  - P6 Auto-Update UX, Arena Branding/Favicons, Trilingual `/display`, Legacy Win7 Config & `1366×768` Polish checks (`test/p6.js`): `app/package.legacy.json` (`electronVersion: "22.3.27"`, `x64`+`ia32` NSIS, `deleteAppDataOnUninstall: false`, `afterPack`) & `package.json` `v1.6.0` + `dist:win7` script, `main.js`/`preload.js`/`renderer/` update recommendation hooks (`update:checking`, `update:available`, `update:progress`, `update:none`, `update:ready`, `update:ready-meta`, `update:error`, `isNewerVersion`, `#updatePill`, `#updateCard`, `#updateProgressFill`, `openArena`), `ARENA_BADGE_SVG` across all 9 poster templates in `poster.js`, `<link rel="icon"` favicons across `app/public/*.html` and `site/**/*.html`, `#helpArenaCard`/`#railArenaChip` & `by Arena` links, trilingual `/display` (`DISPLAY_T` 20-key EN/HI/TE parity + `1366×768` CSS rules), `381`-key `T.en`/`T.hi`/`T.te` parity, unique HTML IDs, and `node --check` across all non-vendor JS files
- `npm run test:ui`: Electron self-test + `1366×768` multi-screen Dark/Light layout audit (`SELFTEST OK` + `AUDIT_SCREENS_OK`, `"overflows":[]` across 13 views/tabs)
  - main UI DOM: hero order, queue rows, stats, shop name, brand logo, Cloud/LAN status pill
  - Gen-Z QR Poster Studio: 9 templates, QR style/eye/badge, Telugu option, inline UPI ID -> auto QR conversion, optional standalone UPI QR PNG export, 50%–200% + Fit vector zoom preview
  - Electron hardening: duplicate-print guard, `fsyncSync` + `.bak` durability, `pin:unlock` 30s cooldown, unique temp HTML paths, startup crash recovery (`Approved` -> `PrintFailed`), 1h `Reprint`, P2 `duplexMode` + N-up `pdf.js` print sheet renderer, P3 `photoEnhance` CSS & multi-printer routing
  - wizard opens at step 1, 5 theme swatches, QR data URL generated from active QR URL
  - settings IPC round-trip persists and reloads
  - screenshots saved to a temp `psa-selftest-*` folder
- Live Supabase verification (`mehvmxjpwxhechmcqixu`): 6-table schema + RLS (`001_p1_init.sql` + `002_p2_print_options.sql`), two-shop RLS isolation verified, 4 Edge Functions (`create-order`, `confirm-order`, `get-order`, `sweep-files`) deployed & tested.
- Windows installer (`app/dist/PrintSmart-Arena-Setup-1.6.0.exe`, `latest.yml` `version: 1.6.0`, `@electron/fuses` applied via `afterPack.js`) + staged locally into `site/updates/printsmart-arena/` via `npm run stage:release` (unsigned; Legacy Win7 `dist:win7` binary not built/run on Win7 hardware).

## Mandatory before selling (real shop PC + printer)
See the full step-by-step counter guide in [`docs/INSTALL-TEST-CHECKLIST.md`](INSTALL-TEST-CHECKLIST.md).
- [ ] Install `PrintSmart-Arena-Setup-1.6.0.exe` on a real Windows 10/11 shop PC (SmartScreen `More info -> Run anyway`, Defender `Allow/Restore`, Firewall `Allow access`), verify auto-start on reboot, and confirm uninstall/reinstall keeps `%APPDATA%\PrintSmart Arena\data` intact
- [ ] Wizard: shop name/rates/printer/test print
- [ ] Dual-printer routing: B/W job -> B/W printer (`printerBw`), Colour/Mixed job -> Colour printer (`printerColour`)
- [ ] QR poster print + scan from Android and iPhone; verify `/display` live queue board on TV/tablet
- [ ] PDF and photo upload (`photoEnhance` ID cleanup); B/W and colour; 20 copies
- [ ] Paper jam / paper empty / printer off → order shows PrintFailed + Retry, file not lost
- [ ] PC restart mid-queue → orders recovered
- [ ] Phone on shop Wi-Fi (internet off) → upload still works (LAN)
- [x] Two-shop isolation (verified on live Supabase RLS)
- [ ] Google OAuth real browser login (once Client ID/Secret added in Supabase Dashboard)
- [ ] Deploy `site/` to `print.arenaai.in` and verify live `/s/:branchId` on slow 4G
- [ ] Update from an older installed version via the print.arenaai.in feed
- [ ] Low-RAM old PC test

## Pilot
- 1 friendly shop free for 7 days, watch the first 20 orders, fix the top 3 confusions before charging.
