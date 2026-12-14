# Decision Log — PrintSmart Arena

Append-only. Newest at the bottom. Format: **Date — Decision — Why — Revisit when**.

## 2026-12-13 — Arena identity (Arena original, never SmartPrinter)
- Product name: **PrintSmart Arena**, brand colours #BD62FD / #7E03FC / #5314E7 on #07060C, Arena A logo.
- Do NOT copy code/branding/assets from SmartPrinter (smartprinter.in) — only learn from its public feature set.
- Revisit when: brand assets change.

## 2026-12-13 — Domain: printsmart.arenaai.in
- Main product site and update feed live under `printsmart.arenaai.in` (NOT arenaai.in).
- Revisit when: arenaai.in main site is live or domain is licensed differently.

## 2026-12-13 — Vault palette themes
- Default theme uses *Learn Creative Design* (#7E3AFC/#440499/#FBD7E6); shop themes: *Feel Every Moment* (Cobalt #1558CB/#DAFF24), *Cassette .31* (Emerald #608F63/#39FF88), *Stick Good Ideas* (Tape Orange #FD4E00/#FFD91A), *Tomorrow Orchid* (Pink #E7B0DE/#FF5A0A). Neutral ground: *Frozen Bloom* obsidian + ice.
- Implemented in `app/electron/renderer/style.css` and `site/style.css`.

## 2026-12-13 — Architecture: local LAN-first
- P0: runs fully offline on the shop PC + phone over the same Wi-Fi (no cloud dependency, no internet required for core flow).
- Supabase comes at P1 (multi-shop, auth, payments). Do not jump ahead.

## 2026-12-13 — 30-day trial gate
- Trial starts on first run; new customer uploads blocked (402) after expiry; queued prints still allowed.
- Plan purchase happens on printsmart.arenaai.in. Confirm final price (₹149/mo or ₹999/yr is the suggested offer) — Shiv decides.

## 2026-12-13 — App lock: shop chooses PIN or password
- Settings + History gated by PIN (4–8 digits) or password. Stored as scrypt hash (salt per shop). Customer orders/queue/prints never blocked by lock.
- No email/account to open the app for shops — plan page appears when trial expires.

## 2026-12-13 — Payments: FamPay UPI ID for now, Cashfree/Razorpay later
- Shops publish their FamPay UPI ID in Settings. Customers can pay it via any UPI app (GPay/PhonePe/Paytm), with the exact amount pre-filled.
- **FamPay is not a merchant gateway**: it works for starting out; eventually need a bank account + Cashfree/Razorpay for subscription revenue.
- Cash-only mode remains fully functional (no UPI ID = no UPI button). Shop always confirms payment — UPI stream is optional and does NOT replace counter collection.

## 2026-12-13 — Delivery: 30-day trial → paid monthly (not 7 days)
- Updated welcome/site copy from 7 to 30 days. Trial clock stored on first run; expiry + payment gating handled at upload API and Plan page.

## 2026-12-13 — Data is kept on uninstall
- Data lives in `%APPDATA%\PrintSmart Arena\data`. Uninstalling the program does not silently delete the shop's data; a "delete shop data" option is planned for later.

## 2026-12-13 — First target shops: Parul University print/stationary shops
- Demo in shop, leave poster, WhatsApp follow-up day 2/7. Never fake features; show live print.
