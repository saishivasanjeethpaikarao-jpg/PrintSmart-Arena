# Arena Print — Xerox Shop Software (Arena original)

Software for print/Xerox shops: customer scans shop QR → uploads PDF/image from phone → order appears in Windows desktop software → shop approves after payment → auto-print to selected/default printer. No WhatsApp file hunting.

## Parts
1. **Customer upload page + server** (`server.js`, `public/`) — QR page, pricing estimate (B/W ₹2/page, Colour ₹10/page demo rates), order queue API, shop QR PNG, file download/print.
2. **Windows desktop software** (`desktop/arena_print_desktop.py`) — shop window: orders table, Approve/Reject/Done, printer name, auto-print approved orders (polls every 5s), downloads files to `~/ArenaPrintOrders`.

## Run locally (demo)
```bash
cd ~/workspace/smartprinter-arena
npm install
node server.js          # http://localhost:4180  (upload + dashboard + QR)
python3 desktop/arena_print_desktop.py --test
python3 desktop/arena_print_desktop.py   # desktop window (needs display/Tkinter)
```

## Windows shop PC install
1. Install Node.js LTS + Python 3 (python.org, tick Tcl/Tk) on shop PC, or package later as .exe with PyInstaller:
   `pip install pyinstaller && pyinstaller --onefile --windowed desktop/arena_print_desktop.py`
2. Run server on shop PC or a small cloud/VPS; set desktop env `ARENA_PRINT_SERVER=https://your-server` (default `http://localhost:4180`).
3. Print shop QR from dashboard (`/api/qr/demo`) and stick on counter. QR points to `/?shop=demo`.
4. Printer: leave printer name blank for Windows default printer (`os.startfile print`), or install SumatraPDF and type exact printer name for silent PDF printing to that printer.

## Flow
Customer upload (name, file PDF/PNG/JPG ≤25MB, copies, pages, B/W-colour) → price estimate → Pending → shop Approve (after counter payment) → desktop auto-downloads + prints × copies → Done.

## Limits / honest status
- Prototype: orders in memory (restart clears queue; uploaded files stay in `uploads/`), single demo shop, no login, no online payment yet.
- **Needs real Windows + printer test** — VM has no Windows/printer; print path uses standard Windows APIs but is unproven on Shiv's/shop hardware.
- Auto-print reliability depends on PDF app association or SumatraPDF; images print via default Windows handler.
- Before selling: auth per shop, persistent DB, HTTPS domain, payment (UPI), page-count auto-detect, Windows .exe installer + auto-start, printer status/errors.
- Not deployed. No deploy without Shiv's yes.

## Electron desktop app (v1.1 — user-friendly direct app)
- `electron/main.js` + `electron/renderer/` — big-button shop UI, 3-step setup wizard (shop name/rates → printer select + test print → QR poster print), orders with sound + Windows notification + taskbar flash, **Approve = silent print** to selected printer (fallback opens file, never loses order), Hindi/English toggle, stats (new/printed/collected ₹).
- Download landing: `public/download.html` (served at `/download.html`) — Windows 10/11 64-bit, 3-step setup, Hinglish.
- Packaging: electron-builder NSIS config in `package.json` (`npm run dist:win` → `dist/Arena-Print-Setup-1.1.0.exe`, desktop+Start-menu shortcuts). Auto-update: generic feed stub (`updates/latest.yml`, `ARENA_PRINT_UPDATE_URL`, publish url arenaai.in/updates/arena-print).
- Run dev: `npm install && npm start` (server) + `npm run desktop` (Electron). Server URL via `ARENA_PRINT_SERVER`.
- **.exe not built in VM**: no Wine/NSIS/Electron binaries here; build on Windows PC (or CI windows runner): `npm install && npm run dist:win`. Unsigned .exe will show SmartScreen warning until code-signed.
- Screenshots: `electron-ui.png` (wizard), `electron-orders.png` (queue), `download-page.png`.
