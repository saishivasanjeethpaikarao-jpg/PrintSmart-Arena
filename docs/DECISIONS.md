# Decision Log — PrintSmart Arena

Append-only. Newest at the bottom. Format: **Date — Decision — Why — Revisit when**.

## 2026-12-13 — Arena identity (Arena original, never SmartPrinter)
- Product name: **PrintSmart Arena**, brand colours #BD62FD / #7E03FC / #5314E7 on #07060C, Arena A logo.
- Do NOT copy code/branding/assets from SmartPrinter (smartprinter.in) — only learn from its public feature set.
- Revisit when: brand assets change.

## 2026-12-13 — Domain: print.arenaai.in
- Main product site and update feed live under `print.arenaai.in` (NOT arenaai.in).
- Revisit when: arenaai.in main site is live or domain is licensed differently.

## 2026-12-13 — Vault palette themes
- Default theme uses *Learn Creative Design* (#7E3AFC/#440499/#FBD7E6); shop themes: *Feel Every Moment* (Cobalt #1558CB/#DAFF24), *Cassette .31* (Emerald #608F63/#39FF88), *Stick Good Ideas* (Tape Orange #FD4E00/#FFD91A), *Tomorrow Orchid* (Pink #E7B0DE/#FF5A0A). Neutral ground: *Frozen Bloom* obsidian + ice.
- Implemented in `app/electron/renderer/style.css` and `site/style.css`.

## 2026-12-13 — Architecture: local LAN-first
- P0: runs fully offline on the shop PC + phone over the same Wi-Fi (no cloud dependency, no internet required for core flow).
- Supabase comes at P1 (multi-shop, auth, payments). Do not jump ahead.

## 2026-12-13 — 30-day trial gate
- Trial starts on first run; new customer uploads blocked (402) after expiry; queued prints still allowed.
- Plan purchase happens on print.arenaai.in. Confirm final price (₹149/mo or ₹999/yr is the suggested offer) — Shiv decides.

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

## 2026-12-15 — P5 Zero-Cost Licensing Engine + Offline-First Ed25519 Keys + Electron Fuses
- **Decision:** Replace unauthenticated subscription gating with a zero-cost, offline-first Ed25519 licensing engine (`app/electron/license.js`, `supabase/functions/lease/index.ts`, `app/scripts/issue-license.js`) paired with `@electron/fuses` binary hardening (`app/electron/afterPack.js`).
- **Why:** Non-technical print shops need offline resilience (48h `TRIAL_STARTER` grace for live demos, `14d` trial / `30d` paid signed leases so transient outages or free-tier pauses never lock a counter), while preventing trivial trial resets (`node-machine-id` + `HKCU\Software\PrintSmartArena` monotonic Registry watermarks + `trial_machines` dual anti-farming by machine hash & phone + `±5m` rollback / `±30m` drift checks without wiping existing valid leases).
- **Hard gates:** When `!licenseManager.isAllowed()`, `PrintServer` rejects `POST /api/orders` and `POST /api/orders/:id/approve` with `402` (`TRIAL_EXPIRED`) while keeping `/api/orders`, `/api/reports`, `/api/khata`, and `/api/license` `200` so shops can always export CSV accounting.
- **Revisit when:** Automated Razorpay/Cashfree webhook checkout replaces manual WhatsApp key issuance.

## 2026-12-15 — Final Subscription Pricing (₹149–₹1,199), WhatsApp Activation (+91 7842076378) & Lifetime Offline
- **Decision:** Standardize on owner-confirmed plans (`PLAN_CATALOG` in `app/shared/constants.js` & `PLANS` in `app/scripts/issue-license.js`): **1 Month ₹149**, **3 Months ₹399** (MRP ₹447, Save ₹48), **6 Months ₹699** (MRP ₹894, Save ₹195), **1 Year ₹1,199** (MRP ₹1,788, Save ₹589), plus **Lifetime Offline / Custom** (Ask on WhatsApp).
- **Why:** Zero gateway fees and zero KYC delay for initial Parul University / pilot shops via pre-filled WhatsApp activation (`+91 7842076378`) + compact `PSA1.<payloadB64Url>.<sigB64Url>` offline keys. `lifetime_offline` keeps offline LAN printing, Khata, and desktop features working forever while Cloud QR `/s/` stays an optional yearly add-on (`cloudUntil`).
- **Revisit when:** Monthly volume justifies automated payment-gateway settlement (Razorpay/Cashfree).

## 2026-12-15 — Free-Tier Supabase Keepalive Cron (Cloudflare Worker) & Weekly CSV Backups
- **Decision:** Keep Supabase on the free tier (`mehvmxjpwxhechmcqixu`) by pinging `supabase/functions/ping` every 2 days (`0 6 */2 * *`) from a free Cloudflare Cron Worker (`infra/keepalive-worker/`), deleting `print-files` objects immediately upon Electron `Printed` completion (`deleteOrderStorageFiles`), and running weekly CSV exports via `node app/scripts/issue-license.js --export-csv`.
- **Why:** Prevents 7-day free-tier project pausing and stays well within 1 GB / 5 GB storage caps at ₹0/month fixed infra cost until paid shop revenue scales.
- **Revisit when:** Active shop count exceeds free-tier DB/egress limits (upgrade to Supabase Pro).
