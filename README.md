# PrintSmart Arena

Windows desktop software for non-technical print/Xerox shops (India first).
Customer scans QR → uploads PDF/photo → order pops on shop PC → shop collects payment → Approve = Print.

## 30-day trial → paid monthly (printsmart.arenaai.in)

## Where things live
- `docs/CONTEXT.md` — **start here** (A-to-Z context for any AI/teammate)
- `docs/PROJECT.md` — mission, goals, users, what we solve
- `docs/TECHNICAL-PLAN.md` — phases P0–P6, architecture, data model, security
- `docs/DECISIONS.md` — decision log (Arena identity, printsmart.arenaai.in, Vault palette, FamPay UPI, 30-day trial, PIN lock, data retention)
- `docs/CURRENT-STATE.md` — what's built, verified, what's pending
- `docs/SETUP-GUIDE.md` — Hinglish setup guide for shop owners
- `docs/TESTING.md` — automated + manual test checklist
- `app/` — the desktop app (source of truth)
  - `app/README.md` — run/test/build, limits
- `site/` — printsmart.arenaai.in static site
- `smartprinter-arena/` — original reference prototype (do NOT copy its code into the app)
- `Arena-Print-Antigravity-Plan.md` — original plan (reference)

## Quick start
```bash
cd app
npm install
npm run dev       # desktop app (starts its own local server)
npm test          # 25 server/integration checks
npm run test:ui   # Electron self-test (DOM, navigation, QR, poster, settings)
npm run dist:win  # builds the Windows installer
```
