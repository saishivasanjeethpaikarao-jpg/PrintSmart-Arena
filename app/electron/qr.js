// Gen-Z Vector QR Matrix SVG generator for PrintSmart Arena.
// Uses high error correction & crisp quiet zones so every phone camera scans in <0.5s.
'use strict';

const QRCode = require('qrcode');

const QR_STYLES = ['square', 'dots', 'rounded', 'diamond'];
const QR_EYES = ['sharp', 'rounded', 'leaf'];
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function escXml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function normalizeHex(val, fallback) {
  const s = String(val || '').trim();
  return HEX_COLOR_RE.test(s) ? s : fallback;
}

function normalizeBadge(val) {
  const raw = String(val ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .slice(0, 6)
    .trim();
  return raw;
}

function inFinderZone(r, c, size) {
  if (r < 7 && c < 7) return true;
  if (r < 7 && c >= size - 7) return true;
  if (r >= size - 7 && c < 7) return true;
  return false;
}

function roundedRectPath(x, y, w, h, rtl, rtr, rbr, rbl) {
  const f = (n) => Number(n.toFixed(3));
  return [
    `M${f(x + rtl)},${f(y)}`,
    `H${f(x + w - rtr)}`,
    rtr > 0 ? `A${f(rtr)},${f(rtr)} 0 0 1 ${f(x + w)},${f(y + rtr)}` : `L${f(x + w)},${f(y)}`,
    `V${f(y + h - rbr)}`,
    rbr > 0 ? `A${f(rbr)},${f(rbr)} 0 0 1 ${f(x + w - rbr)},${f(y + h)}` : `L${f(x + w)},${f(y + h)}`,
    `H${f(x + rbl)}`,
    rbl > 0 ? `A${f(rbl)},${f(rbl)} 0 0 1 ${f(x)},${f(y + h - rbl)}` : `L${f(x)},${f(y + h)}`,
    `V${f(y + rtl)}`,
    rtl > 0 ? `A${f(rtl)},${f(rtl)} 0 0 1 ${f(x + rtl)},${f(y)}` : `L${f(x)},${f(y)}`,
    'Z',
  ].join('');
}

function renderEye(x, y, eye, color, corner) {
  if (eye === 'rounded') {
    return (
      `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" rx="1.6" ry="1.6" fill="none" stroke="${color}" stroke-width="1"/>` +
      `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="0.9" ry="0.9" fill="${color}"/>`
    );
  }
  if (eye === 'leaf') {
    // Diagonal leaf curve: keep outer QR corners sharper while curving inner/diagonal corners.
    let outerR = [2.1, 0.25, 2.1, 0.25];
    let innerR = [1.05, 0.15, 1.05, 0.15];
    if (corner === 'tl') {
      outerR = [0.25, 2.1, 0.25, 2.1];
      innerR = [0.15, 1.05, 0.15, 1.05];
    }
    const outerD = roundedRectPath(x + 0.5, y + 0.5, 6, 6, outerR[0], outerR[1], outerR[2], outerR[3]);
    const innerD = roundedRectPath(x + 2, y + 2, 3, 3, innerR[0], innerR[1], innerR[2], innerR[3]);
    return (
      `<path d="${outerD}" fill="none" stroke="${color}" stroke-width="1"/>` +
      `<path d="${innerD}" fill="${color}"/>`
    );
  }
  // 'sharp'
  return (
    `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" fill="none" stroke="${color}" stroke-width="1"/>` +
    `<rect x="${x + 2}" y="${y + 2}" width="3" height="3" fill="${color}"/>`
  );
}

function computeBadgeBox(size, badge) {
  if (!badge) return null;
  const center = (size - 1) / 2;
  const halfH = size >= 29 ? 2 : 1;
  const maxHalfW = Math.max(2, Math.floor(size * 0.17));
  const wantedHalfW = badge.length <= 2 ? 2 : badge.length <= 4 ? 3 : 4;
  const halfW = Math.min(wantedHalfW, maxHalfW);
  return {
    r0: center - halfH,
    r1: center + halfH,
    c0: center - halfW,
    c1: center + halfW,
    boxW: halfW * 2 + 1,
    boxH: halfH * 2 + 1,
  };
}

function renderDataModules(qr, size, margin, style, color, badgeBox) {
  const parts = [];
  const isDark = (r, c) => {
    if (inFinderZone(r, c, size)) return false;
    if (badgeBox && r >= badgeBox.r0 && r <= badgeBox.r1 && c >= badgeBox.c0 && c <= badgeBox.c1) return false;
    return !!qr.modules.get(r, c);
  };

  if (style === 'square') {
    for (let r = 0; r < size; r += 1) {
      let c = 0;
      while (c < size) {
        if (!isDark(r, c)) {
          c += 1;
          continue;
        }
        const start = c;
        while (c < size && isDark(r, c)) c += 1;
        const len = c - start;
        parts.push(`<rect x="${margin + start}" y="${margin + r}" width="${len}" height="1"/>`);
      }
    }
    return `<g fill="${color}" shape-rendering="crispEdges">${parts.join('')}</g>`;
  }

  if (style === 'dots') {
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (!isDark(r, c)) continue;
        parts.push(`<circle cx="${margin + c + 0.5}" cy="${margin + r + 0.5}" r="0.41"/>`);
      }
    }
    return `<g fill="${color}">${parts.join('')}</g>`;
  }

  if (style === 'rounded') {
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (!isDark(r, c)) continue;
        parts.push(`<rect x="${margin + c + 0.06}" y="${margin + r + 0.06}" width="0.88" height="0.88" rx="0.28" ry="0.28"/>`);
      }
    }
    return `<g fill="${color}">${parts.join('')}</g>`;
  }

  // 'diamond'
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!isDark(r, c)) continue;
      const cx = margin + c + 0.5;
      const cy = margin + r + 0.5;
      const d = 0.47;
      parts.push(`<polygon points="${cx},${cy - d} ${cx + d},${cy} ${cx},${cy + d} ${cx - d},${cy}"/>`);
    }
  }
  return `<g fill="${color}">${parts.join('')}</g>`;
}

function renderBadge(badge, badgeBox, size, margin, color, bg) {
  if (!badge || !badgeBox) return '';
  const cx = margin + size / 2;
  const cy = margin + size / 2;
  const pillW = Math.max(3, badgeBox.boxW - 0.55);
  const pillH = Math.max(2.1, badgeBox.boxH - 0.65);
  const rx = Number((pillH / 2).toFixed(2));
  const x = Number((cx - pillW / 2).toFixed(3));
  const y = Number((cy - pillH / 2).toFixed(3));
  const fontSize = Number(
    Math.min(pillH * 0.56, (pillW - 1.1) / Math.max(1, badge.length * 0.68)).toFixed(2)
  );
  return (
    `<rect x="${x}" y="${y}" width="${Number(pillW.toFixed(3))}" height="${Number(pillH.toFixed(3))}" rx="${rx}" ry="${rx}" fill="${bg}" stroke="${color}" stroke-width="0.38"/>` +
    `<text x="${cx}" y="${cy}" fill="${color}" font-family="system-ui,-apple-system,'Segoe UI',Arial,sans-serif" font-size="${fontSize}" font-weight="800" letter-spacing="0.06" text-anchor="middle" dominant-baseline="central">${escXml(badge)}</text>`
  );
}

/**
 * Generate a crisp vector SVG string for any QR payload.
 * @param {string} text
 * @param {object} [opts]
 * @param {'square'|'dots'|'rounded'|'diamond'} [opts.style='square']
 * @param {'sharp'|'rounded'|'leaf'} [opts.eye='sharp']
 * @param {string} [opts.color='#0F172A']
 * @param {string} [opts.bg='#FFFFFF']
 * @param {string} [opts.badge=''] 1..6 uppercase characters centered in a cleared island
 * @param {number} [opts.margin=3] quiet zone modules
 * @param {'L'|'M'|'Q'|'H'} [opts.errorCorrectionLevel]
 */
function buildQrSvg(text, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const style = QR_STYLES.includes(o.style) ? o.style : 'square';
  const eye = QR_EYES.includes(o.eye) ? o.eye : 'sharp';
  const color = normalizeHex(o.color, '#0F172A');
  const bg = normalizeHex(o.bg, '#FFFFFF');
  const badge = normalizeBadge(o.badge);
  const margin = Number.isFinite(Number(o.margin)) ? Math.max(2, Math.min(8, Math.round(Number(o.margin)))) : 3;
  const ecl = badge
    ? 'H'
    : ['L', 'M', 'Q', 'H'].includes(o.errorCorrectionLevel)
      ? o.errorCorrectionLevel
      : 'H';

  const payload = String(text ?? '') || ' ';
  const qr = QRCode.create(payload, { errorCorrectionLevel: ecl });
  const size = qr.modules.size;
  const vb = size + margin * 2;
  const badgeBox = computeBadgeBox(size, badge);

  const eyes =
    renderEye(margin, margin, eye, color, 'tl') +
    renderEye(margin + size - 7, margin, eye, color, 'tr') +
    renderEye(margin, margin + size - 7, eye, color, 'bl');

  const modules = renderDataModules(qr, size, margin, style, color, badgeBox);
  const badgeSvg = renderBadge(badge, badgeBox, size, margin, color, bg);

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb} ${vb}" width="512" height="512" role="img" aria-label="QR Code">` +
    `<rect width="${vb}" height="${vb}" fill="${bg}"/>` +
    eyes +
    modules +
    badgeSvg +
    `</svg>`
  );
}

function qrToSvgDataUrl(text, opts = {}) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(buildQrSvg(text, opts));
}

module.exports = {
  QR_STYLES,
  QR_EYES,
  buildQrSvg,
  qrToSvgDataUrl,
};
