# Customer Photo Editor (LAN + Cloud upload pages)

Built-in photo editor for image uploads on the two customer pages:

- LAN page: `app/public/` (`index.html`, `app.js`, `style.css`, `vendor/`)
- Cloud page: `site/s/` (`index.html`, `app.js`, `style.css`, `vendor/`)

PDF / PPT / Word files keep the existing preview only. Images get an **Edit** button in the file card.

## Library

| | |
|---|---|
| Library | [Cropper.js](https://github.com/fengyuanchen/cropperjs) |
| Version | 1.6.2 |
| Licence | MIT (Copyright 2015-present Chen Fengyuan) |
| Vendored files | `vendor/cropper.min.js` (37 KB), `vendor/cropper.min.css` (3.8 KB), `vendor/cropper.LICENSE.txt` |

Both pages load the library from their own `vendor/` folder - **no CDN**. It works fully offline on the shop Wi-Fi.

## What the editor does

- **Edit** (only for JPG / PNG / WEBP / BMP / GIF): opens a full-screen editor sheet with
  - crop (the library's crop box; pinch / drag on touch, wheel on desktop),
  - rotate ±90°, flip horizontal / vertical, zoom in / out, reset,
  - brightness and contrast sliders (50-150 %). The sliders are a small project-side canvas pass; Cropper.js itself has no colour filters, so no filter presets are offered.
- **Apply** exports the edited image and replaces the file used for upload:
  - PNG for PNG / GIF / WebP sources, JPEG for everything else,
  - if the export is bigger than the page's file limit it is re-encoded as JPEG and, only if still too big, downscaled,
  - the preview, file size and price line refresh from the new file (an image is still 1 page).
- **Cancel** (or the backdrop / × / Escape) keeps the original file untouched.
- **Clean Doc / ID Scan** (`photoEnhance`) stays a separate toggle and still works on the edited image - the edited file is what gets uploaded, and the existing server-side scan boost applies to it.

## Privacy

Editing happens entirely in the browser on the phone (canvas + object URLs). No intermediate image is uploaded anywhere; only the final file is sent when the customer taps "Send to shop".

## CSP

The LAN page CSP (`app/server/index.js`) already allows what the editor needs: `script-src 'self'` (vendored script), `style-src 'self' 'unsafe-inline'` (library + inline styles) and `img-src 'self' data: blob:` (local previews). **No new CSP entries were needed.** The Cloud page has no CSP meta tag.

## Limits

- File limits are unchanged: **25 MB single-shot / 1 GB on shop Wi-Fi** for the LAN page, **100 MB** for the Cloud page. The edited export is checked against the same page limit before it replaces the file.
- Export is capped at **4096 px on the long edge** (A4 at 300 dpi is 3508 px, so print quality is kept while phone memory stays safe).
- Animated GIFs are flattened to one frame after editing.
- i18n keys added in EN / HI / TE with per-file key parity (`T.en` / `T.hi` / `T.te`).

## Verified

- `node --check` on both `app.js` files.
- Headless Microsoft Edge (390 px wide) on both pages: editor opens, Apply replaces the file, Cancel keeps the original, no console errors, no horizontal overflow.
- `npm test` in `app/` stays green.
- **Not yet tested on a real phone** - touch gestures (pinch-zoom crop) were only exercised via the browser's mobile emulation.
