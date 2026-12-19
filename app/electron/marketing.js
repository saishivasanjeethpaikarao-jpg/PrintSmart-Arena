// PrintSmart Arena — Ink & Amber Editorial Marketing Kit
// Generates authentic, print-ready shop creatives (SVG & HTML) from real shop data.
// PARKED (audit 2026-12-19): not required by any IPC handler or UI yet, and excluded
// from the installer build in app/package.json ("!electron/marketing.js"). Wire it
// into Poster Studio (main.js/preload.js/renderer + tests) before removing the exclusion.
// HI/TE copy below must be quality-checked by a human before shipping (owner rule).
'use strict';

const INK = '#0B0F14';
const INK_SOFT = '#161D26';
const PAPER = '#FFF8EE';
const PAPER_ALT = '#F4E8D6';
const AMBER = '#FF8A00';
const AMBER_DEEP = '#E85D04';
const MUTED_ON_DARK = '#B8B0A4';
const MUTED_ON_LIGHT = '#5A5248';
const FONT_SANS = "'Segoe UI', 'Noto Sans', 'Noto Sans Devanagari', 'Noto Sans Telugu', system-ui, sans-serif";
const FONT_MONO = "'Cascadia Mono', Consolas, 'Courier New', monospace";

const MARKETING_TEMPLATES = Object.freeze([
  Object.freeze({
    id: 'status-rates',
    label: 'Status Rate Card',
    subtitle: 'WhatsApp & Instagram Status (9:16)',
    width: 1080,
    height: 1920,
    pageSize: 'A4',
  }),
  Object.freeze({
    id: 'standee-counter',
    label: 'Counter Standee',
    subtitle: 'A4 Shop Counter Display',
    width: 794,
    height: 1123,
    pageSize: 'A4',
  }),
  Object.freeze({
    id: 'exam-rush',
    label: 'Exam Rush Notice',
    subtitle: 'Fast Queue & Rates Poster',
    width: 1080,
    height: 1350,
    pageSize: 'A4',
  }),
  Object.freeze({
    id: 'upi-desk',
    label: 'UPI & Scan Desk Card',
    subtitle: 'Square Counter Desk Card',
    width: 1080,
    height: 1080,
    pageSize: 'A5',
  }),
]);

const COPY = Object.freeze({
  en: {
    statusRatesKicker: 'PRINT & XEROX RATES',
    statusRatesHeadline: 'Send Files. Pick Up Prints.',
    standeeKicker: 'SCAN TO PRINT',
    standeeHeadline: 'No WhatsApp Needed',
    examKicker: 'EXAM & NOTES DESK',
    examHeadline: 'Fast Print Queue Ready',
    upiKicker: 'SCAN & PAY',
    upiHeadline: 'Direct Counter UPI',
    bwLabel: 'B/W Print',
    colLabel: 'Colour Print',
    perPage: '/page',
    scanLabel: 'Scan QR to upload PDF or photo',
    upiLabel: 'UPI Accepted',
    upiApps: 'All UPI Apps · Cash at Counter',
    steps: ['1. Scan QR', '2. Upload File', '3. Collect Print'],
    examBullets: [
      'PDF, Notes & Assignments',
      'A4 B/W & Colour Printing',
      'Token Queue — Zero Number Sharing',
    ],
  },
  hi: {
    statusRatesKicker: 'PRINT AUR XEROX RATES',
    statusRatesHeadline: 'File Bhejo. Print Le Lo.',
    standeeKicker: 'SCAN KARKE PRINT BHEJO',
    standeeHeadline: 'WhatsApp Ki Zaroorat Nahi',
    examKicker: 'EXAM NOTES EXPRESS',
    examHeadline: 'Tez Print Queue Taiyaar',
    upiKicker: 'SCAN & PAY',
    upiHeadline: 'Seedha Dukaan UPI',
    bwLabel: 'B/W Print',
    colLabel: 'Colour Print',
    perPage: '/page',
    scanLabel: 'PDF ya photo bhejne ke liye QR scan karo',
    upiLabel: 'UPI Chalta Hai',
    upiApps: 'Sabhi UPI Apps · Counter Cash',
    steps: ['1. QR Scan', '2. File Upload', '3. Print Le Lo'],
    examBullets: [
      'PDF, Notes aur Assignments',
      'A4 B/W aur Colour Print',
      'Token Queue — Number Private',
    ],
  },
  te: {
    statusRatesKicker: 'ప్రింట్ & జిరాక్స్ ధరలు',
    statusRatesHeadline: 'ఫైల్ పంపండి. ప్రింట్ తీసుకోండి.',
    standeeKicker: 'స్కాన్ చేసి ప్రింట్ పంపండి',
    standeeHeadline: 'WhatsApp అవసరం లేదు',
    examKicker: 'ఎగ్జామ్ నోట్స్ డెస్క్',
    examHeadline: 'వేగవంతమైన ప్రింట్ క్యూ',
    upiKicker: 'స్కాన్ & పే',
    upiHeadline: 'డైరెక్ట్ కౌంటర్ UPI',
    bwLabel: 'B/W ప్రింట్',
    colLabel: 'కలర్ ప్రింట్',
    perPage: '/పేజీ',
    scanLabel: 'PDF లేదా ఫోటో పంపడానికి QR స్కాన్ చేయండి',
    upiLabel: 'UPI చెల్లింపు',
    upiApps: 'అన్ని UPI యాప్‌లు · కౌంటర్ క్యాష్',
    steps: ['1. QR స్కాన్', '2. ఫైల్ అప్‌లోడ్', '3. ప్రింట్ తీసుకోండి'],
    examBullets: [
      'PDF, నోట్స్ & అసైన్‌మెంట్స్',
      'A4 B/W & కలర్ ప్రింటింగ్',
      'టోకెన్ క్యూ — నంబర్ ప్రైవసీ',
    ],
  },
  bilingual: {
    statusRatesKicker: 'PRINT RATES · प्रिंट रेट',
    statusRatesHeadline: 'Send Files. Pick Up Prints.',
    standeeKicker: 'SCAN TO PRINT · स्कैन करें',
    standeeHeadline: 'No WhatsApp Needed',
    examKicker: 'EXAM & NOTES DESK',
    examHeadline: 'Fast Print Queue Ready',
    upiKicker: 'SCAN & PAY · UPI',
    upiHeadline: 'Direct Counter UPI',
    bwLabel: 'B/W Print',
    colLabel: 'Colour Print',
    perPage: '/page',
    scanLabel: 'Scan QR to upload PDF/Photo · QR स्कैन करें',
    upiLabel: 'UPI Accepted',
    upiApps: 'All UPI Apps · Cash at Counter',
    steps: ['1. Scan QR', '2. Upload File', '3. Collect Print'],
    examBullets: [
      'PDF, Notes & Assignments',
      'A4 B/W & Colour Printing',
      'Token Queue — Number Private',
    ],
  },
});

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

function getMarketingTemplateSpec(templateId) {
  const id = String(templateId || '').trim().toLowerCase();
  return MARKETING_TEMPLATES.find((t) => t.id === id) || MARKETING_TEMPLATES[0];
}

function fmtRate(v, fallback = 0) {
  const n = Number(v);
  const safe = Number.isFinite(n) && n >= 0 ? n : fallback;
  return Number.isInteger(safe) ? String(safe) : safe.toFixed(2).replace(/\.00$/, '');
}

function wrapLines(text, maxChars = 22, maxLines = 2) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const words = clean.split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) {
      cur = w.length > maxChars ? w.slice(0, maxChars - 1) + '…' : w;
    } else if (cur.length + 1 + w.length <= maxChars) {
      cur += ' ' + w;
    } else {
      lines.push(cur);
      if (lines.length >= maxLines) break;
      cur = w.length > maxChars ? w.slice(0, maxChars - 1) + '…' : w;
    }
  }
  if (lines.length < maxLines && cur) lines.push(cur);
  return lines.slice(0, maxLines);
}

function renderMultiline(lines, x, startY, lineHeight, attrs = '') {
  return lines
    .map((ln, i) => `<text x="${x}" y="${startY + i * lineHeight}" ${attrs}>${esc(ln)}</text>`)
    .join('\n');
}

function renderQrBlock({ qrDataUrl, x, y, size, pad = 18, bg = '#FFFFFF', border = INK, borderWidth = 3, rx = 24 }) {
  const inner = size - pad * 2;
  const isValidQr = typeof qrDataUrl === 'string' && qrDataUrl.startsWith('data:image/');
  const qrImg = isValidQr
    ? `<image href="${esc(qrDataUrl)}" x="${x + pad}" y="${y + pad}" width="${inner}" height="${inner}" preserveAspectRatio="xMidYMid meet"/>`
    : `<rect x="${x + pad}" y="${y + pad}" width="${inner}" height="${inner}" rx="12" fill="${PAPER_ALT}" stroke="${MUTED_ON_LIGHT}" stroke-width="2" stroke-dasharray="10 8"/>
       <text x="${x + size / 2}" y="${y + size / 2 + 10}" text-anchor="middle" font-family="${FONT_MONO}" font-size="28" font-weight="700" fill="${INK}">QR CODE</text>`;
  return `
    <rect x="${x}" y="${y}" width="${size}" height="${size}" rx="${rx}" fill="${bg}" stroke="${border}" stroke-width="${borderWidth}"/>
    ${qrImg}
  `;
}

function renderArenaMark({ x, y, anchor = 'middle', darkBg = true, scale = 1 }) {
  const textCol = darkBg ? MUTED_ON_DARK : MUTED_ON_LIGHT;
  const badgeStroke = darkBg ? AMBER : AMBER_DEEP;
  const fontSize = Math.round(20 * scale);
  const offset = anchor === 'start' ? 0 : anchor === 'end' ? -280 * scale : -140 * scale;
  return `
    <g transform="translate(${x + offset}, ${y})">
      <rect x="0" y="${-18 * scale}" width="${24 * scale}" height="${24 * scale}" rx="${6 * scale}" fill="${badgeStroke}" fill-opacity="0.16" stroke="${badgeStroke}" stroke-width="1.8"/>
      <path d="M${12 * scale} ${-13 * scale} L${6.5 * scale} ${1 * scale} h${2.8 * scale} l${1.1 * scale} ${-2.8 * scale} h${3.2 * scale} l${1.1 * scale} ${2.8 * scale} h${2.8 * scale} Z" fill="${badgeStroke}"/>
      <text x="${34 * scale}" y="0" font-family="${FONT_SANS}" font-size="${fontSize}" font-weight="600" letter-spacing="0.4" fill="${textCol}">PrintSmart Arena · print.arenaai.in</text>
    </g>
  `;
}

function normalizeOpts(opts = {}) {
  const spec = getMarketingTemplateSpec(opts.template);
  const langKey = ['en', 'hi', 'te', 'bilingual'].includes(String(opts.lang || '').toLowerCase())
    ? String(opts.lang).toLowerCase()
    : 'en';
  const c = COPY[langKey];
  const shopName = String(opts.shopName || '').trim() || 'My Print Shop';
  const bwRate = fmtRate(opts.bwRate ?? opts.bw, 2);
  const colourRate = fmtRate(opts.colourRate ?? opts.colour, 10);
  const upiId = String(opts.upiId || '').trim();
  const phone = String(opts.phone || '').trim();
  const qrDataUrl = typeof opts.qrDataUrl === 'string' ? opts.qrDataUrl.trim() : '';
  const customHeadline = String(opts.headline || '').trim();
  return { spec, langKey, c, shopName, bwRate, colourRate, upiId, phone, qrDataUrl, customHeadline };
}

function buildStatusRatesSvg(ctx) {
  const { spec, c, shopName, bwRate, colourRate, upiId, phone, qrDataUrl, customHeadline } = ctx;
  const W = spec.width;
  const H = spec.height;
  const headline = customHeadline || c.statusRatesHeadline;
  const shopLines = wrapLines(shopName, 22, 2);
  const headLines = wrapLines(headline, 22, 2);
  const qrSize = 440;
  const qrX = (W - qrSize) / 2;
  const qrY = 1020;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <defs>
    <linearGradient id="amberGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${AMBER}"/>
      <stop offset="100%" stop-color="${AMBER_DEEP}"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="${INK}"/>
  <rect x="0" y="0" width="${W}" height="18" fill="url(#amberGrad)"/>
  <rect x="48" y="48" width="${W - 96}" height="${H - 96}" rx="36" fill="none" stroke="${AMBER}" stroke-opacity="0.24" stroke-width="2"/>

  <!-- Kicker -->
  <rect x="88" y="106" width="380" height="52" rx="26" fill="${AMBER}" fill-opacity="0.16" stroke="${AMBER}" stroke-width="2"/>
  <text x="278" y="140" text-anchor="middle" font-family="${FONT_SANS}" font-size="22" font-weight="800" letter-spacing="2.2" fill="${AMBER}">${esc(c.statusRatesKicker)}</text>
  ${phone ? `<text x="${W - 88}" y="140" text-anchor="end" font-family="${FONT_MONO}" font-size="26" font-weight="700" fill="${PAPER}">${esc(phone)}</text>` : ''}

  <!-- Shop Name & Headline -->
  ${renderMultiline(shopLines, 88, 250, 74, `font-family="${FONT_SANS}" font-size="64" font-weight="900" fill="${PAPER}"`)}
  ${renderMultiline(headLines, 88, 250 + shopLines.length * 76 + 24, 62, `font-family="${FONT_SANS}" font-size="50" font-weight="700" fill="${AMBER}"`)}

  <!-- Rate Cards -->
  <rect x="88" y="560" width="434" height="330" rx="28" fill="${PAPER}"/>
  <text x="128" y="624" font-family="${FONT_SANS}" font-size="28" font-weight="800" fill="${MUTED_ON_LIGHT}">${esc(c.bwLabel)}</text>
  <text x="128" y="768" font-family="${FONT_SANS}" font-size="112" font-weight="900" fill="${INK}">₹${esc(bwRate)}</text>
  <text x="128" y="832" font-family="${FONT_SANS}" font-size="28" font-weight="700" fill="${MUTED_ON_LIGHT}">A4 ${esc(c.perPage)}</text>

  <rect x="558" y="560" width="434" height="330" rx="28" fill="url(#amberGrad)"/>
  <text x="598" y="624" font-family="${FONT_SANS}" font-size="28" font-weight="800" fill="${INK}">${esc(c.colLabel)}</text>
  <text x="598" y="768" font-family="${FONT_SANS}" font-size="112" font-weight="900" fill="${INK}">₹${esc(colourRate)}</text>
  <text x="598" y="832" font-family="${FONT_SANS}" font-size="28" font-weight="700" fill="${INK}">A4 ${esc(c.perPage)}</text>

  <!-- QR Stage -->
  <rect x="88" y="948" width="${W - 176}" height="760" rx="36" fill="${INK_SOFT}" stroke="${AMBER}" stroke-opacity="0.35" stroke-width="2"/>
  ${renderQrBlock({ qrDataUrl, x: qrX, y: qrY, size: qrSize, pad: 24, bg: '#FFFFFF', border: AMBER, borderWidth: 4, rx: 28 })}
  <text x="${W / 2}" y="1534" text-anchor="middle" font-family="${FONT_SANS}" font-size="32" font-weight="800" fill="${PAPER}">${esc(c.scanLabel)}</text>
  <rect x="180" y="1576" width="${W - 360}" height="76" rx="18" fill="${INK}" stroke="${AMBER}" stroke-opacity="0.4" stroke-width="1.5"/>
  <text x="${W / 2}" y="1624" text-anchor="middle" font-family="${upiId ? FONT_MONO : FONT_SANS}" font-size="26" font-weight="700" fill="${AMBER}">${esc(upiId ? `UPI: ${upiId}` : c.upiApps)}</text>

  ${renderArenaMark({ x: W / 2, y: 1814, anchor: 'middle', darkBg: true, scale: 1.15 })}
</svg>`;
}

function buildStandeeCounterSvg(ctx) {
  const { spec, c, shopName, bwRate, colourRate, upiId, phone, qrDataUrl, customHeadline } = ctx;
  const W = spec.width;
  const H = spec.height;
  const headline = customHeadline || c.standeeHeadline;
  const shopLines = wrapLines(shopName, 24, 2);
  const qrSize = 370;
  const qrX = (W - qrSize) / 2;
  const qrY = 330;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="${PAPER}"/>
  <!-- Ink Masthead -->
  <rect x="0" y="0" width="${W}" height="252" fill="${INK}"/>
  <rect x="0" y="252" width="${W}" height="10" fill="${AMBER}"/>
  <rect x="44" y="34" width="240" height="34" rx="17" fill="${AMBER}"/>
  <text x="164" y="57" text-anchor="middle" font-family="${FONT_SANS}" font-size="16" font-weight="900" letter-spacing="1.8" fill="${INK}">${esc(c.standeeKicker)}</text>
  ${phone ? `<text x="${W - 44}" y="58" text-anchor="end" font-family="${FONT_MONO}" font-size="18" font-weight="700" fill="${PAPER}">${esc(phone)}</text>` : ''}
  ${renderMultiline(shopLines, 44, 118, 46, `font-family="${FONT_SANS}" font-size="40" font-weight="900" fill="${PAPER}"`)}
  <text x="44" y="${120 + shopLines.length * 46 + 12}" font-family="${FONT_SANS}" font-size="24" font-weight="700" fill="${AMBER}">${esc(headline)}</text>

  <!-- Corner Framing & QR -->
  <path d="M${qrX - 18} ${qrY + 28} V${qrY - 18} H${qrX + 28}" fill="none" stroke="${AMBER_DEEP}" stroke-width="6" stroke-linecap="round"/>
  <path d="M${qrX + qrSize - 28} ${qrY - 18} H${qrX + qrSize + 18} V${qrY + 28}" fill="none" stroke="${AMBER_DEEP}" stroke-width="6" stroke-linecap="round"/>
  <path d="M${qrX - 18} ${qrY + qrSize - 28} V${qrY + qrSize + 18} H${qrX + 28}" fill="none" stroke="${AMBER_DEEP}" stroke-width="6" stroke-linecap="round"/>
  <path d="M${qrX + qrSize - 28} ${qrY + qrSize + 18} H${qrX + qrSize + 18} V${qrY + qrSize - 28}" fill="none" stroke="${AMBER_DEEP}" stroke-width="6" stroke-linecap="round"/>
  ${renderQrBlock({ qrDataUrl, x: qrX, y: qrY, size: qrSize, pad: 18, bg: '#FFFFFF', border: INK, borderWidth: 3, rx: 22 })}

  <text x="${W / 2}" y="756" text-anchor="middle" font-family="${FONT_SANS}" font-size="22" font-weight="800" fill="${INK}">${esc(c.scanLabel)}</text>

  <!-- 3 Steps Strip -->
  <rect x="44" y="794" width="${W - 88}" height="74" rx="16" fill="${PAPER_ALT}" stroke="${INK}" stroke-opacity="0.14" stroke-width="1.5"/>
  <text x="166" y="838" text-anchor="middle" font-family="${FONT_SANS}" font-size="18" font-weight="800" fill="${INK}">${esc(c.steps[0])}</text>
  <text x="397" y="838" text-anchor="middle" font-family="${FONT_SANS}" font-size="18" font-weight="800" fill="${INK}">${esc(c.steps[1])}</text>
  <text x="628" y="838" text-anchor="middle" font-family="${FONT_SANS}" font-size="18" font-weight="800" fill="${AMBER_DEEP}">${esc(c.steps[2])}</text>

  <!-- Rates & UPI Bar -->
  <rect x="44" y="892" width="342" height="114" rx="18" fill="${INK}"/>
  <text x="70" y="932" font-family="${FONT_SANS}" font-size="16" font-weight="700" fill="${MUTED_ON_DARK}">${esc(c.bwLabel)}  ·  ${esc(c.colLabel)}</text>
  <text x="70" y="982" font-family="${FONT_SANS}" font-size="34" font-weight="900" fill="${PAPER}">₹${esc(bwRate)}  <tspan fill="${AMBER}">/</tspan>  ₹${esc(colourRate)}<tspan font-size="16" font-weight="600" fill="${MUTED_ON_DARK}"> ${esc(c.perPage)}</tspan></text>

  <rect x="408" y="892" width="342" height="114" rx="18" fill="#FFFFFF" stroke="${INK}" stroke-width="2"/>
  <text x="434" y="932" font-family="${FONT_SANS}" font-size="16" font-weight="800" fill="${AMBER_DEEP}">${esc(c.upiLabel)}</text>
  <text x="434" y="980" font-family="${upiId ? FONT_MONO : FONT_SANS}" font-size="${upiId ? 20 : 18}" font-weight="700" fill="${INK}">${esc(upiId || c.upiApps)}</text>

  ${renderArenaMark({ x: W / 2, y: 1072, anchor: 'middle', darkBg: false, scale: 0.85 })}
</svg>`;
}

function buildExamRushSvg(ctx) {
  const { spec, c, shopName, bwRate, colourRate, upiId, phone, qrDataUrl, customHeadline } = ctx;
  const W = spec.width;
  const H = spec.height;
  const headline = customHeadline || c.examHeadline;
  const shopLines = wrapLines(shopName, 24, 2);
  const headLines = wrapLines(headline, 24, 2);
  const qrSize = 340;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="${INK}"/>
  <!-- Bold Amber Top Banner -->
  <rect x="0" y="0" width="${W}" height="128" fill="${AMBER}"/>
  <text x="64" y="78" font-family="${FONT_SANS}" font-size="40" font-weight="900" letter-spacing="2.4" fill="${INK}">${esc(c.examKicker)}</text>
  ${phone ? `<text x="${W - 64}" y="76" text-anchor="end" font-family="${FONT_MONO}" font-size="28" font-weight="800" fill="${INK}">${esc(phone)}</text>` : ''}

  <!-- Editorial Headline -->
  ${renderMultiline(shopLines, 64, 224, 64, `font-family="${FONT_SANS}" font-size="54" font-weight="900" fill="${PAPER}"`)}
  ${renderMultiline(headLines, 64, 224 + shopLines.length * 64 + 16, 52, `font-family="${FONT_SANS}" font-size="42" font-weight="800" fill="${AMBER}"`)}

  <!-- Warm Paper Main Card -->
  <rect x="64" y="454" width="${W - 128}" height="748" rx="32" fill="${PAPER}"/>

  <!-- Left Column: Bullets + Rates -->
  <text x="112" y="534" font-family="${FONT_SANS}" font-size="28" font-weight="800" fill="${INK}">1. ${esc(c.examBullets[0])}</text>
  <text x="112" y="592" font-family="${FONT_SANS}" font-size="28" font-weight="800" fill="${INK}">2. ${esc(c.examBullets[1])}</text>
  <text x="112" y="650" font-family="${FONT_SANS}" font-size="28" font-weight="800" fill="${AMBER_DEEP}">3. ${esc(c.examBullets[2])}</text>

  <line x1="112" y1="704" x2="544" y2="704" stroke="${INK}" stroke-opacity="0.16" stroke-width="2"/>

  <rect x="112" y="740" width="206" height="190" rx="22" fill="${INK}"/>
  <text x="136" y="786" font-family="${FONT_SANS}" font-size="22" font-weight="700" fill="${MUTED_ON_DARK}">${esc(c.bwLabel)}</text>
  <text x="136" y="876" font-family="${FONT_SANS}" font-size="68" font-weight="900" fill="${PAPER}">₹${esc(bwRate)}</text>
  <text x="136" y="908" font-family="${FONT_SANS}" font-size="18" font-weight="600" fill="${MUTED_ON_DARK}">${esc(c.perPage)}</text>

  <rect x="338" y="740" width="206" height="190" rx="22" fill="${AMBER}"/>
  <text x="362" y="786" font-family="${FONT_SANS}" font-size="22" font-weight="800" fill="${INK}">${esc(c.colLabel)}</text>
  <text x="362" y="876" font-family="${FONT_SANS}" font-size="68" font-weight="900" fill="${INK}">₹${esc(colourRate)}</text>
  <text x="362" y="908" font-family="${FONT_SANS}" font-size="18" font-weight="700" fill="${INK}">${esc(c.perPage)}</text>

  <rect x="112" y="968" width="432" height="110" rx="20" fill="${PAPER_ALT}" stroke="${INK}" stroke-opacity="0.18" stroke-width="1.5"/>
  <text x="136" y="1010" font-family="${FONT_SANS}" font-size="20" font-weight="800" fill="${AMBER_DEEP}">${esc(c.upiLabel)}</text>
  <text x="136" y="1050" font-family="${upiId ? FONT_MONO : FONT_SANS}" font-size="${upiId ? 24 : 21}" font-weight="700" fill="${INK}">${esc(upiId || c.upiApps)}</text>

  <!-- Right Column: QR -->
  ${renderQrBlock({ qrDataUrl, x: 610, y: 520, size: qrSize, pad: 18, bg: '#FFFFFF', border: INK, borderWidth: 3, rx: 24 })}
  <text x="${610 + qrSize / 2}" y="914" text-anchor="middle" font-family="${FONT_SANS}" font-size="22" font-weight="800" fill="${INK}">${esc(c.steps[0])}</text>
  <text x="${610 + qrSize / 2}" y="952" text-anchor="middle" font-family="${FONT_SANS}" font-size="18" font-weight="600" fill="${MUTED_ON_LIGHT}">${esc(c.scanLabel)}</text>

  ${renderArenaMark({ x: W / 2, y: 1274, anchor: 'middle', darkBg: true, scale: 1.05 })}
</svg>`;
}

function buildUpiDeskSvg(ctx) {
  const { spec, c, shopName, bwRate, colourRate, upiId, phone, qrDataUrl, customHeadline } = ctx;
  const W = spec.width;
  const H = spec.height;
  const headline = customHeadline || c.upiHeadline;
  const shopLines = wrapLines(shopName, 18, 2);
  const qrSize = 420;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="${PAPER}"/>
  <!-- Left Ink Editorial Column -->
  <rect x="0" y="0" width="470" height="${H}" fill="${INK}"/>
  <rect x="470" y="0" width="12" height="${H}" fill="${AMBER}"/>

  <rect x="48" y="64" width="220" height="40" rx="20" fill="${AMBER}"/>
  <text x="158" y="91" text-anchor="middle" font-family="${FONT_SANS}" font-size="18" font-weight="900" letter-spacing="1.8" fill="${INK}">${esc(c.upiKicker)}</text>

  ${renderMultiline(shopLines, 48, 186, 56, `font-family="${FONT_SANS}" font-size="46" font-weight="900" fill="${PAPER}"`)}
  <text x="48" y="${186 + shopLines.length * 56 + 18}" font-family="${FONT_SANS}" font-size="28" font-weight="700" fill="${AMBER}">${esc(headline)}</text>

  <!-- Rates Stack -->
  <rect x="48" y="470" width="374" height="128" rx="20" fill="${INK_SOFT}" stroke="${PAPER}" stroke-opacity="0.16" stroke-width="1.5"/>
  <text x="74" y="516" font-family="${FONT_SANS}" font-size="20" font-weight="700" fill="${MUTED_ON_DARK}">${esc(c.bwLabel)}</text>
  <text x="74" y="574" font-family="${FONT_SANS}" font-size="48" font-weight="900" fill="${PAPER}">₹${esc(bwRate)}<tspan font-size="20" font-weight="600" fill="${MUTED_ON_DARK}"> ${esc(c.perPage)}</tspan></text>

  <rect x="48" y="622" width="374" height="128" rx="20" fill="${INK_SOFT}" stroke="${AMBER}" stroke-opacity="0.45" stroke-width="2"/>
  <text x="74" y="668" font-family="${FONT_SANS}" font-size="20" font-weight="700" fill="${AMBER}">${esc(c.colLabel)}</text>
  <text x="74" y="726" font-family="${FONT_SANS}" font-size="48" font-weight="900" fill="${PAPER}">₹${esc(colourRate)}<tspan font-size="20" font-weight="600" fill="${MUTED_ON_DARK}"> ${esc(c.perPage)}</tspan></text>

  ${phone ? `<text x="48" y="838" font-family="${FONT_MONO}" font-size="24" font-weight="700" fill="${PAPER}">${esc(phone)}</text>` : ''}
  <text x="48" y="996" font-family="${FONT_SANS}" font-size="18" font-weight="600" fill="${MUTED_ON_DARK}">PrintSmart Arena · print.arenaai.in</text>

  <!-- Right Warm Paper QR Panel -->
  ${renderQrBlock({ qrDataUrl, x: 564, y: 170, size: qrSize, pad: 22, bg: '#FFFFFF', border: INK, borderWidth: 3.5, rx: 28 })}
  <text x="774" y="656" text-anchor="middle" font-family="${FONT_SANS}" font-size="26" font-weight="900" fill="${INK}">${esc(c.scanLabel)}</text>

  <rect x="544" y="704" width="460" height="110" rx="22" fill="${PAPER_ALT}" stroke="${AMBER_DEEP}" stroke-width="2"/>
  <text x="774" y="746" text-anchor="middle" font-family="${FONT_SANS}" font-size="20" font-weight="800" fill="${AMBER_DEEP}">${esc(c.upiLabel)}</text>
  <text x="774" y="788" text-anchor="middle" font-family="${upiId ? FONT_MONO : FONT_SANS}" font-size="${upiId ? 24 : 20}" font-weight="800" fill="${INK}">${esc(upiId || c.upiApps)}</text>

  ${renderArenaMark({ x: 774, y: 996, anchor: 'middle', darkBg: false, scale: 0.9 })}
</svg>`;
}

function buildMarketingSvg(opts = {}) {
  const ctx = normalizeOpts(opts);
  switch (ctx.spec.id) {
    case 'standee-counter':
      return buildStandeeCounterSvg(ctx);
    case 'exam-rush':
      return buildExamRushSvg(ctx);
    case 'upi-desk':
      return buildUpiDeskSvg(ctx);
    case 'status-rates':
    default:
      return buildStatusRatesSvg(ctx);
  }
}

function buildMarketingHtml(opts = {}) {
  const ctx = normalizeOpts(opts);
  const svg = buildMarketingSvg(opts);
  const bg = ctx.spec.id === 'standee-counter' || ctx.spec.id === 'upi-desk' ? PAPER : INK;
  return `<!doctype html>
<html lang="${esc(ctx.langKey === 'bilingual' ? 'en' : ctx.langKey)}">
<head>
<meta charset="utf-8">
<title>${esc(ctx.shopName)} — ${esc(ctx.spec.label)}</title>
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: ${bg};
  }
  @media screen {
    html, body {
      width: ${ctx.spec.width}px;
      height: ${ctx.spec.height}px;
      overflow: hidden;
    }
    svg {
      display: block;
      width: ${ctx.spec.width}px;
      height: ${ctx.spec.height}px;
    }
  }
  @media print {
    @page { size: ${ctx.spec.pageSize || 'A4'}; margin: 6mm; }
    html, body {
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    svg {
      display: block;
      width: 100%;
      height: 100%;
      max-width: 100%;
      max-height: 100vh;
    }
  }
</style>
</head>
<body>${svg}</body>
</html>`;
}

module.exports = {
  MARKETING_TEMPLATES,
  getMarketingTemplateSpec,
  buildMarketingSvg,
  buildMarketingHtml,
};
