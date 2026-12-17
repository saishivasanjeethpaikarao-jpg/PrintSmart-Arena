# PrintSmart Arena site v2 — QA checklist (15 Dec 2026)

Live: https://print.arenaai.in/ (Cloudflare Pages project printsmart-arena, production)
Backup of previous live site: backup-live/
Deployable site: site/ · Sources: source/

## Animation skills used
- Anime.js: hero liquid panels, kinetic headline, staggered feature cards.
- Motion (vanilla): scroll reveals, button press micro-interactions.
- Ola: smooth counters (30 trial days, 3 setup steps, 3 languages — real facts only).
- Shifty: queue progress tween in demo.
- Two.js: generative violet print-flow lines behind hero.
- Konva: interactive drag/tap demo Customer -> Shop Queue -> Printer.
- Lottie: self-created print-sheet JSON (assets/print-lottie.json), no external asset.
- gifenc: generated assets/print-flow.gif (54KB) + poster PNG.
- Remotion: source/remotion/PrintSmartDemo.tsx ready to render (not rendered; licence check before commercial render).
- Motion Canvas: source/motion-canvas/print-flow.tsx explainer scene (needs Vite project to render).
- Not forced: Manim (maths), Blender (3D), Lume (alpha), TweenJS (legacy) — not suitable for this production page.

## SEO/GEO
- Title/meta/canonical/OG/Twitter on home + download; buyer pages with canonicals.
- Schema: SoftwareApplication with 4 exact offers, FAQPage, WebSite. No ratings/reviews invented.
- robots.txt, sitemap.xml (5 URLs), llms.txt, llms-full.txt live.
- Buyer pages: xerox-shop-qr-print-software.html, print-shop-software-price.html, whatsapp-pendrive-vs-printsmart.html.
- Answer-first sections + comparison table in raw HTML on homepage.

## QA results
- PASS live HTTP 200: /, /download.html, /s/, release-info.json, robots, sitemap, llms, llms-full, 3 buyer pages, enhance.js, GIF, Lottie JSON.
- PASS pricing ₹149/₹399/₹699/₹1,199 and WhatsApp CTAs preserved; old domain printsmart.arenaai.in count 0 on homepage.
- PASS desktop + mobile screenshots inspected; demo canvas renders; reduced-motion screenshot taken, CSS/JS honour prefers-reduced-motion.
- PASS schema JSON parses.
- FIXED: /s/<uuid> branch QR route. Cloudflare direct-upload did not honour _redirects rewrite (served homepage, also true before this deploy). Added client redirect in index head: /s/<uuid> -> /s/?b=<uuid>, which the upload app reads. Verified live.
- NOTE: installer .exe still not hosted on Pages (25MiB cap) — download page behaviour unchanged from before.
- NOTE: real shop printer test still pending (not a website item).

## Search Console steps for Shiv
1. Open Google Search Console with the account that owns arenaai.in.
2. Add property https://print.arenaai.in/ (URL-prefix) and verify (HTML tag/DNS as offered).
3. Sitemaps -> submit https://print.arenaai.in/sitemap.xml
4. URL Inspection -> test https://print.arenaai.in/ -> Request indexing.

## Responsive + UI/UX + language update (15 Dec 2026, late)
- Palette: Arena brand system from ~/workspace/your_files/Arena-DESIGN.md (logo-sampled
  #BD62FD/#7E03FC/#5314E7/#07060C). Per that file @uxui_shrut palettes are client-work
  inspiration only; no Palette Vault file exists in workspace, Arena system is source.
- Fonts: Space Grotesk (display) + Instrument Sans (body), Google Fonts display=swap,
  Noto Sans Devanagari/Telugu + system fallbacks.
- Language switcher EN/हिंदी/తెలుగు in top nav (home, download, buyer pages; QR page
  already had it), remembered in localStorage psa_site_lang, html lang updates.
  Home/buyer key UI translated; download + QR use their existing full i18n.
- Libraries evaluated: Lenis 1.3.30 (MIT, 24KB, desktop fine-pointer only, reduced-motion
  off), GSAP 3.15.1 + ScrollTrigger (standard no-charge licence, card reveals + hero
  parallax), Vanta skipped (needs Three.js, too heavy for a background), 21st.dev
  inspiration only (glass nav), no unclear-licence code copied.
- Internal copy removed: Parul/first-target line, P0-P5 phase badges, Gen-Z naming,
  pilot wording, old printsmart.arenaai.in strings. Final CTA rebuilt with trust row.
- Audit: 6 pages x 9 widths (320-1920) + landscape = 63 checks, 0 horizontal overflow,
  0 JS errors, all non-inline tap targets >=44px, menu/sticky CTA/Konva resize checked,
  EN/HI/TE screenshots at 390 + 1440 inspected.
- Search Console verification file google369b05cd60af6eda.html included in site root.

## SmartScreen strip (16 Dec 2026)
- Added 2-step More info -> Run anyway strip directly under download button (EN/HI/TE), responsive, screenshot qa-ss-strip-390.png inspected, no overflow.
- Installer-missing note made honest: button will not work yet, WhatsApp support for immediate setup. No fake download link.
- Deployed via Cloudflare Pages direct-upload API, production deployment 61bfab6d; live routes /, download, /s/, robots, sitemap, llms, google verification, release-info all 200.

## Smart Counter OS + roadmap update (16 Dec 2026)
- Repositioned hero copy around Smart Counter OS (truthful: QR order, queue, Khata, print on one counter screen).
- Removed duplicate floating sticky CTA from homepage (30 din free trial / Pricing ₹149 se).
- Savings calculator added: customers/day + minutes-saved sliders, formula shown, labelled estimate, no guarantee.
- Roadmap section in Shiv priority order: 1 ID Card Duplex 85.6x54mm, 2 Mixed B/W+Colour Splitter, 3 Mini-Photoshop Passport/Stamp grid; then add-ons, bulk tiers, silent spooling, pre-upload token, reconciliation, WhatsApp bill/reorder, marketing kit, token TV voice, Gujarati/Marathi/Tamil/Kannada. All marked Coming soon, not live.
- Hero mock labelled product-flow visual; real dashboard screenshot pending from Shiv PC (no real asset in workspace).
- Konva demo: touch-action none on canvas so mobile drag does not scroll page; tap-to-queue already present.
- Competitor check: QRPrint verified exists; QrToPrint not verified; no competitor named publicly, no superiority claim.
- Deployed production db91129a; live routes /, download, /s/, robots, sitemap, llms, google verification all 200; sticky-cta count 0, Coming soon count 13 on homepage.
- Mobile screenshot qa-mobile-smartcounter.png (390px) inspected: no overflow.

## Hero overlap fix (16 Dec 2026)
- Shiv screenshot: QR phone covered Approve = Print, left hero text clipped.
- Root cause: phone absolutely positioned over queue screen; hero overflow clip.
- Fix: mock rebuilt as grid (screen + phone side by side desktop, stacked mobile), hero overflow visible, minmax(0,...) columns, invalid extra </div> in hero figure removed.
- Screenshots inspected: qa-hero-fix-1440/1024/768/390/320.png — Approve and TOKEN fully visible, no clipped text.
- Deployed Cloudflare Pages production 093b8416 (branch master); live /, download, /s/, robots, sitemap, llms, google verification all 200; responsive.css contains fix.

## QR overlap restored (16 Dec 2026)
- Shiv: QR phone like before only (overlapping), not beside/below.
- Phone overlaps queue screen bottom-right again, scaled down; Approve/token reserve right gutter so fully readable; left text not clipped.
- Screenshots inspected qa-qr-overlap-320/390/768/1024/1440/1920.png.
- Deployed Cloudflare Pages production 70618643; live /, download, /s/, sitemap, llms, google verification all 200; responsive.css contains overlap fix.

## Professional redesign (16 Dec 2026, Shiv feedback: AI-looking, slow)
- Removed ALL homepage animation libraries: Two.js, Anime, Motion, Ola, Shifty, Konva,
  Lottie, Lenis, GSAP+ScrollTrigger, GIF demo. Vendor folder deleted.
- One system font (no Google Fonts), one stylesheet site.css, one script site.js.
- Colour system: white/paper, near-black ink, one violet accent, green only Approve.
  No gradients/glass/ghost numerals/card grids. Features/roadmap = ruled lists.
- Hero: queue screen + QR phone overlapping bottom-right (Shiv), Approve readable,
  Approve button is the demo (token sheet prints, pure CSS/JS).
- Weight: site 1.6MB -> 248KB total; homepage HTML 23.8KB + CSS 12.9KB + JS 6.2KB
  + logo 9KB + QR 3KB (was ~1.08MB vendor JS + 132KB logo + fonts).
- Logo 512px/132KB -> 96px/9KB. Subpages + /s/ share site.css, menu button added.
- Screenshots qa-pro-1440/390/320/full/pricing/download-390 inspected; mobile menu
  defect found+fixed. Deployed production b5dd590f; live routes verified.

## Motion + depth restored (16 Dec 2026, Shiv: animations removed / flat page)
- Kept professional simplified design: one system font, white/near-black, one violet, green Approve only. No rainbow/clutter/fonts restored.
- Depth: glass blur nav, subtle animated violet glow, 3D-tilted queue screen (perspective, hover straighten), layered shadows, QR phone overlap + float, token sheet shadow, section wash, pricing/demo/final-CTA elevation.
- Motion: CSS hero stagger (text, rows, phone), scroll reveals, pricing/btn hover lift, Approve queue-progress (Shifty tween) + sheet print, calculator Ola smooth counters, GSAP+ScrollTrigger parallax (phone/screen, featured pricing), Lenis desktop fine-pointer only, Konva drag/tap PDF->queue demo lazy-loaded near viewport. Anime.js skipped: v5 ESM-only duplicate of GSAP stagger, would add weight for same effect.
- Lazy: vendor GSAP/ST/Lenis/Ola/Shifty load idle after paint (~59KB gzip total), Konva (~59KB gzip) only near demo. Initial homepage ~67KB uncompressed. Reduced-motion disables all.
- Screenshots qa-motion-1440b.png / qa-motion-390.png inspected: depth visible, Approve/token readable, no clip.
- Deployed Cloudflare Pages production 522c9f40; live /, motion.css/js, vendor, download, /s/, sitemap, llms, google verification all 200.

## Restore previous version (16 Dec 2026, Shiv: before was good except fonts)
- Restored pre-flat-redesign base (backup-before-pro-redesign): all animations
  (Two.js flow, Anime panels/headline, Motion press, Ola counters, Shifty queue,
  Konva demo, Lottie, GIF, GSAP/ScrollTrigger, Lenis), comparison table, features,
  roadmap, calculator, FAQ, buyer pages, QR phone overlap. Nothing removed.
- Only changes: one professional system font family (Google Fonts removed,
  Hindi/Telugu fallback), primary buttons solid Arena violet #7E03FC, secondary
  black #07060C, Approve green, black/white theme toggle in nav (remembered,
  system default), vendor scripts lazy-loaded after first paint.
- QR regenerated to encode https://print.arenaai.in, visible text print.arenaai.in,
  zero printsmart.arenaai.in strings. Product name PrintSmart Arena unchanged.
- Screenshots qa-restore-1440/390 inspected (light theme). Deployed production
  83555a79; live routes all 200.
- 16 Dec research picks: Anek Latin/Devanagari/Telugu display + Inter body self-hosted subset WOFF2 (assets/fonts, 568KB total, unicode-range), tabular nums, Indic line-height/no negative tracking; glass only nav/QR/calculator/pricing/FAQ; violet/black buttons; GSAP+Lenis kept, no Vanta; QR square black-on-white, print.arenaai.in text; product-flow label no longer clipped behind nav (labelTop 175 > navBottom 80 @1440).
- Approve click FIXED: hero Approve was a plain div with no handler. Now role=button/tabindex, click/Enter/Space -> Printing… -> token sheet print animation + queue bar 100% -> Print ready ✓, row done. Headless CDP click test passed, 0 console errors. Themes/languages/responsive checked 1440 dark Hindi, 390 light Telugu, 320 dark EN, 768 light Hindi, 0 overflow.
- Nav glass buttons theme-blending liquid glass (Install/theme/lang pills) both themes.
- Deployed Cloudflare Pages production 721305d4 via direct-upload API (check-missing/upload/upsert/multipart manifest); live /, download, /s/, research.css, 4 fonts, sitemap, llms, google verification all 200.

## No-blue regrade (16 Dec 2026, Shiv: too blue / like before)
- Root cause: base style.css + s/style.css still had slate/indigo palette (#0B0D11/#181C25 panels, #4F46E5 primary, #818CF8 accent) under the violet responsive layer; hero button/headline read periwinkle-blue, SmartScreen SVGs blue, /s/ had theme-blue/orange/pink variants.
- Regrade only, nothing removed: slate->neutral black (#07060C/#101010/#171717/#262626), indigo->Arena violet (#7E03FC primary, #BD62FD accent), blue-grey text->neutral, SmartScreen illustrations black/violet, amber/orange/pink accents->violet, /s/ theme variants mapped to violet shades. Green Approve kept. Fonts/glass/Approve fix/themes/animations/tables/demos/languages preserved. Stylesheet cache-bust ?v=noblue1.
- 'by Arena (arenaai.in)' badge kept/added in nav (glass pill, hidden <1250px), nav nowrap fix.
- Screenshots inspected qa-noblue-1440-darktheme.png (dark), qa-noblue-1440-dark.png (light), qa-noblue-390-dark.png (mobile Hindi): black/white + violet only, Approve green, QR overlap + print.arenaai.in readable.
- Deployed Cloudflare Pages production c95ddac3; live /, /s/, sitemap, llms, google verification, style.css, research.css 200; live style.css zero indigo/slate hexes; badge present live.

## Arena theme match (16 Dec 2026, Shiv: colours/theme like real arenaai.in)
- Audited live arenaai.in CSS: Space Grotesk display, Instrument Sans body, IBM Plex Mono;
  light bg #FAF9F5 ink #14111F surface #F3F0FA glass #FFFFFFDB border #14111F1C;
  dark bg #07060C surface #0E0C15 glass #0E0C15ED border #FFFFFF1A;
  gradient #9333EA->#7E03FC->#5314E7, radius 1.125rem, violet radiance wash, card/glow shadows.
- Applied as last layer arena-theme.css (+ s/arena-theme.css) on all 6 pages, both themes;
  Arena fonts self-hosted from arenaai.in/fonts, Anek kept as Hindi/Telugu fallback.
  Nothing removed: animations, tables, calculator, FAQ, languages, badge, QR overlap,
  green Approve + click, SEO/llms/sitemap/Search Console file preserved.
- Screenshots inspected qa-arena-theme-1440-light/dark.png, qa-arena-theme-390-light.png
  (download): warm-paper/violet-black match, kicker contrast fixed, no clip.
- Deployed Cloudflare Pages production 04ae6834 (direct-upload check-missing/upload/upsert/multipart,
  branch master); live /, download, /s/, buyer pages, arena-theme.css, fonts, sitemap, llms,
  google verification all 200; badge + Approve present live.

## Perf/glow/Approve + mobile audit (16 Dec 2026)
- Root cause: Approve/lang/theme handlers in enhance.js loaded after ~1MB vendor libs sequentially. Split core.js (12KB, immediate) + enhance/scroll/demo staged lazy. All animations preserved. GSAP mock parallax removed (click miss). Two.js pauses offscreen.
- Glow cut to arenaai.in level, backdrop blur 18/16->12/10px, hero blur removed, logo 132KB->26KB.
- Mobile: counter labels visible both themes, no clip, 44px toggles/tap targets, labelled GIF regenerated, sticky CTA safe-area.
- Verified headless Chrome local identical files: early Approve click, mobile tap, themes/langs, 0 overflow 320/390/430, 0 errors. Screenshots qa-perf-1440-*, qa-mobile-*-390.
- Deployed production 449939f0; live routes 200. Shiv hard-refresh final proof (headless cannot reach public site via VM proxy).

## Editorial upgrade (16 Dec 2026, reference reel language, original assets)
- Warm paper canvas (#F6F1E7 light / #07060C dark), original architectural line-art
  SVG hero (assets/editorial-line.svg: counter/printer/QR poster sketch), bold grotesk
  statement headline, pill CTAs (dark primary + violet accent), minimal flat nav,
  thin rules, generous whitespace. Arena violets kept as accent, green Approve kept.
- Added: manifesto section, counter work grid (honest product-flow visuals + QR tile),
  numbered process rows (01/02/03), features as clean list rows, waiting-list booking
  form (shop + city -> WhatsApp). Nothing removed: sections 9->11, features 24,
  FAQ 6, roadmap Coming soon 13, table/calculator/schema/sitemap/llms/Search Console
  file all preserved (inventory diff vs backup-before-editorial/).
- Settled decisions applied: download CTAs -> Join Waiting List on WhatsApp (setup
  guide links kept), Lifetime card/wording removed everywhere (index, buyer price
  page, llms), replaced with Custom Plan on WhatsApp only, 0% UPI in trust row,
  pricing ₹149/₹399/₹699/₹1,199 + 30-day free trial unchanged.
- Screenshots inspected: qa-editorial-1440-light/dark, qa-editorial-390-light/dark,
  full-page crops. Defects fixed: step-number wrap, first-feature span/gradient,
  work-grid image crop (contain), flow-bar glare. QR phone overlaps queue
  bottom-right, Approve/token/print.arenaai.in readable both themes.
- Deployed Cloudflare Pages production 249b052f (branch master, direct-upload
  check-missing/upload/upsert/multipart manifest, 54 files, 10 uploaded).
  Live 200: /, /s/, editorial.css, line SVG, robots, sitemap, llms, llms-full,
  google verification, release-info; download + 3 buyer pages 308->200 clean URL.
  Live homepage: waiting list x3, Custom Plan x4, Lifetime x0, prices present.

## Ink & Amber 3D redesign (17 Dec 2026, Shiv: publish preview design to real site)
- New home = approved 3D prototype (~/workspace/printsmart-3d-hero/, copy in
  source/ink-amber-home/) assembled by source/assemble-home.py into site/index.html.
  Antigravity: edit site/index.html + site/ink-amber.css directly (same convention
  as before); re-running assemble-home.py regenerates home from prototype + backup.
- Nothing removed: manifesto, work grid, Konva demo (lazy), answer-first guide +
  comparison table, savings calculator, roadmap (Coming soon x12), old FAQ x6 added
  to new FAQ x6, waiting-list form, extra live features (QR Poster Studio, Exam Rush,
  /display board, voice, CSV reports, auto-update). SEO head/schema/canonical/OG,
  /s/<uuid> redirect, robots/sitemap/llms/llms-full, Search Console file,
  release-info.json, download + 3 buyer pages + /s/ all preserved.
- Ink & Amber everywhere: Ink #0B0F14, Amber #FF8A00->#E85D04 (glow only Approve),
  Paper #FFF8EE, WhatsApp green only waiting-list CTA. Subpage CSS violet hexes
  regraded in place; ink-amber.css linked last on download/buyer pages.
- Vendored locally (no CDN): assets/vendor three.js/GSAP/ScrollTrigger/Lenis,
  assets/fonts, photos, QR. Pricing ₹149/₹399/₹699/₹1,199, no Lifetime,
  "Join Waiting List on WhatsApp", only "Custom Plan on WhatsApp".
- Languages: EN/Hindi/Telugu switcher in home nav (core.js dictionaries extended
  with hero/section headings; default Hindi as before). Legacy section body copy
  remains Hinglish as before; new prototype body copy is English (headings/CTAs
  translated). Honest gap: full body translation not done.
- Local QA: headless Chromium 1440 light (freeze=approve) + dark (freeze=print),
  390 light/dark screenshots inspected; CDP checks: 0 horizontal overflow
  1440/390 home + download/buyer//s/ at 390, language EN/HI/TE switch works,
  calculator updates, 12 FAQ items, schema present, console clean except
  pre-existing favicon (fixed) + latest.yml probe 404.
- Backup/rollback: backup-before-ink-amber-2026-12-17/ (site+source, 57 files).
  Rollback = deploy that folder's site/ to Pages project printsmart-arena.
- DEPLOY BLOCKED 17 Dec 2026 ~07:10 IST: custom.cloudflare credential returns
  401 Invalid API Token; system cloudflare connector not_connected; wrangler
  not authenticated. Site/ is deploy-ready (72 files, 4.2MB). To publish once
  credential is reconnected: wrangler pages deploy site --project-name
  printsmart-arena --branch master (account cec9a8625524f80882e294cbe9383a04),
  or direct-upload API flow as previous deploys. DNS untouched (Dynadot).

## Ink & Amber publish (17 Dec 2026)
- Shiv authorised publishing the approved Ink & Amber animated design to real print.arenaai.in; source replaced in place (site/index.html + site/ink-amber.css, prototype copy in source/ink-amber-home/) so Antigravity can edit/add features later. Additions only when Shiv asks.
- Deployed 17 Dec 2026 ~07:24 IST via Cloudflare Pages direct-upload API (custom.cloudflare credential; account cec9a8625524f80882e294cbe9383a04 = Saishivasanjeethpaikarao@gmail.com's Account — NOTE: project printsmart-arena lives in Shiv's PERSONAL Cloudflare account, not arenaai.inofficial@gmail.com; the system cloudflare connector reconnected under arena account has zero Pages projects). Production deployment cb09b122-09d1-4fd2-a390-2dca04386ae2, branch master, 72 files / 4.2MB, libraries vendored locally (no CDN).
- Live verified: / 200 with Ink & Amber markers (#FF8A00, Join Waiting List on WhatsApp ×4, token journey), zero violet hexes; /download and /print-shop-software-price 200 (308 clean-URL redirect); robots.txt + sitemap.xml 200. Screenshots qa-live-1440.png + qa-live-390.png (exact deployed bytes served locally; VM Chrome cannot reach public sites).
- Rollback: deploy backup-before-ink-amber-2026-12-17/site/ the same way.
- Still pending: Shiv's real-device smoothness check; full Hindi/Telugu body translation of new sections (headings/CTAs translated, default Hindi).

## Responsive + nav + dark + pricing + perf pass (17 Dec 2026, Shiv feedback)
- Responsive all widths 320/360/390/414/768/1024/1440 (home+download+buyer):
  fixed 320/360 nav overflow (Dark toggle clipped, scrollW 383->320), tablet
  stage gap, QR card covering Approve, compare table stacked cards on mobile,
  tap targets >=44px (lang/toggle/summary/footer/guide links, range, checklist),
  download header nav wrapping at 901-1180 instead of clipping.
- Sticky glass navigation bar: logo, How/Features/Multi-device/Pricing/FAQ,
  EN/Hindi/Telugu, theme toggle, Join Waiting List CTA; menu panel <=1180,
  CTA in panel <=900, theme in panel <=560; scroll-margin for anchors.
- Default theme LIGHT for every visitor on all pages (system preference no
  longer forces dark); manual toggle choice remembered (home toggle now saves).
- Dark theme reworked warm ink (#171310 bg, #211B16 surface, paper-warm text
  #F3E9D8, warm borders, subtle wash) — was blue-black + big amber blob.
  Before/after: qa-dark-before-390/1440.png, qa-dark-after-390/1440.png.
- Hero light contrast: washout caused by ACES exposure 1.12 + emissive/halo/
  amber-light stacking. Exposure 1.0 light, deeper Approve gradient
  (#F97316->#EA580C), lower emissive/halo, card borders + darker subtext,
  warm orbs. Journey geometry: card dips ONTO pill (z in front, bottom at pill
  surface), lifts+fades, never sinks/clips; queue cards separated + opaque so
  text never overlaps; Approve shifted clear of QR card. Freeze frames
  scan/queue/approve/print at 1366 verified readable (qa-hero-queue-1366.png,
  qa-hero-approve-1366.png).
- Copy: removed "not for IT departments"/"non-technical" (positive wording);
  multi-device = "More counters, same queue" + "any counter or your phone"
  (no 2-PC limit, no extra-device pricing invented).
- Pricing: 5th Custom Plan card (dashed, Custom Plan on WhatsApp CTA); every
  plan lists all inclusions (QR queue+Approve, Khata+daily report, analytics+
  CSV, more counters+owner phone, ID Duplex, Passport, B/W+Colour splitter,
  EN/HI/TE, auto-delete, personal setup); trust strip: Rs0 UPI charges direct
  to your UPI no third-party commission, free trial first, personal setup
  included. Hindi/Telugu dictionary keys added (priceInc/custom*/trust*).
- Performance: pixel ratio cap 1.5/1.25, transmission materials removed
  (orbs/card edges), particles 260->160, burst 130->90, orb segments 40->24,
  photos resized/compressed (logo 43->3KB, photos ~110-150->47-58KB), lazy
  below-fold images. Home transfer 1912KB -> 1675KB; headless software-render
  median frame 350ms -> 117ms (directional only; Shiv laptop is the verdict).
  Rendering already paused off-screen/hidden (verified in code).
- Backup: backup-before-responsive-2026-12-17/ (site+source, 80 files).
- Deployed 17 Dec 2026 via Pages direct-upload API, production deployment
  4b2b8841-f530-4b92-8688-2613db2e6dff, branch master, 72 files.
  Live verified: / 200 (new nav, Custom card, Rs0 UPI, More counters; zero
  IT-department/second-PC/Lifetime), /download 200, buyer page 200, robots 200.

## 21st.dev patterns (17 Dec 2026, Shiv sent; original code, nothing copied)
- Container Scroll Animation (@manuarora700 pattern): new Counter screen
  section, dashboard product-flow visual (labelled, not a screenshot claim)
  tilts rotateX 16deg/scale .92 -> flat via GSAP ScrollTrigger scrub,
  transform-only, reduced-motion flat static.
- Receipt Pricing (@n1m4mz pattern): plan cards restyled as printed receipts
  (paper gradient, PRINTSMART ARENA header, dashed separators, itemised
  inclusions, barcode footer; dark = warm dark paper). All locked rules kept.
- Dot Matrix Toaster (@aashirzayd pattern): monospace toast with perforated
  dot edge + stepped print-in, wired to waiting-list form submit only
  (no fake notifications), dismissible, auto-hide 6s, reduced-motion plain.
- QA: qa-cscroll-1366.png, qa-receipt-pricing-1366.png, qa-toast-390.png.

## Honest-labelling fix (17 Dec 2026, Shiv approved)
- Pricing cards (all 5 receipt cards) now label three not-yet-live items:
  "ID Card Duplex layout (coming soon)", "Passport photo layouts (coming
  soon)", "B/W + Colour routing · splitter (coming soon)". Hindi dictionary:
  (जल्द आ रहा है); Telugu: (త్వరలో వస్తుంది). core.js cache-busted ?v=ia3.
- Features section: "Coming soon" pill added to ID Card Duplex layout,
  B/W + Colour Splitter, and Passport & stamp photo grid cards (B/W + colour
  routing card unchanged — separate-printer routing is live). Roadmap already
  labelled coming soon. Nothing removed; prices/wording/CTA/themes unchanged.
- QA: qa-comingsoon-pricing-1366.png + qa-comingsoon-pricing-390.png
  (Hindi default, labels readable, no overflow; exact deployed bytes local).
- Deployed 17 Dec 2026 via Pages direct-upload API, production deployment
  1ce3437a-a5d7-4c2a-ac22-f9e412dd5d17, branch master, 72 files.
  Live verified: / 200 with all three labels x5 cards + 15 Coming-soon pills,
  core.js?v=ia3 200 with en/hi/te labels x3 each, /download 200,
  Custom Plan on WhatsApp + Rs0 UPI charges markers present.

## Honest-labelling fix 2 (17 Dec 2026, Shiv approved)
- Features legend line now: "Coming soon — honestly labelled in the Roadmap
  below: binding / lamination / stapling add-ons, bulk pricing tiers,
  pre-upload token from home or hostel, WhatsApp digital bill, and owner +
  staff users. Live today: token display board and voice announcements
  (see More live features)." (was "Also in the box: ...")
- Khata card: "Day-end Cash vs UPI vs Khata reconciliation is coming soon
  — see the Roadmap." (was "Cash vs UPI vs Khata reconciled — no notebook
  maths at closing time.")
- Safe Data & CSV Reports card: "Daily data stays safe on your PC, with CSV
  reports for your accounts. Day-end reconciliation is coming soon."
  (was "...CSV reports for accounts and reconciliation.")
- Lines are static English (no dictionary keys); nothing removed, no
  price/design/theme/CTA change, multi-device wording untouched. Source
  prototype copy updated for legend + Khata lines.
- Deploy note: first attempt (multipart with file parts, deployment
  3ebd6eb8) served 500 — assets were not stored; rolled back to 1ce3437a
  (live restored), then redeployed correctly via Pages asset-upload flow
  (upload-token -> check-missing -> upload -> upsert-hashes -> deployment
  manifest, md5 hashes), production deployment
  39b6558b-f801-4347-a127-d31ae548b04f, branch master, 72 files.
  Live verified: / 200 with all three new lines x1, zero old lines,
  Custom Plan on WhatsApp + Rs0 UPI + More counters markers present,
  /download 200, buyer page 200.
- QA: qa-honest2-features-1366.png + qa-honest2-features-390.png
  (Hindi default, labels readable, scrollWidth = viewport, no overflow;
  exact deployed bytes served locally via CDP clip capture).

## 17 Dec 2026 ~10:51 IST — dark rework 2 + guide film + plain copy + orbs removed + hero price strip
- Shiv: warm-brown dark "more even worest"; badge "Smart Counter OS" AI-looking;
  decorative balls purposeless; hero pricing too small; add guide video on /download.
- Dark palette (neutral charcoal, warmth in text only): bg #101010, surface #1A1A19,
  panel-2 #22211E, field #161615, text #F6F1E7, muted rgba(246,241,231,.70),
  border rgba(255,246,230,.10), glass rgba(38,38,36,.72), accent-text #FFA53D,
  headline amber solid #FF9A2E dark / #E85D04 light (gradient text removed),
  receipt gradient #23221F->#1C1B18, wash amber .07/.04, scene amber light 7 dark.
  Light default unchanged (wash calmed .20->.12).
- Copy: badge "Made for xerox & print shops" (hi/te plain), roadmap/footer/llms
  Smart Counter OS removed, chaos->crowd, workflow->old way/roz ka kaam.
  SmartScreen kept: it is Microsoft's real Windows prompt name (install guide).
- Visual tells: 3D glass orbs + pricing float-orbs removed; gradient headline ->
  solid; solid gradient feature tags -> quiet chips; light wash calmed.
  Kept: token cards/Approve/QR/paper (product story), eyebrow labels, receipt cards.
- Hero price strip under CTA -> #pricing: Free trial first · ₹149/month ·
  ₹399/3 months · ₹699/6 months · ₹1,199/1 year · Custom Plan on WhatsApp (hi/te keys).
- Guide film on /download #video: assets/printsmart-film-en.mp4 (58.6s,
  16,456,197 -> 10,695,896 bytes) + printsmart-film-hi.mp4 (59.9s,
  23,212,748 -> 10,778,453), CRF27 faststart, poster printsmart-film-poster.jpg,
  preload=none, native controls, playsinline. Hindi lang = Hindi film, EN/TE = EN.
  Chapters real: 0:00 Problem, 0:10 QR Upload, 0:20 Approve = Print,
  0:29 UPI + Khata, 0:39 More Features, 0:49 Free Trial (seek + play).
  NOTE film shows ID duplex/splitter/passport as features; site labels them
  coming soon — flagged to Shiv.
- Fonts unchanged (Shiv selecting from specimen separately).
- Deploy: Pages asset-upload flow (upload-token -> check-missing -> upload ->
  upsert-hashes -> manifest+branch form, no file parts), 75 files,
  production 4740e5cd-af99-4605-9e4f-f3f5c6c4eea8. Live verified 200 home,
  /download, poster; markers badge/price-strip/guideVideo present.
  Backup: backup-before-dark2-video-2026-12-17/ (site copy).
- QA captures: qa-dark2-before-*.png, qa-dark2-after-1366/390/pricing/features.png,
  qa-light-after-1366.png, qa-download-video-1366/390.png.

## Scroll performance + setup/film separation (17 Dec 2026, Shiv: scroll so slow)
- Profiled headless Chromium 1366, wheel-scroll whole home page, VM software
  rendering (relative numbers; Shiv laptop is final verdict).
  Baseline: median frame 183ms, p90 700ms, 139 frames >100ms, long-task
  total 28.9s, load-event 27.8s, wheel reached only scrollY 3394/14845
  (Lenis duration 1.15 = literal wheel lag). Without WebGL median still
  200ms (not the scroll culprit); Lenis+blur+shadows off median 100ms.
- Fixes: Lenis removed (native scroll), ScrollTrigger removed (IO reveals +
  counters, container-scroll IO transition to flat, parallax scrub removed),
  magnetic/tilt/cursor-trail removed, backdrop-filter removed everywhere
  (glass surfaces more opaque), approvePulse box-shadow -> transform,
  scan-line top -> transform, marquee pauses off-screen, content-visibility
  below fold, shadows lightened, alt-section wash removed, three.js lazy
  after idle (pixelRatio cap 1.25/1, MeshStandardMaterial, particles 80,
  burst 50, render+journey pause while scrolling/off-screen), GSAP deferred,
  Konva demo rootMargin 200px + lottie dropped, images decoding=async.
- After: median frame 67ms, p90 117ms, 42 frames >100ms, long-task total
  6.6s, load-event 7.6s, full page scroll reached bottom; up-scroll median
  17ms. Home initial JS now gsap(deferred)+core only; three.js idle-loaded.
- Download page: setup heading "Set up PrintSmart at your counter"
  (hi/te plain), 3 setup steps + SmartScreen cards + checklist uninterrupted;
  promo film moved below checklist as separate "Watch the film" block
  (eyebrow Film dekho/Watch the film, poster title "The PrintSmart film",
  chapters kept), no longer labelled guide. Nav Setup Guide -> #setup steps.
- QA: qa-perf-home-light/dark-1366, qa-perf-home-light-390, qa-perf-cscroll-1366
  (flat), qa-perf-pricing-1366 (5 plans), toast visible, hero journey notes
  cycle, qa-perf-download-setup/film-1366+390, 0 overflow, 0 console errors.
- Backup: backup-before-perf-scroll-2026-12-17/. Deployed production
  48e3fdd9-e163-4e0d-a5c2-08e850a59d71 (75 files, asset-upload flow).
  Live verified: home/download 200, zero lenis/ScrollTrigger/backdrop-filter
  in live HTML, setup heading + Film dekho present, ink-amber.css?v=ia5 200.

## Chai heading + clickable Approve demo (17 Dec 2026 ~11:35 IST, Shiv)
- Pricing H2 logic fixed (free trial costs nothing; 149/30=4.97≈₹5/day):
  EN "Free trial first — it costs you nothing. Not even a cup of tea."
  HI "पहले फ्री ट्रायल — इसका कोई खर्च नहीं। एक चाय जितना भी नहीं।"
  TE "ముందు ఉచిత ట్రయల్ — దీనికి ఖర్చే లేదు. ఒక చాయ్ అంత కూడా కాదు."
  New priceLead key EN/HI/TE: ₹149/month ≈₹5/day + "Fully trustworthy:
  try it on your real counter before you pay a rupee." No new trial terms.
  Stat line: "Starting price after the free trial — about ₹5 a day."
  No other chai/free-trial logic errors found (grep clean).
- Counter screen demo now interactive: real <button> "✓ Approve & Print #014",
  amber bg + ink text (readable dark+light; was white-on-orange washed out).
  Click: Ready -> Printing… (1.4s progress bar) -> Printed ✓, next token
  Ready, Khata ₹1,240 -> ₹1,264 (+24) -> ₹1,284 (+20) -> ₹1,364 (+80),
  then "Queue clear ✓ — Demo again" resets. Keyboard focusable, aria-live
  announcements, reduced-motion = 60ms, mobile keeps Status column
  (Pages hidden ≤640px), no layout shift. Note: "Try it — tap Approve &
  Print. Product-flow visual — your real counter screen, simplified."
- English-only word replacements were started then REVERTED same session
  (Shiv: "Leave it how it is") — Khata etc. unchanged everywhere.
- Cache-bust ink-amber.css?v=ia6, core.js?v=ia4.
- QA headless Chromium 1366: dark+light click-through all 3 tokens +
  reset, Khata arithmetic verified, 0 console errors, mobile 390 status
  visible scrollW=390. Captures qa-chai-pricing-1366.png,
  qa-chai-counter-dark-before/printing/after-1366.png,
  qa-chai-counter-light-before-1366.png, qa-chai-counter-mobile-390.png.
- Backup backup-before-chai-approve-2026-12-17/ (site copy).
- Deploy: Pages asset-upload flow (upload-token -> check-missing 8/69 ->
  upload -> upsert-hashes -> manifest+branch master), 75 files,
  production f44bf1e8-91f5-4187-a502-b6000ae81eee. Live verified:
  home 200 + cup-of-tea marker + dashApprove, zero old chai line,
  /download 200, core.js?v=ia4 priceLead x3, ink-amber.css?v=ia6 200.

## Flow animations + Konva demo upgrade (17 Dec 2026 ~12:00 IST, Shiv)
- Work grid ("Queue, QR aur print") static blue/green poster+GIF replaced with
  CSS animated scenes, Ink & Amber ink stage: card1 QR scan-line sweep ->
  Token #014 chip travels into Shop Queue rows -> paper rises "✓ Printed"
  (6s); card2 job card Ready->Printing…->Printed ✓, Approve & Print press +
  glow ring, progress bar, sheet prints (5s); card3 QR poster scan sweep +
  corner brackets + "Token #014 ✓" pop (4.5s). Real QR image kept.
- Demo right card: empty lottie div + duplicate blue/green GIF replaced with
  receipt-printing loop (Token #014 ₹24, UPI ₹0, Free trial ₹149/mo, barcode)
  (5.5s); h3 + counters copy unchanged.
- Konva demo rewritten Ink & Amber (was violet/blue/green): Customer paper
  card + QR mini, Shop Queue ink card with token rows, Printer card with
  amber Approve pill + slot; stations fill frame (no empty right space);
  only PDF draggable (boxes fixed); drop/tap/auto button journey: file flies
  to queue -> token row pops -> Approve pulses x3 -> press -> paper sheet
  rises "✓ Printed", status + progress bar sync, file returns for retry.
  Copy/language unchanged everywhere.
- Perf guardrails: transform/opacity only, IntersectionObserver .is-live
  start/stop off-screen, reduced-motion readable end state, no
  Lenis/ScrollTrigger/backdrop-blur reintroduced. Headless scroll test
  1366: median frame 16.7-33ms warm runs (baseline post-perf-fix 67ms),
  p90 83-100ms, 0 console errors, 0 overflow 1366/390.
- Cache-bust ink-amber.css?v=ia7, demo.js?v=fd1.
- QA captures qa-flowanim-work-light/dark-1366, work-light-390,
  demo-light-1366, demo-dark-journey/printed-1366, demo-light-390
  (exact deployed bytes served locally, mid-animation, inspected).
- Backup backup-before-flow-anim-2026-12-17/ (75 files).
- Deploy: Pages asset-upload flow (source/deploy-pages.py; check-missing
  3/69), production fb04cca5-3f74-4d38-b546-e822d64e0110, 75 files.
  Live verified: home 200 + flow-scene/fs-journey/fs-receipt markers,
  zero print-flow.gif on home, css/demo.js/download 200.

## Setup guide film in Setup Guide section (17 Dec 2026, Shiv go-ahead)
- Code-rendered guide film (guide-film/, no AI imagery) placed at top of
  /download #setup under "Set up PrintSmart at your counter", before the
  3 steps. Landscape 16/9 player, poster, preload=none, native controls,
  playsinline. Assets: printsmart-setup-guide-en.mp4 (60.7s, 2.86MB),
  -hi.mp4 (82.9s, 3.28MB), posters en/hi in site/assets/.
- Language switch: HI = Hindi film/poster/chapters (seeks 0/7/19/29/40/51/
  62/73), EN/TE = English film (seeks 0/6/15/22/29/37/45/54, from
  guide-film/work/timeline*.json). 8 chapter chips seek+play, caption line
  per chapter/language. i18n keys guideFilm* EN/HI/TE in app.js.
- Promo film block below checklist unchanged, still separate "Watch the
  film" (guideVideo). Nothing removed.
- Cache-bust download ink-amber.css?v=ia8, app.js?v=ia6.
- QA captures qa-guidefilm-download-1366/390/dark-1366.png (exact deployed
  bytes served locally, Hindi default, poster+chips readable, no overflow;
  dark via temp theme-forced copy, deleted before deploy).
- Backup backup-before-guide-film-2026-12-17/ (site copy).
- Deploy: Pages asset-upload flow (source/deploy-pages.py, missing 7/73),
  production 71e3cf9f-05da-40e8-b771-a14823b57d5f, 79 files. Live verified:
  /download 200 + setupGuideVideo marker, both mp4s + both posters 200
  (full sizes match), app.js?v=ia6 + ink-amber.css?v=ia8 200, home 200.

## Mobile demo + nav fix (17 Dec 2026, Shiv phone screenshots)
- Konva demo on phones: stations were squeezed into ~70px columns, words
  breaking mid-letter. demo.js now stacks Customer -> Shop Queue -> Printer
  vertically full-width when holder <460px (arrows down, queue rows with
  Ready/In queue right-aligned, Approve pill left + printer slot/sheet right
  so Printed card covers nothing, PDF home above Customer). Holder height
  612px <=640px. Drag/tap/auto journey verified end-to-end 360/390 dark+light
  (status reaches "Print ready"). Desktop holder ~516px stays 3-across.
- Mobile nav: root cause actions clustered by logo (nav-links hidden +
  margin-left:0 rule) and translucent bar showing page text through.
  Topbar + panel now solid (#FFFDF8 light / #161615 dark, subpage header
  solid dark), actions right-aligned <=1180px, compact language pill,
  logo small hidden <=480px, menu 44px. Menu open verified (links + theme
  + WhatsApp CTA, solid panel). No overlap 360/390 (menu right edge
  352/380), scrollW = viewport, hero chips/token/QR + flow cards checked
  360/390 dark+light, no squeezing found.
- Cache-bust ink-amber.css?v=ia9 (all pages), demo.js?v=fd2.
- QA captures qa-mobnav-after-{hero,navscrolled,menuopen,demo,demo-printed,
  flow}-{390,360}-{dark,light}.png + desktop-hero/demo-{light,dark}
  (exact deployed bytes served locally, inspected).
- Backup backup-before-mobile-nav-demo-2026-12-17/ (site copy).
- Deploy: Pages asset-upload flow (source/deploy-pages.py, missing 7/73),
  production db2ee0f9-78ba-4568-bca0-fb4f19ed1753, 79 files. Live verified:
  home/download/ink-amber.css?v=ia9/demo.js?v=fd2 200, markers present.
