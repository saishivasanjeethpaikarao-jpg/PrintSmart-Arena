# Feature TODO — from the 3 docs (16 Dec 2026)

Sources: `PrintSmart-Features-Upgrade-Prompt.md`, `PrintSmart-Features-List-2026-12-16.md`, `PrintSmart-GoToMarket-Kit.md`.
Rule: a feature is only "done" when tests pass and it has been tried on a real shop PC + printer. Until then it is "built (untested hardware)".

## Build order (Shiv's priority)

- [x] **1. ID Card duplex layout (85.6 × 54 mm)** — ID & Photo Studio: front/back, rotate/flip/zoom/brightness/contrast, draggable crop (Cropper.js 1.6.2 vendored offline, non-destructive source rect), per-slot Reset, A4 / 4×6, sets, bleed, cut lines, mirrored back, shop ID rate, silent print, auto-delete. *(built 2026-12-16, crop/flip/reset added 2026-12-18; real-printer test pending)*
- [x] **2. Mixed B/W + Colour splitter** — LAN built 2026-12-16; Edge `create-order` live (005 applied 19 Dec, redeployed + verified); **cloud `/s/` colour-pages field + mixed pricing built 2026-12-20** (code, awaiting deploy YES). Real-printer test pending.
- [~] **3. Passport / stamp photo grid** — Passport 35×45 / Stamp 25×30, 4/6/8/12/24/36 layouts on A4 or 4×6 with cut guides, face guide overlay, rotate/flip/zoom/brightness/contrast, draggable crop (Cropper.js 1.6.2 vendored offline), per-slot Reset, shop-set per-sheet rate, silent print, auto-delete. *(built 2026-12-16; crop/flip/reset added 2026-12-18; background cleaner 3b still pending; real-printer test pending)*
- [x] **3b. Background cleaner (manual)** — built 2026-12-20: Photo Studio clean-background toggle (white/grey/light-blue), corner-sampled feathered replacement on canvas, live preview, no API/cost. *(Real passport-photo quality check by Shiv still pending.)*
- [x] **4. Finishing add-ons** — LAN built 2026-12-16; Edge live; **cloud `/s/` finishing checkboxes built 2026-12-20** (code, awaiting deploy YES); finishing CSV totals in `app/shared/report-csv.js`. Real-printer test pending.
- [x] **5. Bulk pricing tiers** — LAN built 2026-12-16; Edge live; **cloud `/s/` tier preview built 2026-12-20** with harness-proven exact prices (code, awaiting deploy YES). Real test pending.
- [~] **6. Silent spooling + print progress** — preflight printer-health guard added: a jammed / out-of-paper / offline / error printer now refuses the job with a plain message and the order is NOT marked Printed (no fake success). Per-page "page x of y" progress needs the SumatraPDF CLI route, which is an owner decision (third-party GPLv3 binary) and a real-printer test. *(partial 2026-12-16)*
- [x] **7. Pre-upload token + expiry & auto-delete confirmation** — cloud pre-upload already gives token + status page; active job shows **Online** tag + **file-expiry time** (24h); **built 2026-12-23:** live expiry countdown (`#filePrivacyNote`) + post-print/reject auto-delete confirmation pill added to both LAN (`app/public/`) and Cloud (`site/s/`) status cards in EN/HI/TE (`GET /api/orders/:id` exposes `fileDeleted`, `expiresAt`, `deleteAfterPrintAt`). *(Real shop/cloud cycle test pending.)*
- [x] **8. Cash / UPI / Khata reconciliation** — daily drawer tally screen + CSV with separate totals (cash in, UPI in, Khata added, Khata collected, refunds/reprints). *(built 2026-12-18: `/api/reports` returns `payments` `{ cash, upi, khataAdded, khataCollected, refunds, net }`; History shows a "Drawer tally" card in EN/HI/TE; CSV summary appends the same columns. Refund/reprint totals recorded since 2026-12-20 (`recordRefund`/`recordReprint`, History Refund button, auto-record on reprint); `net` = cash + UPI + Khata collected − refunds. Real shop-PC check pending.)*
- [x] **9. WhatsApp bill + reorder** — built 2026-12-20: counter/History bill (full itemised text via official wa.me deep link to customer number from order/prompt), History Reorder button, LAN customer status-page reorder link to shop's own `shopWhatsapp` setting (shown only if set). No WhatsApp Business API.
- [x] **10. Marketing kit** — wired 2026-12-20: Poster Studio marketing row (Status Rate Card / Counter Standee / Exam Rush / UPI Desk), preview + Save PNG + Print IPC, license-gated print. *(HI/TE template copy still needs human quality check.)*
- [x] **11. Token TV + voice** — `/display` options built 2026-12-20: Settings → Token TV (banner, chime, font scale normal/large, show UPI QR, counter label) wired store → `/api/display` → display page.
- [ ] **12. More languages** — Gujarati / Marathi / Tamil / Kannada, only quality-checked translations. *(2026-12-19 audit: an uncommitted change had added `gu/mr/ta/kn` to `LANGUAGES` in `constants.js` with no translations — reverted to `en/hi/te` until real translations exist.)*
- [~] **13. Owner image preview + edit before print** — the active job shows a thumbnail of each uploaded image with an Edit button; a Cropper.js modal does crop / rotate / flip / zoom + brightness / contrast, and Apply saves the edited image over the stored upload (atomic write, `.bak` kept, `.bak` deleted with the order files). Approve = Print then prints the edited version. Locked for Approved / printing / Printed orders; PDFs and Office files keep the existing "Open file" route; local only, no cloud upload. *(built 2026-12-19; real-printer test pending)*

## Also from the Features List / GTM kit

- [x] Owner and staff user roles — built 2026-12-20: Settings → Staff PIN & permissions UI, owner-gated `pin:set-staff/clear-staff` IPC, `pin:unlock` returns role (staff = counter only, History/Khata/Settings nav hidden unless permission granted; main process still requires owner unlock for settings saves). Refund button gated by `refunds` permission in UI.
- [x] Analytics: daily prints, income, peak hours *(peak-hours added 2026-12-18 in History reports)*
- [x] Plan limits table (orders, printers, file size, users, analytics) *(built 2026-12-23 in `#view-plan` `#planLimitsTable` comparing 30-Day Trial, Paid 1m–1y, Lifetime Offline in EN/HI/TE)*
- [x] Multiple printers management UI *(B/W, Colour, Default/Fallback selectors + Ready/Busy/Offline status pills + per-slot Test Print + Device check + counter/printer label fields + per-job printer/counter override in Counter & Settings)*
- [x] **Owner web dashboard (PWA) - approve from phone**: `print.arenaai.in/owner` - owner login (email + Google), live orders, previews + image editor, big Approve & Print, Khata, daily summary; installable, EN/HI/TE. *No APK/iOS app (Shiv: no spend).* Requires Cloud mode. *(built 2026-12-17/18, push + lock + `needs_review` wired in repo 2026-12-20/24; real owner login, real phone push delivery & real print NOT yet verified; `site/owner/` updates awaiting `site/` deploy YES)*
- [ ] QR + WhatsApp portal
- [~] **Proper startup experience when installed**: Arena splash/boot screen with logo + progress while the server starts, single-instance lock (second launch focuses the open window instead of starting a duplicate), and fast first paint. *(M1–M5 built + audited 2026-12-17: splash with real progress, language step, Local/Cloud mode-login, live device-connect graph with node sheets/retry/test print, ready screen, Settings→Devices re-run, `--boot-demo` audit; shipped in the staged v1.7.0 installer)*
- [ ] Real UI screenshots / demo video on the website (needs Shiv's PC asset)
- [ ] Website pricing/language expansion only after quality-checked translation

## Already done before this list

QR upload, queue + Approve = Print, token, auto page count, B/W + Colour routing, jam Retry, restart-safe queue, 1 GB Wi-Fi / 100 MB cloud routes, Khata, daily report + CSV, /display, voice announcer, EN/HI/TE, auto-update UX, dual QR sheet (Wi-Fi + Cloud), Arena icon on exe.

## Acceptance gate (every item)

Real shop PC + real printer · mobile customer flow · offline LAN · auto-delete/privacy · pricing total · Hindi/Telugu copy · screenshot/video for the website. Only then flip the website from "coming soon" to "live".

## Website feature audit (print.arenaai.in, checked 16 Dec 2026)

| Website says | Repo reality |
|---|---|
| QR upload, queue + big Approve, token, auto page count, B/W+Colour routing, jam Retry, restart-safe queue | **Done** |
| Khata + daily income report + CSV export | **Done** |
| /display board, voice EN/HI/TE, QR Poster Studio, Exam Rush Mode, auto-update Stable/Beta | **Done** |
| Direct UPI, zero commission; auto-delete privacy | **Done** |
| Shop Wi-Fi 1 GB/file, Cloud 100 MB/file | **Done** (free-plan 50 MB cloud cap documented honestly) |
| ID Card Duplex layout | **Built 16 Dec** - site still says "Coming soon" |
| Mixed B/W + Colour splitter | **Built 16 Dec (LAN)** - site says "Coming soon" |
| Passport / stamp photo grid | **Built 16 Dec (without background cleaner)** - site says "Coming soon" |
| Finishing add-ons | **Built 16 Dec (LAN)** - site says "Coming soon" |
| Bulk pricing tiers | **Built 16 Dec (LAN)** - site says "Coming soon" |
| Silent spooling + print progress | **Partial** - printer preflight guard done; page progress needs the SumatraPDF decision |
| Pre-upload token | **Partial** - cloud pre-upload exists; added Online tag + expiry display |
| Token TV + voice | **Partial** - /display + voice live; extra TV options pending |
| Cash/UPI/Khata reconciliation (day-end drawer tally) | **Built 18 Dec** - `/api/reports` `payments` object (cash, UPI, Khata added/collected, refunds, net), History "Drawer tally" card EN/HI/TE, CSV reconciliation columns; refunds/reprints stay 0 until order data records them |
| WhatsApp bill + reorder | **Not built** (todo 9) |
| Marketing kit | **Not built** (todo 10) |
| More languages | **Not built** (todo 12) |
| Owner + staff users | **Not built** |
| "More counters, same queue + owner phone" / "Owner phone approve" | **NOT BUILT** - owner PWA dashboard is planned (web only, no spend). The site currently promises it; either build it or soften the claim. |
| "Analytics: daily prints, income, peak hours" | **Done** - reports include revenue/pages by range and a 24-hour `peakHours` breakdown with `busiestHour`; the History screen shows the top 5 busy hours. |
| "One-approve lock" across counters | Local server locks a printing order; cross-device lock needs verification against the cloud flow. |

Rule: do not mark a site feature "Live" until it is tested on a real shop PC + printer.

## Not built - added from the website audit (16 Dec)

- [x] **Cross-device one-approve lock & offline-PC owner push** — **completed in repo (2026-12-24, awaiting live deploy YES + dual-PC hardware test)**:
  - Atomic single-winner claiming on both Cloud (`CloudClient.claimOrderLock` via `claim_order_lock` RPC) and LAN (`POST /api/orders/:id/claim`, returning `409` conflict on concurrent race), with claim-before-approve (`approveFirst: true`) so conflicts abort cleanly without emitting `Pending`.
  - Mid-print claim-holder death (local crash or 3-missed-heartbeat peer death) recovers to `needs_review` instead of auto-reprinting, preserving files across sweeps and requiring explicit staff action (`Print now`, `Mark done`, `Reject`).
  - `supabase/functions/confirm-order/index.ts` now triggers `notifyOrderPush` directly inside an atomic `Uploading -> Pending` conditional update (idempotent on repeat calls; fires owner Web Push even when the shop PC is sleeping/offline). **Awaiting Shiv's explicit `YES` to apply `006_fix_claim_lock.sql` + `007_multi_counter_dispatch.sql` and deploy `confirm-order` / `create-order` / `send-push` + verify real phone push.**
- [x] **Multi-counter pairing, 2s heartbeat, failover & smart dispatch** — *(completed in repo 2026-12-24; automated mock/local DB tests in `app/test/multi-counter.js`; real dual-PC hardware test pending)*:
  - 6-digit pairing code + `deviceId` + token revocation (`401 COUNTER_REVOKED`) + unpair (`app/server/dispatch.js`, `store.js`, `index.js`, Settings → Printer & Alerts).
  - `2s` LAN heartbeat (`POST /api/counters/heartbeat`) with a `3`-missed-heartbeat primary-offline threshold (1–2 misses stay online); Counter #2 never self-promotes and shows the manual `"Primary offline: Take over"` button (`#primaryOfflineBanner` / `#takeOverPrimaryBtn`).
  - Auto-routing of B/W, Colour, and mixed split items on LAN (`CounterRegistry`) and Cloud (`create-order` + `get_customer_order` reading `counter_heartbeats` synced by `CloudClient.syncCounterHeartbeats()`), plus manual counter reassignment (`#jobCounterAssign`). **Cloud SQL `007_multi_counter_dispatch.sql` and updated Edge Functions (`create-order`, `confirm-order`) are ready in repo and awaiting Shiv's explicit `YES` to apply/deploy.**
- [x] **Counter / printer names + customer assignment display** — *(built 2026-12-23, cloud `/s/` pill completed 2026-12-24; real multi-PC hardware test pending)*: owner configures `counterName`, `bwPrinterLabel`, and `colourPrinterLabel` in Settings → Printer & Alerts (`#countersRosterPill`); queue & Active Job show the assigned counter badge; both LAN (`app/public/`) and Cloud (`site/s/` `#counterAssignNote` pill, awaiting live site deploy `YES`) display *"Aapka order {counter} par gaya hai"* / *"Sent to {counter}"* in EN/HI/TE.
- [x] **Setup Wizard Step 3 closing & server/store bugfixes** — *(fixed 2026-12-24)*: `closeWizard(true)` on `wNext` / `zEnableCloudBtn` in `app/electron/renderer/app.js` now closes `#wizard` cleanly when `wizardFrom === 'setup'`; duplicate `tierAfter`/`tierBwRate`/`tierColourRate` keys removed in `app/server/index.js`; `Store` `pairedCounters` entries shallow-cloned and `tokenHash` stripped in `getSafeSettings()`.
- [x] **Peak-hours analytics** - daily prints, income and busy hours (site advertises it). *(done 2026-12-18: `/api/reports` returns 24 zero-filled `peakHours` + `busiestHour`; History shows "Busiest hours" top 5 with EN/HI/TE copy; local fallback when the server report is unavailable)*
- [ ] **Pending owner-approved live cloud & site operations (awaiting Shiv's explicit `YES`)** — apply `supabase/migrations/006_fix_claim_lock.sql` and `007_multi_counter_dispatch.sql` to live Supabase; deploy updated `create-order` and `confirm-order` (plus `send-push` / VAPID phone push test); update website labels ("Coming soon" -> live status after hardware check), publish `v1.10.0` (GitHub Release + `RELEASE_TAG`), and deploy `site/` to Cloudflare Pages (leaving Shiv's `site/index.html` and `site/ink-amber.css` edits intact).
- [x] **Owner web dashboard (PWA)** - built + live (see above); remaining: real-device login/print verification, `needs_review` UI live deploy (with `site/` deploy `YES`), push notifications, and committing `site/owner/` to git.

