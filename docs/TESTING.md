# Testing Checklist

## Automated (this machine) — PASSING
- `npm test` in `app/`: 23 checks
  - health/page/CSP/logo/download-page
  - public shop info (no token leak)
  - QR PNG
  - upload PDF + correct shop-rate price
  - fake PDF rejected (magic bytes), extension/type mismatch rejected
  - admin API locked without/with wrong shop token
  - admin order list, token not leaked
  - file download locked, owner token works
  - customer status, approve/invalid transition, printed, done
  - shop rate change drives pricing
  - UPI id validation + publication
  - path traversal blocked
  - upload rate limit (10/min)
  - persistence across restart
- `npm run test:ui`: Electron self-test
  - main UI DOM: hero order, queue rows, stats, shop name, brand logo
  - wizard opens at step 1, 5 theme swatches, QR data URL generated from the LAN URL
  - settings IPC round-trip persists and reloads
  - screenshots saved to a temp `psa-selftest-*` folder
- Windows installer builds (`dist/PrintSmart-Arena-Setup-1.0.0.exe`) and the packaged app starts (`--selftest` exit 0).

## Mandatory before selling (real shop PC + printer)
- [ ] Install the .exe on a real Windows 10/11 shop PC (SmartScreen path)
- [ ] Wizard: shop name/rates/printer/test print
- [ ] QR poster print + scan from Android and iPhone
- [ ] PDF and photo upload; B/W and colour; 20 copies
- [ ] Paper jam / paper empty / printer off → order shows PrintFailed + Retry, file not lost
- [ ] PC restart mid-queue → orders recovered
- [ ] Phone on shop Wi-Fi (internet off) → upload still works (LAN)
- [ ] Two-shop isolation (after cloud phase)
- [ ] Slow 4G upload with a large PDF
- [ ] Update from an older installed version via the printsmart.arenaai.in feed
- [ ] Low-RAM old PC test

## Pilot
- 1 friendly shop free for 7 days, watch the first 20 orders, fix the top 3 confusions before charging.
