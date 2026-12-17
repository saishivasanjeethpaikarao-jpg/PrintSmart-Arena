# Startup & First-Run Experience Plan (requested 16 Dec 2026)

Goal: a branded, interactive boot sequence that feels hand-made (no AI glow, no emoji, no fake progress), works fully offline, and never blocks the shopkeeper.

References Shiv shared: node-graph connect animations (central hub ↔ orbiting device nodes with animated connector lines).

---

## 1. The sequence

### Launch A - every start
1. **Instant paint** - window opens directly on a branded canvas (#07060C / Vault bg). No white flash.
2. **Splash (max 1.2 s, skippable by any key)** - Arena "A" mark centered, wordmark below, one thin violet progress line. No spinner.
3. Fade (180 ms) into the app or into first-run.

### Launch B - first run only (`setupDone` false)
4. **Welcome + mode choice** (one screen):
   - Headline: "Dukaan ka counter, ek screen par".
   - Two large cards:
     - **Local (Wi-Fi)** - default, highlighted: "Bina internet chalao. Customer ka phone dukaan Wi-Fi se judega."
     - **Cloud account** - "Online QR - customer kahin se bhi upload kare." with Google + Email buttons.
   - Small link: "Baad me kar sakte ho" → skips to local.
   - If login succeeds: green check on the card, continue. If it fails: plain error + "Local se chalao" fallback.
5. **Device connect scene** (the interactive graph - see below).
6. **Ready screen**: summary lines ("2 printer jud gaye · Wi-Fi ready · Cloud online") + big **Counter kholo** button.
7. Existing wizard (shop name/rates/QR poster) if not configured.

### Launch C - later starts
- Splash → counter directly.
- If a printer is missing/offline: a thin banner + the device graph available from Settings → Devices. Never force the flow again.

---

## 2. The device-connect graph (centerpiece)

Layout (A4 landscape / window): one central node (PrintSmart hub) and up to 5 satellites:

| Node | Source of truth | Found when |
|---|---|---|
| Printer (B/W) | `api.listPrinters()` | a printer exists |
| Printer (Colour) | `api.listPrinters()` | second printer configured |
| Shop Wi-Fi | `api.getLanUrl()` | local server up |
| Internet / Cloud | `S.cloud.online` | signed in + online |
| UPI (optional) | settings `upiId` | UPI id set |

Interaction & states:
- **Searching**: node = dashed ring, slow 1.5 s pulse (opacity only).
- **Found**: connector line draws from hub to node (SVG `stroke-dashoffset`, 260 ms ease-out), node border turns violet, icon solid.
- **Needs action**: amber ring + one plain sentence ("Printer on karo" / "Wi-Fi same network par hona chahiye" / "Cloud login karo").
- **Error**: red ring, plain reason, **Retry** button.
- **Click any node** → side sheet with details + one primary action:
  - Printer: status (Ready / Paper Jam / Offline), "Test print" button.
  - Wi-Fi: shows `http://<ip>:4181` + "Copy link" + tip "Customer ka phone isi Wi-Fi par ho".
  - Cloud: signed-in email or "Login" button.
- **Continue** always enabled: at least local mode works without any device.

Animation rules:
- Only transforms + opacity + stroke-dashoffset. 120-260 ms. ease-out.
- `prefers-reduced-motion`: everything becomes instant fade.
- No glow, no particles, no gradient blobs. Vignette at most.
- Connector color: base `--border`, active `--accent` (Arena violet).

---

## 3. Technical plan

- New overlay `#bootFlow` in `renderer/index.html` (above all views), state machine in `renderer/app.js`: `splash → mode → devices → ready`.
- Reuse wizard persistence (`setupDone`), settings save IPC, `listPrinters`, `getLanUrl`, cloud status events.
- Graph = one inline SVG (viewBox 0 0 760 420) + absolutely-positioned HTML nodes for crisp text/icons; lines via `<path>` with `pathLength=1`.
- Device discovery polled every 2 s while the scene is open, with a hard stop on Ready.
- Every step skippable; Escape = skip to counter (after setup complete only).
- Tests: UI selftest gets a `--boot-demo` flag to render each boot stage for the 1366×768 audit screenshots; no change to normal boot.

## 4. Milestones

> Status 2026-12-17: M1–M5 built and audited at 1366×768 (`--boot-demo`: boot-splash, boot-lang, boot-mode, boot-devices, boot-ready, overflows:[], sheet interaction check). M6 installer pending a release version decision.

1. M1 - boot overlay + splash + reduced-motion. ✅
2. M2 - mode/login screen wired to cloud auth. ✅ (plus the language step from §5)
3. M3 - device graph (static layout, real data). ✅
4. M4 - animations + interactions (node sheets, retry, test print). ✅
5. M5 - ready screen, persistence, re-run from Settings → Devices. ✅
6. M6 - audit screenshots (dark/light, 1366×768), tests, installer. ✅ (boot stages audited via `--boot-demo`; v1.7.0 installer built + staged 2026-12-17)

Honest limits: printer states need real hardware to validate; the graph is only as good as Windows printer status reporting.

---

## 5. Language step (added 16 Dec)

- Right after the splash, before the mode choice: **three large cards** with native labels - **English / हिंदी / తెలుగు** - applied instantly to the whole app + customer page.
- Remembered in settings; changeable later in Settings → Appearance.
- More languages (Gujarati, Marathi, Tamil, Kannada) shown as a quiet "coming soon" line and shipped **only** with quality-checked translations - never machine-translated.

## 6. Windows versions (updated 16 Dec)

**Recommendation (market data via Gemini review):** target **Windows 10 (1809+) / 11 - 64-bit** as the main build; treat Win7/8 and 32-bit as optional fallback links only.

- **Main build:** Windows 10 / 11, 64-bit (Electron 33 baseline). Websites first: `print.arenaai.in/download.html` auto-highlights the visitor's OS with a manual switch.
- **32-bit / low-RAM PC (optional):** our main Electron 33 build is x64 only - a 32-bit Windows 10 build would use the legacy Electron 22 config (`package.legacy.json`, `ia32`). Show it as a secondary "Legacy / Low-RAM PC" link only if we verify it on a real x86 machine.
- **Windows 7 / 8.1:** deprioritized (<0.25% of the market per that review). Keep the hidden legacy config; do not promote it unless a real shop needs it.
- **Startup fallback:** on an unsupported Windows the app shows a plain screen with a link to the download page - it never decides the download for the customer.
- **Runtime bundling:** not needed - Electron ships its own Chromium (no WebView2 / .NET runtime to install).
- **Firewall automation (new task):** the NSIS installer should add the inbound firewall rule for the app itself (single UAC prompt) so phones can reach the shop PC on local Wi-Fi without manual tweaking.
- **Printer compatibility beats OS version:** USB MFPs (Canon iR, Kyocera TASKalfa, Konica bizhub, Ricoh, Epson EcoTank, HP LaserJet) and shared network printers (`\\COUNTER-1\Printer`) - real-hardware test required.
