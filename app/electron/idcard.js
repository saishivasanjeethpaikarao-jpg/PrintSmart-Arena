// ID Card sheet builder: exact-size ID/CR80 cards (85.6 x 54 mm) on A4 or 4x6 photo paper.
// Images arrive as 300 DPI PNG data URLs (1011 x 638 px per card side) rendered by the
// renderer's canvas studio, so the printed card is exactly 85.6 x 54 mm with no stretching.

const CARD_MM = { w: 85.6, h: 54 };
const CARD_PX = { w: 1011, h: 638 }; // 85.6/54 mm at 300 DPI

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function clampInt(v, min, max) {
  const n = parseInt(v, 10);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function buildIdSheetHtml(o = {}) {
  const layout = o.layout === 'photo4x6' ? 'photo4x6' : 'a4';
  const bleed = o.bleed ? 2 : 0;
  const cutMarks = o.cutMarks !== false;
  const mirrorBack = !!o.mirrorBack;
  const front = String(o.front || '');
  const back = String(o.back || '');
  const isPhoto = layout === 'photo4x6';
  const sets = clampInt(o.sets, 1, isPhoto ? 1 : 4);
  const page = isPhoto ? { w: 101.6, h: 152.4, pad: 4 } : { w: 210, h: 297, pad: 10 };
  const cardW = CARD_MM.w + bleed * 2;
  const cardH = CARD_MM.h + bleed * 2;
  const gap = isPhoto ? 3 : 6;
  const shopName = esc(o.shopName || '');
  const stamp = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

  const rows = [];
  for (let i = 0; i < sets; i++) {
    rows.push(`
    <div class="set">
      <div class="slot${cutMarks ? ' cut' : ''}" style="width:${cardW}mm;height:${cardH}mm"><img src="${front}" alt=""></div>
      ${back ? `<div class="slot back${mirrorBack ? ' mirror' : ''}${cutMarks ? ' cut' : ''}" style="width:${cardW}mm;height:${cardH}mm"><img src="${back}" alt=""></div>` : ''}
    </div>`);
  }

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>ID Card</title>
<style>
  @page { size: ${isPhoto ? `${page.w}mm ${page.h}mm` : 'A4'}; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { width: ${page.w}mm; min-height: ${page.h}mm; background: #FFFFFF; font-family: 'Segoe UI', system-ui, sans-serif; color: #111827; }
  .sheet { width: ${page.w}mm; min-height: ${page.h}mm; padding: ${page.pad}mm; display: flex; flex-direction: column; gap: ${gap}mm; }
  .set { display: flex; ${isPhoto ? 'flex-direction: column;' : ''} gap: ${gap}mm; page-break-inside: avoid; }
  .slot { position: relative; overflow: hidden; background: #FFFFFF; flex: none; }
  .slot img { display: block; width: 100%; height: 100%; object-fit: fill; }
  .slot.cut::after { content: ''; position: absolute; inset: ${bleed}mm; border: 0.2mm dashed #9CA3AF; pointer-events: none; }
  .slot.mirror img { transform: scaleX(-1); }
  .foot { margin-top: auto; display: flex; justify-content: space-between; gap: 4mm; font-size: 7.5pt; color: #6B7280; border-top: 0.2mm solid #E5E7EB; padding-top: 2mm; }
</style>
</head>
<body>
  <div class="sheet">
    ${rows.join('')}
    <div class="foot"><span>${shopName ? `${shopName} · ` : ''}ID copy ${isPhoto ? '4×6' : 'A4'} · ${CARD_MM.w} × ${CARD_MM.h} mm</span><span>${esc(stamp)}</span></div>
  </div>
</body>
</html>`;
}

const PHOTO_SIZES = {
  passport: { w: 35, h: 45, px: { w: 413, h: 531 } },
  stamp: { w: 25, h: 30, px: { w: 295, h: 354 } },
};
const PHOTO_SHEETS = {
  a4: { w: 210, h: 297, pad: 6 },
  photo4x6: { w: 101.6, h: 152.4, pad: 3 },
};
const PHOTO_GAP_MM = 2;
const PHOTO_FOOTER_MM = 6;

function photoGridCapacity({ size = 'passport', sheet = 'a4' } = {}) {
  const s = PHOTO_SIZES[size] || PHOTO_SIZES.passport;
  const sh = PHOTO_SHEETS[sheet] || PHOTO_SHEETS.a4;
  const cols = Math.max(1, Math.floor((sh.w - sh.pad * 2 + PHOTO_GAP_MM) / (s.w + PHOTO_GAP_MM)));
  const rows = Math.max(1, Math.floor((sh.h - sh.pad * 2 - PHOTO_FOOTER_MM + PHOTO_GAP_MM) / (s.h + PHOTO_GAP_MM)));
  return cols * rows;
}

function buildPhotoSheetHtml(o = {}) {
  const size = PHOTO_SIZES[o.size] ? o.size : 'passport';
  const sheet = PHOTO_SHEETS[o.sheet] ? o.sheet : 'a4';
  const s = PHOTO_SIZES[size];
  const sh = PHOTO_SHEETS[sheet];
  const cutMarks = o.cutMarks !== false;
  const photo = String(o.photo || '');
  const cap = photoGridCapacity({ size, sheet });
  const count = Math.max(1, Math.min(cap, parseInt(o.count, 10) || 4));
  const cols = Math.max(1, Math.floor((sh.w - sh.pad * 2 + PHOTO_GAP_MM) / (s.w + PHOTO_GAP_MM)));
  const cells = Array.from({ length: count }, () =>
    `<div class="ph${cutMarks ? ' cut' : ''}" style="width:${s.w}mm;height:${s.h}mm"><img src="${photo}" alt=""></div>`).join('');
  const stamp = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  const label = size === 'passport' ? 'Passport 35×45mm' : 'Stamp 25×30mm';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Photo Sheet</title>
<style>
  @page { size: ${sheet === 'a4' ? 'A4' : '101.6mm 152.4mm'}; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { width: ${sh.w}mm; min-height: ${sh.h}mm; background: #FFFFFF; font-family: 'Segoe UI', system-ui, sans-serif; color: #111827; }
  .sheet { width: ${sh.w}mm; min-height: ${sh.h}mm; padding: ${sh.pad}mm; display: flex; flex-direction: column; gap: 3mm; }
  .grid { display: grid; grid-template-columns: repeat(${cols}, ${s.w}mm); gap: ${PHOTO_GAP_MM}mm; justify-content: center; align-content: start; }
  .ph { position: relative; overflow: hidden; background: #FFFFFF; }
  .ph img { display: block; width: 100%; height: 100%; object-fit: fill; }
  .ph.cut::after { content: ''; position: absolute; inset: 0; border: 0.2mm dashed #9CA3AF; pointer-events: none; }
  .foot { margin-top: auto; display: flex; justify-content: space-between; gap: 4mm; font-size: 7pt; color: #6B7280; border-top: 0.2mm solid #E5E7EB; padding-top: 2mm; }
</style>
</head>
<body>
  <div class="sheet">
    <div class="grid">${cells}</div>
    <div class="foot"><span>${esc(o.shopName || '')}${o.shopName ? ' · ' : ''}${label} · ${count} copies</span><span>${esc(stamp)}</span></div>
  </div>
</body>
</html>`;
}

module.exports = { buildIdSheetHtml, buildPhotoSheetHtml, photoGridCapacity, CARD_MM, CARD_PX, PHOTO_SIZES };
