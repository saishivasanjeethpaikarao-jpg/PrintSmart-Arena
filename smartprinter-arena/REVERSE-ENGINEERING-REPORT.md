# SmartPrinter — Public Reverse-Engineering Report (legal, public sources only)

Date: 13 Dec 2026. Method: public pages/metadata only (software.smartprinter.in, smartprinter.in, reel caption/screenshot). No login/paywall bypass, no exe download/run, no code/branding/asset copying. Observations vs inference labelled.

## Observed — download portal (software.smartprinter.in)
- React SPA on Vercel + Cloudflare, title "SmartPrinter Desktop - Official Downloads & Updates", nav: Downloads / Setup Guide / Releases / Server Online badge.
- 4 builds, all version 1.0.5 (latest.yml, released 1 Dec 2026):
  - Modern x64 Win10/11, Electron 31.7.7, channel /desktop/x64/, installer ~152.6 MB
  - Modern x86 Win10 32-bit, Electron 31.7.7, /desktop/x86/, ~141.9 MB
  - Legacy x64 Win7 SP1/8/8.1, Electron 22.3.27 (Chromium 108 + .NET 6 note), /desktop/legacy/x64/, ~138.2 MB
  - Legacy x86 Win7/8/8.1 32-bit, Electron 22.3.27, /desktop/legacy/x86/, ~128.4 MB
- Update system: electron-updater style latest.yml per channel (version, sha512, size, releaseDate); app downloads in background, applies on restart; Settings → Update → Check for Updates; tray app.
- Setup guide (in portal): pick version → download (~100 MB claim) → SmartScreen "Windows protected your PC" handling → antivirus allow/restore → Win7 SP1 check → setup video (YouTube embed) → register shop, get shop QR, stick on counter.
- Reel flow: customer scans QR, uploads from phone; order pops on PC; collect money, press Approve, prints automatically. No WhatsApp/pen drive; personal number private. Comment "SHOP" funnel.

## Observed — main product (smartprinter.in)
- React + Supabase backend, Cashfree payments SDK, GA4. Routes: /s/:branchid (shop QR landing), /scan, /upload, /preview, /status, /display/:branchId, /printers, /printer/:id, /dashboard, /branch, /wallet, /subscription (+checkout/success), /pricing, shop-owner/branch-owner/admin logins, legal pages.
- Feature chunks named publicly: Upload, Preview (pdf.js page preview), printOrder, printerStatus, activeJobRecovery, customerSessionGuard, dynamicPricingEngine, uploadLimits, subscription, Wallet.
- Dynamic ink pricing: base/min/max price per paper side (B&W + colour), margin %, cartridge price/yield + PDF pixel-density ink estimate, fixed-price fallback, branch policy can block checkout without ink analysis.
- Upload UI strings: pages-per-sheet, auto-fit A4, total pages, printer states (paper jam/empty), test_page_pending.
- Pricing: subscription + wallet exist; exact plan prices not extracted from public text (behind app data) — do not quote.

## Inference — architecture
Customer phone (QR → branch upload page, Supabase storage, Cashfree pay or counter pay) → cloud orders DB (Supabase realtime) → Electron desktop agent (tray, notifications, printer queues, silent print, job recovery) → shop printer. Branch/multi-printer model, subscription gating, wallet for print credits. Legacy Electron 22 build = old shop PCs are a real segment.

## Arena Print today (~/workspace/smartprinter-arena) vs SmartPrinter
Have: Electron UI, wizard, QR poster, approve=print, Hindi/English, download page, NSIS config, update stub, upload+pricing estimate.
Gaps: no cloud/multi-shop/auth/DB, no payment, no PDF preview/page-count/ink pricing, no printer status/recovery, no legacy Win7/32-bit builds, .exe unbuilt/unsigned, no subscription/wallet, no display/status pages, no setup video/support funnel.

## Beat-them angles (non-technical shops)
1. Hinglish-first setup in <2 min, auto printer detect + test page, big Approve.
2. Counter-pay first (no forced online payment), UPI optional.
3. Works on old PCs (legacy build) + offline queue when internet drops.
4. Transparent per-page rates shop sets; no surprise ink pricing unless shop opts in.
5. WhatsApp support + setup video in Hindi/Telugu; QR poster free.
