# Installer Hosting Plan — 101 MB `.exe` (2026-12-16)

> **Update 2026-12-17:** current release is **v1.7.0**. The `/updates/printsmart-arena/PrintSmart-Arena-Setup-1.7.0.exe(.blockmap)` → GitHub Release redirects are already in `site/_redirects` (Cloudflare Pages / Netlify) and `site/vercel.json`. Create the GitHub Release before deploying the site.

**Why:** Cloudflare Pages caps each file at **25 MiB**, so `PrintSmart-Arena-Setup-1.6.0.exe` (~101 MB) cannot live on the Pages site. The small update files (`latest.yml` 361 B, `.blockmap` ~105 KB) can stay on Pages.

Repo is **public** (verified 2026-12-16), which makes GitHub Release downloads work without login.

---

## Option A — GitHub Release (recommended first)

**Cost: ₹0.** Public repos get unlimited release-asset bandwidth; max 2 GiB per asset.

### Exact steps
1. Create the release (web UI: repo → Releases → *Draft a new release*), tag `v1.6.0`, attach:
   - `app/dist/PrintSmart-Arena-Setup-1.6.0.exe`
   - `app/dist/PrintSmart-Arena-Setup-1.6.0.exe.blockmap`
   - `app/dist/latest.yml`
2. Or with GitHub CLI (`gh auth login` once):
   ```powershell
   cd 'D:\Kaveri Files\Desktop\PrintSMART-ARENA'
   gh release create v1.6.0 app/dist/PrintSmart-Arena-Setup-1.6.0.exe app/dist/PrintSmart-Arena-Setup-1.6.0.exe.blockmap app/dist/latest.yml --title "PrintSmart Arena v1.6.0" --notes "Arena icon fix + P7 large-file routing"
   ```
3. Download URL becomes:
   `https://github.com/saishivasanjeethpaikarao-jpg/PrintSmart-Arena/releases/download/v1.6.0/PrintSmart-Arena-Setup-1.6.0.exe`
4. Keep `site/updates/printsmart-arena/latest.yml` on Pages (fits in 25 MiB) and add exact redirects in `site/_redirects` so the stable feed URL keeps working:
   ```
   /updates/printsmart-arena/PrintSmart-Arena-Setup-1.6.0.exe https://github.com/saishivasanjeethpaikarao-jpg/PrintSmart-Arena/releases/download/v1.6.0/PrintSmart-Arena-Setup-1.6.0.exe 302
   /updates/printsmart-arena/PrintSmart-Arena-Setup-1.6.0.exe.blockmap https://github.com/saishivasanjeethpaikarao-jpg/PrintSmart-Arena/releases/download/v1.6.0/PrintSmart-Arena-Setup-1.6.0.exe.blockmap 302
   ```
5. Point `site/download.html` "Download" button at the release URL (or the redirect path).

### Pros / cons
- ✅ Zero cost, zero new accounts, versioned, easy rollback (delete release).
- ❌ GitHub-branded URL; **breaks if the repo ever becomes private**; needs a redirect file per version.

---

## Option B — Cloudflare R2

**Cost: ₹0 at our scale.** Free tier: 10 GB-month storage, 1M Class A (write) ops, 10M Class B (read) ops, **egress free**. 101 MB × ~12 versions ≈ 1.2 GB → still free. Beyond free: **$0.015/GB-month** storage (≈ $0.02/month for 1.2 GB); egress is free even on paid.

### Exact steps
1. Cloudflare Dashboard → **R2 Object Storage** → *Create bucket* → `printsmart-arena`.
2. Upload (dashboard drag-and-drop, or `npx wrangler login` once then):
   ```powershell
   npx wrangler r2 object put printsmart-arena/updates/printsmart-arena/PrintSmart-Arena-Setup-1.6.0.exe --file app/dist/PrintSmart-Arena-Setup-1.6.0.exe
   npx wrangler r2 object put printsmart-arena/updates/printsmart-arena/latest.yml --file app/dist/latest.yml
   ```
3. Bucket → **Settings → Custom Domains** → connect `dl.arenaai.in` (must be a subdomain of a zone on Cloudflare; R2 custom domains cannot be path-based).
4. In Cloudflare (zone `arenaai.in`) add a redirect rule: `print.arenaai.in/updates/printsmart-arena/*` → `https://dl.arenaai.in/updates/printsmart-arena/$1` (302), so the feed URL never changes.
5. Keep object listing off; serve only known files.

### Pros / cons
- ✅ Your own branded domain, works with a private repo, free egress, CDN-backed.
- ❌ One more service to manage (`wrangler` login, bucket, DNS); paid only past 10 GB.

---

## Not recommended
- **Supabase Storage:** Free plan caps single objects at 50 MB → cannot hold the 101 MB exe; Pro ($25/mo) is overkill just for this.
- **Cloudflare Pages:** 25 MiB per-file limit → impossible.

## Recommendation
Ship v1.6.0 via **GitHub Release** now (₹0, no setup) with the Pages redirects; move to **R2** when you want branded download links (`dl.arenaai.in`) or if the repo goes private. Either way `latest.yml` stays on `print.arenaai.in/updates/printsmart-arena` so the auto-update URL is stable.

**Nothing deployed yet — waiting for Shiv's YES.**
