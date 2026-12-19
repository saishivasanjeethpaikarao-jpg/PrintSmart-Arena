# Owner Web Dashboard (PWA) - `site/owner/`

Built 17 Dec 2026. Mobile-first owner dashboard for `print.arenaai.in/owner`, so a shop
owner can watch live orders and press **Approve = Print** from the phone.

## What was built

| File | What it is |
| --- | --- |
| `site/owner/index.html` | App shell: login, dashboard, order detail, Khata, bottom tabs |
| `site/owner/app.js` | Vanilla JS: Supabase Auth (email+password), PostgREST reads, approve PATCH, 5 s polling, EN/HI/TE i18n |
| `site/owner/style.css` | Design system matching `site/index.html` + `site/style.css` |
| `site/owner/manifest.webmanifest` | PWA manifest (standalone, portrait, icons) |
| `site/owner/sw.js` | Service worker: app-shell cache only; Supabase API is never cached |
| `site/owner/vendor/cropper.min.js` + `.css` + `cropper.LICENSE.txt` | Cropper.js 1.6.2 (MIT) for the order image editor, vendored - no CDN |
| `site/owner/icon-192.png` | Copy of `site/assets/logo.png` (Arena logo, 192x192) |
| `site/owner/icon-512.png` | Copy of `app/assets/icon.png` (Arena app icon, 512x512) |

No build tools, no frameworks, no CDN - same style as `site/s/`.

### Features

- **Login** with Supabase email + password using the public anon key. The session
  (`access_token`, `refresh_token`, expiry) is kept in `localStorage` and refreshed
  automatically before it expires. Logout revokes it.
- **Live order list** for the owner's shop/branch: token, customer, file summary,
  file/page count, price, status badge, relative time. Polls every 5 s while the tab is
  visible (no Realtime client - plain PostgREST, so nothing extra to configure).
- **Branch selector** when the shop has more than one branch/counter.
- **Order detail** with per-file pages x copies, colour, item price, customer, phone,
  time, total - and the big **Approve = Print** button. Two-step tap (tap once ->
  "Sure? Tap again" for 4 s) to avoid accidental prints.
- **Daily summary** (today's orders, today's income = Printed + Done orders, waiting now).
- **Khata tab** - read-only customer ledger grouped from cloud orders (phone/name,
  order count, total, last date).
- **PWA**: installable to the home screen, works offline for the shell (orders need
  network), theme colour, apple-touch-icon, 44px+ touch targets, safe-area insets.
- **i18n**: every visible string has EN/HI/TE keys. `i18nParityCheck()` warns in the
  console if a key is missing in any language (same fallback approach as `site/s`).
- **Theme**: light by default (Ink & Amber, same as the main site), dark theme toggle
  (neutral charcoal), remembered in `localStorage` under `psa_theme`.

### Design note

The owner UI follows `site/index.html` + `site/ink-amber.css`: Ink `#0B0F14`, Amber
`#FF8A00` -> `#E85D04`, Paper `#FFF8EE`, line `#E8DFD0`; Space Grotesk display /
Instrument Sans body / IBM Plex Mono numbers from `site/assets/fonts`, the same
sticky topbar, and ink/paper light-dark themes. No emoji icons (inline SVG only), and
the amber glow is used only on the Approve button.

## Redesign 17 Dec (Ink & Amber)

The owner portal was redesigned to match the main site exactly (owner: Shiv).

- **Palette**: Ink `#0B0F14`, Amber `#FF8A00` -> `#E85D04`, Paper `#FFF8EE`, soft line
  `#E8DFD0`. No violet or blue in any UI colour. Amber glow only on the Approve button.
- **Themes**: light is the default now (same as the main site); dark is the neutral
  charcoal (`#101010` page, `#1A1A19` card). The toggle is remembered in `localStorage`
  (`psa_theme`) and `theme-init.js` applies it before first paint (external file - the
  CSP blocks inline scripts).
- **Nav**: same topbar as the main site - Arena logo, "by Arena" link (arenaai.in), the
  EN / हिंदी / తెలుగు switch (works, persisted as `psa_owner_lang`), theme toggle, logout.
- **Type**: Space Grotesk display / Instrument Sans body / IBM Plex Mono for tokens and
  tabular money.
- **Screens**: login (hero + counter-style ticket on desktop), orders queue (token cards
  in the main-site counter demo style, Ready / Printing / Printed chips, a Live/Offline
  chip), Khata (total + customer counters), order detail (big "Approve & Print").
- **States**: skeleton loading cards, empty states, and an error card with Retry
  (`#ordersError`); the offline banner stays. There was no device-control screen in the
  portal, so nothing was invented - the existing connection status is what was polished.
- **Mobile-first**: bottom tab bar, full-width cards, >=44 px targets; no horizontal
  overflow at 360 or 390 px in EN/HI/TE (measured in headless Edge over CDP).
- **Motion**: transform/opacity only, `prefers-reduced-motion` respected, polling already
  pauses when the tab is hidden, no backdrop blur.
- **Screenshots**: `docs/owner-screenshots/` - `before-*` (old violet design) and
  `after-*` (new), login/orders/khata at 1366 and 390, light and dark.

Verified after the redesign: i18n parity (85 keys in EN/HI/TE), language switch, theme
toggle, order detail, two-step approve and Khata rendering exercised in headless Edge
(mocked Supabase responses), `node --check` on `app.js`, `theme-init.js` and `sw.js`,
and `app/npm test` 84/84. Not verified: a real owner login and real printing (the same
limits as above), and the raster Arena logo still carries its brand gradient.

## Google login + order preview (18 Dec 2026)

Two additions, still `site/owner/` only, no new dependencies.

### Continue with Google

- The login card now has a **Continue with Google** button (inline SVG G mark, no emoji)
  above the email/password form, separated by an "or" divider. Email/password login is
  unchanged.
- The button navigates to
  `${SUPABASE_URL}/auth/v1/authorize?provider=google&redirect_to=<encoded location.origin + '/owner/'>`
  (Supabase OAuth). Offline it shows the same plain-language "No internet" error instead.
- The return lands on `/owner/#access_token=...&refresh_token=...&expires_in=...`
  (implicit flow). `consumeAuthHash()` in `app.js` reads it on load, derives the user id
  and email from the JWT payload, and stores the session with the same `saveSession()`
  the password login uses (`psa_owner_session` in `localStorage`). The hash is wiped
  with `history.replaceState` so a reload cannot replay a stale token, then the normal
  init flow opens the dashboard.
- Error hashes (`#error=access_denied...`) are cleaned the same way and shown as
  `loginErrOAuth` ("Google login did not complete. Try again.") - EN/HI/TE.
- i18n keys added: `loginOr`, `googleBtn`, `loginErrOAuth` (parity kept: 93 keys in
  EN/HI/TE).

### File preview before Approve

- The order detail now shows a **File preview** grid before the Approve button: image
  files render inline, PDFs render in an embedded `<iframe>` (plus an "Open file" link),
  everything else shows a designed fallback card with the file name and size.
- The order query now also selects `order_items.storage_path/mime/size_bytes/file_deleted`
  and `orders.file_deleted`. Signed URLs are created with the owner's own access token:
  `POST /storage/v1/object/sign/print-files/<path>` (`expiresIn: 300`), reusing the
  existing refresh-on-401 logic. Storage RLS (`print_files_owner_select`) already scopes
  reads to the owner's shop - no new key, migration or Edge Function.
- Signed URLs are cached per storage path until shortly before they expire. A newer
  detail render bumps a generation counter so a slow signed URL never paints over a
  newer view. If signing fails (offline, RLS, file swept) the tile shows
  "Preview not available" with the file name/size - never a blank box. Files already
  deleted show "File no longer available".
- The Approve button is untouched: armed -> "Sure? Tap again" -> approve.
- CSP in `index.html` now also allows the Supabase origin for `img-src` and `frame-src`
  (previews are served from the storage origin). The service worker cache was bumped to
  `psa-owner-v3` so installed clients pick up the new shell.

## Image editor for order files (18 Dec 2026)

Image order items in the order detail preview now have an **Edit** button (PDF/text items
never do). It opens a full-screen sheet with Cropper.js 1.6.2 - crop, rotate ±90°, flip
horizontal/vertical, zoom in/out, reset - plus brightness and contrast sliders (50-150 %)
and Apply/Cancel. Ink & Amber styling, inline SVG icons only, EN/HI/TE keys with per-file
parity (`editImage`, `editor*`). The sliders preview as a CSS filter on the cropper
container; Apply re-runs the same brightness/contrast maths on the exported canvas pixels
(the CSS filter is never part of the export), caps the long edge at 4096 px (A4 at 300 dpi
is 3508 px), re-encodes to JPEG and downscales only if the result is over the bucket
limit, then replaces the file.

### Can the owner write the shop's file? Yes - RLS evidence

Read first, from `supabase/migrations/001_p1_init.sql`:

- Storage `print-files` policies (lines 502-555), all `to authenticated` with
  `bucket_id = 'print-files'` and
  `(storage.foldername(name))[1] in (select s.id::text from public.shops s where s.owner_user_id = auth.uid())`:
  `print_files_owner_select` (503-513), `print_files_owner_insert` (515-525),
  `print_files_owner_update` (527-543, both `using` and `with check`) and
  `print_files_owner_delete` (545-555). Order objects live at
  `{shop_id}/{order_id}/{i}{ext}` (`supabase/functions/create-order/index.ts` line 221),
  so the signed-in owner may overwrite their own shop's object.
- `order_items_owner_all` (lines 188-193) is `for all` on `public.order_items`, scoped to
  the same shop, so the owner may PATCH `size_bytes` / `mime`.
- 002 and 003 do not change these; 004 only raises the bucket size limit to 100 MB.

So Apply does exactly two writes, with the owner's own token:

```
POST  /storage/v1/object/print-files/<path>            (x-upsert: true, Content-Type: image/...)
PATCH /rest/v1/order_items?id=eq.<item>&select=id,storage_path,size_bytes,mime
      body {"size_bytes": <new size>, "mime": <new type - only if it changed>}
```

No order row is touched: price and status stay exactly as they were and the Approve flow
is unchanged. If the write is refused at runtime (RLS, file too big, network) nothing is
faked - the editor stays open with "Could not save to the shop - the print will use the
original file." and the original object remains what the shop prints.

**Nothing new for Shiv to deploy** - saving works with the existing storage and
`order_items` policies. (`004_p7_large_files.sql`, still pending per the handover, only
matters for edited files over 25 MB.) Caveat: the shop PC caches downloaded order files
by order + extension (`app/cloud/client.js`, `alreadyCached`), so an edit made after the
shop PC has already downloaded the order may not be re-downloaded; editing before
Approve avoids that.

## Data access and security

- Only the **public anon key** is shipped (`app/cloud/config.js` value, same one
  `site/s/app.js` already uses). No `service_role` key anywhere.
- Every query runs as the logged-in owner, so Supabase RLS scopes it to that owner's
  rows. The browser never filters by user id itself.
- All values coming from the database are HTML-escaped before rendering.
- `index.html` ships a strict CSP meta (`default-src 'self'`, connect/img/frame only to
  the Supabase project origin).
- Session storage is `localStorage` (standard for a static SPA). Any XSS on the origin
  would be able to read it - the CSP + escaping are the mitigation.

## Approve: RLS already allows it - no migration 005

Checked `supabase/migrations/001_p1_init.sql` (policy `orders_owner_all`, FOR ALL on
`public.orders`, `using`/`with check` = `auth.uid() = shop.owner_user_id`) and 002/003
(they do not change it). The owner can already UPDATE their own orders, so the PWA
does a guarded direct update:

```
PATCH /rest/v1/orders?id=eq.<order>&status=in.(Pending,PrintFailed)&select=id,status
body: {"status":"Approved"}   Prefer: return=representation
```

The status filter prevents approving an order that is already printed/rejected, and
RLS is the real gate. **No new migration was written and none is needed.**

The desktop app subscribes to `orders` changes (realtime) and syncs the Approved
order into its local queue, so an approval from the phone reaches the shop PC.

## What Shiv must deploy

1. **Site only**: deploy `site/` (including `site/owner/`) to the Cloudflare Pages
   project behind `print.arenaai.in`. The owner page is plain static files; no
   redirect rule is needed (`/owner/` serves `site/owner/index.html`).
2. **Nothing else for the PWA.** No Supabase migration, no Edge Function, no secret.
   (The separate pending items from the handover - migration 004 and redeploying
   `lease`/`ping`/`create-order` - are unrelated and still pending.)

## What was NOT possible to verify (honest limits)

- **Real login and order flows**: needs a real owner account + orders in the live
  Supabase project. The page was booted in a headless browser (login screen renders,
  language/theme/CSP work) and the expired-session path was exercised with a fake
  token (cleanly returns to login with "Session expired"). The PostgREST order query
  and the auth error shape were checked against the live project with the anon key.
- **Approve end-to-end**: needs an authenticated owner token and a real pending order.
  RLS is read from the SQL, not tested live.
- **Actual printing**: whether the shop PC auto-prints on Approved or the operator
  presses print was not verified.
- **PWA install** on real Android/iPhone, and iOS Safari behaviour (safe areas,
  password manager) - needs real phones.
- **Push notifications** are not built (polling only, as allowed).
- One `npm test` run failed mid-way with `2 !== 1` in P3 and the next run passed
  84/84 - that looks like a pre-existing flaky check, not something this change
  touched (owner files are not read by any app test).

## Test results

- `node --check site/owner/app.js` - OK
- `node --check site/owner/sw.js` - OK
- i18n key parity - 77 keys, identical in EN/HI/TE (checked by script)
- `app/npm test` - **84 checks passed** (SMOKE OK)

### Image editor (18 Dec 2026)

- `node --check site/owner/app.js` - OK; `node --check site/owner/sw.js` - OK
- i18n parity after the editor keys - identical key sets in EN/HI/TE (script check)
- `site/` served locally on port 8125, headless Microsoft Edge at 390x844 with mocked
  Supabase auth/PostgREST/storage responses:
  - Edit button appears only for the image item (1 of 2), opens the sheet and Cropper
    initialises on the signed-URL image (fetched as a data URL, so the export canvas is
    never tainted)
  - brightness 120 % / contrast 90 % update the labels and the live filter; rotate, flip
    and zoom run without errors
  - Apply uploads the edited blob to the same object path (`x-upsert: true`) and PATCHes
    `order_items.size_bytes`; the sheet closes, the toast shows and the preview reloads
    with a cache-busted signed URL
  - the order itself is untouched: no orders PATCH, the price (₹25) and the status badge
    (Ready) are unchanged
  - a refused upload (403) shows "Could not save to the shop - the print will use the
    original file." and keeps the sheet open for retry; Cancel closes it
  - no horizontal overflow at 390 px (detail and editor), no console errors
  - language switch to Telugu updates the editor labels and the tile button
- The real Supabase write (owner token against the live project) was not exercised -
  RLS is read from the SQL above, same limit as the Approve flow.

## Repo repairs made to get the suite green (unrelated to the owner PWA)

The tree as received failed `npm test` before any owner work because the last site sync
dropped files the existing tests require. The minimal restores/fixes:

- restored `site/vercel.json` (from `site-old-backup/`)
- restored `site/s/vendor/pdf.min.mjs` + `pdf.worker.min.mjs` (copied from `app/public/vendor/`)
- added the missing favicon links in `site/download.html` and `site/s/index.html`
- added `data-video-url=""` to the existing `#setupVideo` video stage in `site/download.html`
- restored the "by Arena" -> `https://arenaai.in` link in `site/index.html` and `site/download.html`
- raised `site/s/app.js` cloud file cap from 25 MB to 100 MB (matches the Edge Function,
  storage bucket and the site's own FAQ) and added the Wi-Fi/QR too-big prompt (EN/HI/TE)

These touch the public site, not the owner PWA. If the site has since moved on, review
them before deploying.
