# print.arenaai.in — website

Static site for PrintSmart Arena: landing page + trilingual download/setup/releases portal + cloud branch web app (`/s/`).

## Files
```
index.html      landing page (P0-P4 features, pricing, FAQ)
download.html   trilingual (EN / हिंदी / తెలుగు) download portal, SmartScreen SVG guide, 2-min video slot, checklist, P0-P4 releases
style.css       shared dark Arena design system
app.js          parseFeedYaml(), channel switcher (stable/beta), 3-way i18n, video chapter controls, checklist persistence
vercel.json     Vercel rewrites (/s/* -> /s/index.html, /desktop/x64/* -> /updates/printsmart-arena/*)
_redirects      Cloudflare Pages / Netlify rewrites (/s/* and /desktop/x64/*)
assets/         logo + QR
s/              Cloud branch customer upload checkout
updates/printsmart-arena/   staged Windows NSIS installers + latest.yml / beta.yml
```

## Preview locally
```bash
npx serve site      # or any static server
```
(Opening `index.html` directly works too, but `latest.yml` / `beta.yml` fetch requires a local or hosted HTTP server.)

## Deploy to print.arenaai.in
1. DNS: `print.arenaai.in` → your host (Cloudflare Pages / Vercel / Netlify).
2. Deploy `site/` (HTTPS required for electron-updater auto-update).
3. Update feed URLs:
   - Primary: `https://print.arenaai.in/updates/printsmart-arena`
   - Alias: `https://print.arenaai.in/desktop/x64` (rewritten via `vercel.json` & `_redirects`)

## Release process (P4)
1. `cd app && npm run dist:win`
2. `npm run stage:release` (verifies `.exe` + `.blockmap` + `sha512`, copies binaries and writes `latest.yml` or `beta.yml` atomically into `site/updates/printsmart-arena/`).
3. Deploy `site/`. Installed desktop apps update automatically via `electron-updater` generic feed (`latest` or `beta` channel).

Never publish `latest.yml` or `beta.yml` without the matching `.exe` — the download page reads the YAML feed directly.
