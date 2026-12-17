# PrintSmart Arena v1.6.0 — Install & Shop Readiness Checklist

> **For:** Shiv & Pilot Xerox / Print Shops (Parul University & early pilot counters)  
> **Installer:** `PrintSmart-Arena-Setup-1.6.0.exe` (Windows 10 / 11 · 64-bit x64 · NSIS one-click · `@electron/fuses` enabled; Legacy Win7/8 config `app/package.legacy.json` unbuilt/unverified on Win7 hardware)  
> **Portal:** `https://print.arenaai.in/download.html`

Use this step-by-step Hinglish + English checklist when testing or installing on a fresh Windows shop PC. Tick each box directly at the counter.

---

## Step 1 — Download (`print.arenaai.in/download.html`)
- [ ] Open `https://print.arenaai.in/download.html` in Chrome / Edge.
- [ ] Confirm **Channel** is set to **Stable** (use **Beta** only if testing pre-release builds).
- [ ] Verify the page shows **Version: `1.6.0`** and **Size** (not `coming soon`).
- [ ] Click **Download PrintSmart Arena** (`PrintSmart-Arena-Setup-1.6.0.exe`).
- [ ] *(Optional verification)* Confirm SHA-512 matches the portal badge:
  ```powershell
  Get-FileHash "$env:USERPROFILE\Downloads\PrintSmart-Arena-Setup-1.6.0.exe" -Algorithm SHA512
  ```

---

## Step 2 — Windows SmartScreen (`More info` → `Run anyway`)
> Kyunki `.exe` abhi code-signed nahi hai, pehli baar Windows blue box dikha sakta hai. Yeh bilkul normal hai.

- [ ] Double-click `PrintSmart-Arena-Setup-1.6.0.exe`.
- [ ] Blue screen **"Windows protected your PC"** aaye to **Don't run** mat dabao.
- [ ] Chhote **`More info`** link par click karo.
- [ ] Neeche naya button **`Run anyway`** dikhega — uspe click karo.
- [ ] One-click installer chalega, Desktop aur Start Menu par **`PrintSmart Arena`** shortcut banega, aur app apne aap open hogi.

---

## Step 3 — Antivirus / Windows Defender (`Allow` / `Restore`)
> Agar Windows Defender ya koi third-party antivirus `.exe` ko block ya quarantine kare:

- [ ] Open **Windows Security** → **Virus & threat protection** → **Protection history**.
- [ ] `PrintSmart-Arena-Setup-1.6.0.exe` (ya `PrintSmart Arena.exe`) waali entry kholo.
- [ ] **Actions** → **`Allow on device`** ya **`Restore`** dabao.
- [ ] Agar third-party AV (QuickHeal / Avast / McAfee) block kare to **Exclusions** mein `%LOCALAPPDATA%\Programs\printsmart-arena` aur `PrintSmart-Arena-Setup-1.6.0.exe` add karo.

---

## Step 4 — Windows Firewall (`Allow access` for LAN QR Upload)
> Customer phone shop Wi-Fi par PC se connect ho sake iske liye Firewall allow zaroori hai.

- [ ] Pehli baar app khulne par **"Windows Defender Firewall has blocked some features of this app"** pop-up aayega.
- [ ] **`Private networks, such as my home or work network`** tick rakho (shop Wi-Fi / LAN).
- [ ] **`Allow access`** dabao. *(Cancel mat dabana — warna LAN QR se phone connect nahi hoga!)*
- [ ] Confirm PC aur test phone **same shop Wi-Fi** par hain (ya **Cloud QR `/s/`** mode on hai).

---

## Step 5 — 2-Minute Setup Wizard
- [ ] **Screen 1 (Shop Details):** Shop name, B/W per-page rate (e.g. ₹2), Colour per-page rate (e.g. ₹10), optional UPI ID (`sharma@okaxis`), aur language (**EN / हिंदी / తెలుగు**) set karo.
- [ ] **Screen 2 (Dual Printers):** B/W printer (`printerBw`) aur Colour printer (`printerColour`) select karo.
- [ ] **Screen 3 (QR Poster):** Gen-Z QR Studio mein template (e.g. `Neon`, `Campus`, `Standee`) choose karo aur counter ke liye A4/A5 poster print karo.

---

## Step 6 — Test Print + End-to-End Counter Verification
- [ ] **Test Print:** **Settings → Printer & Alerts → Test Print** dabao — confirm test page B/W (aur Colour) printer se nikalta hai.
- [ ] **Phone QR Scan (Android + iPhone):** Counter QR poster scan karo; check page mobile browser par bina login/app install khulta hai.
- [ ] **PDF Upload + Auto Page Count:** Phone se ek multi-page PDF bhejo — check `pdf.js` pages auto-count karta hai aur live price exact hai.
- [ ] **Order Pop + Voice/Sound:** Shop PC par sound + Voice Token Announcer + active order card dikhna chahiye.
- [ ] **Approve = Print:** Payment mode (**Cash / UPI / Khata**) mark karo aur bada green **`Approve = Print`** dabao → printer silent print kare aur status `Printed` / `Done` ho.
- [ ] **Live Token Board (`/display`):** Second monitor/tablet par `/display` kholo — confirm token number dikhta hai, **EN / हिंदी / తెలుగు** switcher kaam karta hai, aur customer naam/number/filename leak nahi hota.
- [ ] **Exam Rush Mode & Shortcuts:** Rush Mode toggle on karo aur keyboard shortcuts (`Enter`, `K`, `R`, `W`) test karo.
- [ ] **Print Failure Recovery:** Printer off ya paper empty karke ek order approve karo → order **`PrintFailed`** banega, file safe rahegi, printer ready karke **Retry** dabao → print complete hona chahiye.

---

## Step 7 — Uninstall & Reinstall Data Survival (`deleteAppDataOnUninstall: false`)
> Ensure shop ka poora hisab (`orders.json`, `settings.json`, `khata.json`) uninstall/reinstall ke baad bhi safe rahe:

- [ ] Kam se kam **1 order** aur **1 Khata customer entry** create karo.
- [ ] Check data folder exists: `%APPDATA%\PrintSmart Arena\data\` (`settings.json`, `orders.json`, `khata.json`).
- [ ] Windows **Settings → Apps → Installed apps → PrintSmart Arena → Uninstall** chalao.
- [ ] Confirm `%APPDATA%\PrintSmart Arena\data\` **delete nahi hua**.
- [ ] `PrintSmart-Arena-Setup-1.6.0.exe` dobara install karo → app kholne par purana shop name, rates, orders aur Khata balance waise hi wapas milna chahiye.

---

## Step 8 — P5 Licensing & WhatsApp Activation Check
- [ ] Open **Plan** tab (`#navPlan`): verify **48h `TRIAL_STARTER`** (offline) or **`TRIAL_ACTIVE`** (online) status and 12-char **Machine Code**.
- [ ] Click **Pay & Activate on WhatsApp** on any plan (`₹149/1M`, `₹399/3M`, `₹699/6M`, `₹1,199/1Y`, `Lifetime Offline`) → confirm WhatsApp opens `+91 7842076378` with Shop Name & Machine Code prefilled.
- [ ] Paste a test `PSA1.*` offline key into **Offline Activation Key** → click **Activate Key** → confirm status moves to **`LICENSED`**.

---

## Step 9 — Auto-Update Recommendation UX (`latest` / `beta` channel)
- [ ] App ke **Settings → Printer & Alerts → Update channel** mein **Stable (`latest`)** aur **Beta (`beta`)** toggle check karo.
- [ ] **Settings → Appearance & Lock → Check update** dabao (jab `https://print.arenaai.in/updates/printsmart-arena/latest.yml` live ho).
- [ ] Older version (e.g. `1.5.0`) par update check karne par topbar `#updatePill` aur dismissible **New update recommended (`v1.6.0`)** card background download `%` ke saath dikhna chahiye, aur **Restart & Update Now** / **Later** printing ko interrupt nahi karna chahiye.

---

## Honest Hardware & Pre-Sale Gate (Before Charging Pilot Shops)
Yeh items **real shop PC + real dual printers + real phones** par verify karne zaroori hain (record results in the table below):

1. **Physical printer:** B/W + Colour silent print (`Approve = Print`), dual-printer routing (`printerBw` vs `printerColour`), and a 20-copy job.
2. **Paper jam / out-of-paper / printer-off:** order must become `PrintFailed`, file safe, then **Retry** prints after fixing.
3. **PC restart mid-queue / power-cut:** reopen app → `Approved` order recovered as `PrintFailed` with crash banner, then Retry.
4. **Phone QR scan:** Android **and** iPhone on shop Wi-Fi (`qrMode: lan`) **and** on 4G (`qrMode: cloud`, `/s/:branchId`) — page opens without login/app.
5. **Firewall:** first-run Windows Firewall allow → phone can reach the PC; with firewall blocked, app must show a plain-language error (never crash).
6. **Fresh-PC install:** SmartScreen `More info → Run anyway`, Defender `Allow/Restore`, wizard, test print, auto-start after reboot.
7. **Uninstall → reinstall:** `%APPDATA%\PrintSmart Arena\data\` survives (`deleteAppDataOnUninstall: false`).
8. **Auto-update:** older version (e.g. 1.5.0) detects `latest.yml` from the live feed, downloads in background, restart applies it (needs the site + feed deployed).
9. **Cloud QR:** two-shop isolation after Supabase deploy; 50 MB+ file shows the clean "Shop Wi-Fi" prompt instead of a raw error.

### Result log (fill at the counter)
| # | Test | Device / Printer | Date | Result | Notes |
|---|---|---|---|---|---|
| 1 | B/W print | | | | |
| 1 | Colour print | | | | |
| 2 | Jam → Retry | | | | |
| 3 | Restart mid-queue | | | | |
| 4 | Android QR (Wi-Fi) | | | | |
| 4 | iPhone QR (Wi-Fi) | | | | |
| 4 | Android QR (4G cloud) | | | | |
| 5 | Firewall allow/block | | | | |
| 6 | Fresh-PC install | | | | |
| 7 | Uninstall → reinstall | | | | |
| 8 | Auto-update live | | | | |
| 9 | Two-shop isolation | | | | |

**Still pending outside hardware:** deploy `site/` to `print.arenaai.in` (HTTPS + GitHub Release or R2 hosting for the large `.exe` — see `docs/HOSTING-PLAN.md`), and Legacy Win7 (`dist:win7`) real Win7 PC test if Win7 shops are onboarded. Google OAuth is already enabled in Supabase (published under arenaai.inofficial@gmail.com, 2026-12-16).
