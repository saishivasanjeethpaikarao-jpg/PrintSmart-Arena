# PrintSmart Arena — Antigravity Handover Prompt (paste entire block below)

Below is the complete, self-contained prompt for handing this project to an AI coding tool (Antigravity, OpenCode, Cursor, etc.). Paste the block into the tool's session together with the repo folder. Replace `[PATH]` with the actual folder path if the machine differs.

---

```text
You are continuing PrintSmart Arena — a real, sellable Windows desktop app for non-technical print/Xerox shops (India first).

WORKING FOLDER: [PATH]  (this is the repo root; the app lives in `app/`, the website in `site/`, project docs in `docs/`).
REPO: https://github.com/saishivasanjeethpaikarao-jpg/PrintSmart-Arena (branch: master — push only with the owner's explicit YES)

FIRST READ, IN ORDER:
1. docs/CONTEXT.md         — the master handoff document (this is your "START HERE")
2. docs/PROJECT.md         — mission, goals, users, what we solve
3. docs/TECHNICAL-PLAN.md  — phases P0–P6, architecture, data model, security
4. docs/DECISIONS.md       — decision log (Arena identity, printsmart.arenaai.in, Vault palette, FamPay UPI for now + later gateway, 30-day trial, PIN lock, data retention, Parul University target)
5. docs/CURRENT-STATE.md   — what's built, verified, what's pending
6. Arena-Print-Antigravity-Plan.md — the original plan (reference)
7. docs/TESTING.md         — automated + manual checklist
8. app/README.md           — run/test/build, limits

THE PRODUCT IN ONE SENTENCE:
Customer scans the shop QR on the counter → uploads PDF/photo from phone (no install, no account) → sees exact price + token number → order pops on the shop PC (sound + notification + queue, one ACTIVE JOB at a time) → shop collects cash at the counter → presses Approve = Print → silent print to the selected printer. Demo/promotion: Hindi/English reels.

CORE NON-NEGOTIABLE RULES:
- Never copy code/branding/assets from SmartPrinter (smartprinter.in) — learn from their public feature set only.
- Payment collection always happens at the counter (counter-pay first, prepay optional). UPI is optional and only via the shop's FamPay/UPI ID; UPI stream does NOT replace counter collection.
- Never block printing for network/auth failure. Never lose an order — print failure becomes PrintFailed with Retry.
- Files auto-delete after print/reject (1h after done, 24h stale). Never keep customer files forever.
- Non-technical shop owners — big buttons, plain Hinglish words, no settings maze. All errors in plain words.
- Internet may be off — core flow must work on shop Wi-Fi.
- 30-day free trial; after expiry, new uploads are gated (402) but queued prints still run.

CURRENT STATE (P0 + hardening DONE; see docs/CURRENT-STATE.md):
- Electron 33 desktop app: shell (Counter / History / Settings / Help / Plan), welcome screen, 3-step wizard (details → printer + test print → QR poster), PIN lock (shop chooses PIN or password), Vault themes + dark/light, tray, auto-start (packaged), auto-update wiring.
- Hardened local Node server embedded in the Electron main process: per-install shop token (x-shop-token), per-order tokens, 25 MB cap + magic-byte checks, CSP, atomic persistence + rollback, file TTL sweep, daily token numbers, rate limits (10/min, 60/hour).
- Customer page (Hinglish, mobile-first): exact bill, token, status tracking, UPI deep link.
- Offline LAN mode works (no cloud).
- Windows installer: app/dist/PrintSmart-Arena-Setup-1.0.0.exe + latest.yml (unsigned).
- Site build (landing + download + setup + releases on printsmart.arenaai.in). Not deployed.
- Verified: 25/25 server checks + Electron self-test (navigation, QR, poster, settings round-trip).

KNOWN LIMITS (do NOT fake):
- No real printer/phone/payment/firewall/hot-crash tests done yet (needs real shop PC hardware).
- Signed .exe not built (needs real cert; SmartScreen warning is expected until then).
- Cloud auth/storage/RLS (Supabase) NOT started — that's P1.
- PDF auto page-count NOT done (P2) — customer enters page count manually.
- Multi-printer routing, Telugu UI, dark/light full coverage, exam-rush, khata book, display screen: all P3.
- Telugu voice, reports, legacy Win7 build, queue display screen: P6.
- No bank account yet — FamPay UPI for receiving payments now; Cashfree/Razorpay + bank account needed for subscription revenue later.

REPO LAYOUT (canonical, obey it):
  docs/                          CONTEXT.md / PROJECT.md / TECHNICAL-PLAN.md / DECISIONS.md / CURRENT-STATE.md / SETUP-GUIDE.md / TESTING.md / HANDOVER-PROMPT.md (this file)
  app/                           THE APP (source of truth)
  app/electron/                  main.js (app shell, IPC, tray), preload.js (bridge), print.js (verified download + silent print + fallback), poster.js (QR poster template used by preview AND print), renderer/ (index.html, app.js, style.css)
  app/server/                    local server: index.js (routes), store.js (atomic JSON persistence), multipart.js, pricing.js, security.js
  app/shared/constants.js        limits, statuses, trial days, themes
  app/public/                    customer upload page + download page (HTML/CSS/JS, CSP)
  app/test/smoke.js              integration suite (npm test)
  app/assets/                    icon.png, tray.png, branding board
  site/                          printsmart.arenaai.in static site (index, download, style, app.js, assets)
  smartprinter-arena/            original reference prototype — DO NOT COPY CODE INTO THE APP
  Arena-Print-Antigravity-Plan.md original plan (reference only)

HOW TO WORK (required):
1. Work phase by phase, exactly as in docs/CONTEXT.md §6. Do NOT jump ahead (e.g. don't start Supabase before P1 decisions are confirmed).
2. After each change: run `npm test` (must stay green), run `npm run test:ui` if touched renderer/main, rebuild installer if packaging changed, update docs (this file's content stays accurate).
3. Report honestly: what you changed, how you tested, what you could NOT test. Never claim a feature works if you didn't see it.
4. Never delete or rename things without reason. Never commit uploads/, data/, or real tokens. Never push to GitHub without the owner's explicit YES.
5. Before the PAID phase (P5) and the first shop install: real hardware test pass required (see docs/TESTING.md).
6. Design changes: keep the Workbench layout (queue left, active job right, status bar), Vault palette themes, big buttons, plain Hinglish, no emoji, no AI glow, 8-pt spacing grid, tabular numbers. The shop customises theme/dark/light/name/rates/UPI.

WHAT TO DO NEXT (priority order):
1. Real-hardware test pass on a shop PC (printer, QR scan from Android+iPhone, jam, restart, firewall) — docs/TESTING.md.
2. P1 cloud + auth (Supabase schema: shops/branches/printers/orders/subscriptions + RLS; shop-owner login; global branch QR link /s/:branchId; signed storage + 24h auto-delete; two-shop isolation test).
3. Deploy printsmart.arenaai.in + publish latest.yml + .exe to the update feed (owner signs off).
4. P2 upload pro (preview, auto page-count, duplex, pages-per-sheet).
5. P3 desktop pro (multi-printer, printer status, offline LAN, Telugu, WhatsApp alert, exam-rush, khata).
6. P4 packaging (signed .exe, Hinglish SmartScreen screenshots, setup guide video).
7. P5 payments + subscription (Razorpay/Cashfree, subscription + wallet, gating with grace period, plain-language expiry).
8. P6 polish (Telugu, reports, display screen, legacy build).

When you change behaviour, update: docs/CONTEXT.md (date + section), docs/CURRENT-STATE.md, docs/TESTS (count of checks), app/README.md, app/package.json (version), and Arena-Print-Antigravity-Plan.md status column.

STOP AND ASK the owner before: deploying to any production site/host, pushing to GitHub, spending money (signer cert, domain, hosting, payment account), or deleting anything. Do not invent a payment account, app store, or hosting — Shiv owns those.
```
