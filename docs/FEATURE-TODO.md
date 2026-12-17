# Feature TODO — from the 3 docs (16 Dec 2026)

Sources: `PrintSmart-Features-Upgrade-Prompt.md`, `PrintSmart-Features-List-2026-12-16.md`, `PrintSmart-GoToMarket-Kit.md`.
Rule: a feature is only "done" when tests pass and it has been tried on a real shop PC + printer. Until then it is "built (untested hardware)".

## Build order (Shiv's priority)

- [x] **1. ID Card duplex layout (85.6 × 54 mm)** — ID & Photo Studio: front/back, rotate/zoom/brightness/contrast, A4 / 4×6, sets, bleed, cut lines, mirrored back, shop ID rate, silent print, auto-delete. *(built 2026-12-16, real-printer test pending)*
- [~] **2. Mixed B/W + Colour splitter** — LAN page: colour-pages field per PDF, live mixed total, server splits into B/W + Colour items (same token), per-item printer routing, independent item retry. *(built 2026-12-16; cloud /s/ page + Edge `create-order` still to do; real-printer test pending)*
- [~] **3. Passport / stamp photo grid** — Passport 35×45 / Stamp 25×30, 4/6/8/12/24/36 layouts on A4 or 4×6 with cut guides, face guide overlay, rotate/zoom/brightness/contrast, shop-set per-sheet rate, silent print, auto-delete. *(built 2026-12-16; background cleaner 3b still pending; real-printer test pending)*
- [ ] **3b. Background cleaner (optional)** — manual background colour fallback is free; a model/API only after Shiv approves cost + privacy.
- [~] **4. Finishing add-ons** — Binding, lamination, stapling, photo paper with shop-set prices; customer checkboxes on the LAN upload page; add-on price included in the order total, Khata charges and counter display; finishing shown on the active job. *(built 2026-12-16; cloud /s/ page + CSV columns still to do; real-printer test pending)*
- [~] **5. Bulk pricing tiers** — shop-defined threshold + bulk B/W & Colour rates (marginal: pages above the threshold get the bulk rate); applied in the customer preview and the server charge, so preview = charged total; works with copies and the mixed splitter. *(built 2026-12-16; cloud /s/ page + create-order still to do; real test pending)*
- [~] **6. Silent spooling + print progress** — preflight printer-health guard added: a jammed / out-of-paper / offline / error printer now refuses the job with a plain message and the order is NOT marked Printed (no fake success). Per-page "page x of y" progress needs the SumatraPDF CLI route, which is an owner decision (third-party GPLv3 binary) and a real-printer test. *(partial 2026-12-16)*
- [~] **7. Pre-upload token** — cloud pre-upload already gives token + status page; added an **Online** tag on cloud orders in the counter queue and a **file-expiry time** (24h after upload) on the active job. *(partial 2026-12-16; expiry countdown on the customer page and auto-delete confirmation still to do)*
- [ ] **8. Cash / UPI / Khata reconciliation** — daily drawer tally screen + CSV with separate totals (cash in, UPI in, Khata added, Khata collected, refunds/reprints).
- [ ] **9. WhatsApp bill + reorder** (official route only, opt-in, never expose personal number).
- [ ] **10. Marketing kit** — poster/status creatives from shop name/QR, no fake offers.
- [ ] **11. Token TV + voice** — extend /display (token + voice in EN/HI/TE).
- [ ] **12. More languages** — Gujarati / Marathi / Tamil / Kannada, only quality-checked translations.

## Also from the Features List / GTM kit

- [ ] Owner and staff user roles
- [ ] Analytics: daily prints, income, peak hours
- [ ] Plan limits table (orders, printers, file size, users, analytics)
- [ ] Multiple printers management UI
- [ ] **Owner web dashboard (PWA) - approve from phone**: `print.arenaai.in/owner` - owner login, live orders, big Approve button, Khata, reports; works on Android + iPhone in the browser, installable to home screen. *No APK/iOS app for now (Shiv: no spend).* Requires Cloud mode (phone + shop PC online). *(planned 2026-12-16)*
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
| Cash/UPI/Khata reconciliation (day-end drawer tally) | **Not built** (todo 8) |
| WhatsApp bill + reorder | **Not built** (todo 9) |
| Marketing kit | **Not built** (todo 10) |
| More languages | **Not built** (todo 12) |
| Owner + staff users | **Not built** |
| "More counters, same queue + owner phone" / "Owner phone approve" | **NOT BUILT** - owner PWA dashboard is planned (web only, no spend). The site currently promises it; either build it or soften the claim. |
| "Analytics: daily prints, income, peak hours" | Reports exist; **peak-hours** analytics needs verification/building. |
| "One-approve lock" across counters | Local server locks a printing order; cross-device lock needs verification against the cloud flow. |

Rule: do not mark a site feature "Live" until it is tested on a real shop PC + printer.

## Not built - added from the website audit (16 Dec)

- [ ] **Cross-device one-approve lock** - a job approved on one counter/phone must lock everywhere else (no double print in cloud mode).
- [ ] **Multi-counter smart dispatch** - one shop QR; when a customer sends a print request, the system checks which counter PC is free (queue idle, printer ready for B/W or Colour) and routes the job there instantly. Design: each PC runs a small agent that reports printers + status + queue length with a fast heartbeat (1-2 s, LAN/WebSocket); the dispatcher reads cached state (no live scan at order time, so it is instant), prefers a PC with the required printer free and the shortest queue, and reassigns manually if none is free. Split jobs can go to different PCs (B/W part -> PC with B/W printer, colour part -> PC with colour printer). The one-approve lock must stop a second PC from printing the same job. Shiv's note: many shops have several PCs with different printers attached.
- [ ] **Counter / printer names + customer assignment display** - the owner names each counter PC and printer (e.g. "Counter 1 - B/W", "Colour counter", "Upstairs printer") in the app; when a customer orders, the customer page shows which counter/printer their order went to (e.g. "Aapka order Counter 2 - Colour par gaya hai") and the counter queue shows the assigned PC. Names are owner-editable, default "Counter 1/2/3" + printer name.
- [ ] **Peak-hours analytics** - daily prints, income and busy hours (site advertises it).
- [ ] **Update the website labels** - flip "Coming soon" to the real state for ID card, splitter, passport grid, finishing add-ons and bulk tiers (owner sign-off; pricing and domain untouched).
- [ ] **Owner web dashboard (PWA)** - see the item above; also required by the site's "Owner phone approve" claim.

