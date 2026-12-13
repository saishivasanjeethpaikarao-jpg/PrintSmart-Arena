# printsmart.arenaai.in — website

Static site for PrintSmart Arena: landing page + download/setup guide/releases portal.

## Files
```
index.html      landing page
download.html   download, setup guide, releases, support
style.css       shared design system
app.js          reads updates/printsmart-arena/latest.yml for version/size
assets/         logo + QR
updates/printsmart-arena/   update feed goes here at release time
```

## Preview locally
```bash
npx serve site      # or any static server / open index.html
```
(Opening `index.html` directly works too, but `latest.yml` fetch needs a server.)

## Deploy to printsmart.arenaai.in
1. DNS: `printsmart.arenaai.in` → your host (Cloudflare Pages / Vercel / Netlify / nginx).
2. Upload the contents of `site/` (HTTPS required for auto-update).
3. Update feed URL used by the app: `https://printsmart.arenaai.in/updates/printsmart-arena`.

## Release process
1. `cd app && npm run dist:win`
2. Copy `app/dist/latest.yml` **and** `app/dist/PrintSmart-Arena-Setup-<version>.exe` into `site/updates/printsmart-arena/`.
3. Deploy the site. Installed apps update automatically (electron-updater generic feed).

Never publish `latest.yml` without the matching .exe — the download page reads the feed.
