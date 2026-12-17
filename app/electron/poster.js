// QR Counter Poster Studio: 9 print-ready templates (4 Gen-Z + 5 classic) used identically for preview, print, PNG and PDF.
'use strict';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function isLightHex(hex) {
  const m = /^#([0-9a-fA-F]{6})$/.exec(String(hex || ''));
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.68;
}

const COPY = {
  hi: {
    kicker: 'SCAN KARKE PRINT BHEJO',
    title: 'File bhejo, print le lo',
    steps: ['QR scan karo', 'Files chuno', 'Counter par paisa do', 'Print le lo'],
    scanToPrint: '1. Scan karke file bhejo',
    scanToPay: '2. UPI se paisa bhejo',
    upiTitle: 'Sabhi UPI apps chalenge',
    upiSub: 'PhonePe · GPay · Paytm · BHIM',
    payCounter: 'Counter par cash bhi de sakte ho',
    rates: 'Print Rate',
    bwLabel: 'B/W',
    colLabel: 'Colour',
    perPage: '/page',
    noWa: 'WhatsApp par file bhejne ki zaroorat nahi — number private rehta hai.',
  },
  en: {
    kicker: 'SCAN TO PRINT',
    title: 'Send your files, get prints',
    steps: ['Scan QR code', 'Upload files', 'Pay at counter', 'Collect print'],
    scanToPrint: '1. Scan to upload files',
    scanToPay: '2. Scan to pay via UPI',
    upiTitle: 'All UPI apps accepted',
    upiSub: 'PhonePe · GPay · Paytm · BHIM',
    payCounter: 'Cash payment accepted at counter',
    rates: 'Print Rates',
    bwLabel: 'B/W',
    colLabel: 'Colour',
    perPage: '/page',
    noWa: 'No WhatsApp file sharing needed — your phone number stays private.',
  },
  bilingual: {
    kicker: 'SCAN TO PRINT · स्कैन करके प्रिंट भेजें',
    title: 'Send files, collect print / फाइल भेजें, प्रिंट लें',
    steps: ['Scan QR / QR स्कैन करें', 'Upload PDF/Photo', 'Pay at counter', 'Collect print'],
    scanToPrint: '1. Upload Files / फाइल भेजें',
    scanToPay: '2. Pay UPI / UPI पेमेंट',
    upiTitle: 'All UPI Apps Accepted',
    upiSub: 'PhonePe · GPay · Paytm · BHIM',
    payCounter: 'Cash & UPI accepted at counter',
    rates: 'Rates',
    bwLabel: 'B/W',
    colLabel: 'Colour',
    perPage: '/page',
    noWa: 'No WhatsApp needed — your phone number stays private.',
  },
  te: {
    kicker: 'SCAN TO PRINT · స్కాన్ చేసి ప్రింట్ చేయండి',
    title: 'ఫైల్ పంపండి, ప్రింట్ తీసుకోండి',
    steps: ['QR స్కాన్ చేయండి', 'ఫైల్స్ అప్‌లోడ్ చేయండి', 'కౌంటర్ వద్ద చెల్లించండి', 'ప్రింట్ తీసుకోండి'],
    scanToPrint: '1. ఫైల్ పంపడానికి స్కాన్ చేయండి',
    scanToPay: '2. UPI పేమెంట్ కోసం స్కాన్ చేయండి',
    upiTitle: 'అన్ని UPI యాప్‌లు పనిచేస్తాయి',
    upiSub: 'PhonePe · GPay · Paytm · BHIM',
    payCounter: 'కౌంటర్ వద్ద నగదు లేదా UPI చెల్లించవచ్చు',
    rates: 'ప్రింట్ ధరలు',
    bwLabel: 'B/W',
    colLabel: 'Colour',
    perPage: '/పేజీ',
    noWa: 'WhatsApp లో ఫైల్స్ పంపాల్సిన అవసరం లేదు — మీ ఫోన్ నంబర్ ప్రైవేట్‌గా ఉంటుంది.',
  },
};

const SIZE_SPEC = {
  A4: { w: '210mm', h: '297mm', pad: '13mm', qr: '72mm', upiQr: '28mm', h1: 31, shop: 22, step: 12.5, rate: 13.5, foot: 10.5 },
  A5: { w: '148mm', h: '210mm', pad: '9mm', qr: '50mm', upiQr: '21mm', h1: 22, shop: 16, step: 10.5, rate: 11, foot: 9 },
  A6: { w: '105mm', h: '148mm', pad: '6.5mm', qr: '38mm', upiQr: '16mm', h1: 16.5, shop: 12.5, step: 8.5, rate: 9.5, foot: 7.5 },
};

const TEMPLATES = ['neon', 'brutal', 'campus', 'hologram', 'standee', 'inksaver', 'bold', 'split', 'minimal'];

const ARENA_BADGE_SVG =
  '<svg class="arena-badge" width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
  '<rect x="1" y="1" width="22" height="22" rx="6" fill="currentColor" fill-opacity="0.12" stroke="currentColor" stroke-width="1.8"/>' +
  '<path d="M12 5.5L6.5 18.5h2.7l1.1-2.8h3.4l1.1 2.8h2.7L12 5.5zm0 4.2l1.1 3.2h-2.2L12 9.7z" fill="currentColor"/>' +
  '</svg>';

function renderFooterBrand(showBrand) {
  if (!showBrand) return '';
  return `<div class="vendor-foot">${ARENA_BADGE_SVG}<span>Powered by <b>PrintSmart Arena</b> · arenaai.in · print.arenaai.in</span></div>`;
}

const TAGLINE_PRESETS = [
  { id: 'drop', label: 'Drop PDF, Grab Print', title: 'Drop PDF. Grab Print.' },
  { id: 'nowa', label: 'No WhatsApp Drama', title: 'No WhatsApp. Just Scan & Print.' },
  { id: 'exam', label: 'Exam Notes Express', title: 'Exam Notes Express — Scan & Go!' },
  { id: 'line', label: 'Scan Karo, Line Chhodo', title: 'Scan Karo, Line Chhodo!' },
];

function posterDimensionsPx(size = 'A4') {
  if (size === 'A5') return { width: 559, height: 794, pageSize: 'A5' };
  if (size === 'A6') return { width: 397, height: 559, pageSize: 'A6' };
  return { width: 794, height: 1123, pageSize: 'A4' };
}

function buildNeonPoster({ o, c, sz, size, isCompact, accent, titleText, subText, showRates, showUpi, showBrand, htmlLang }) {
  const qrMm = isCompact ? '33mm' : size === 'A5' ? '45mm' : '64mm';
  const upiMm = isCompact ? '14mm' : size === 'A5' ? '19mm' : '24mm';
  const pad = isCompact ? '5.5mm' : size === 'A5' ? '8mm' : '11mm';
  const lime = '#B8FF00';
  const onAccent = isLightHex(accent) ? '#09090B' : '#FFFFFF';

  const stepsHtml = isCompact
    ? `<div class="neon-steps-compact">${c.steps.map((s, i) => `<span><b>${i + 1}.</b> ${esc(s)}</span>`).join('')}</div>`
    : `<div class="neon-steps">${c.steps.map((s, i) => `<div class="neon-step"><b>0${i + 1}</b><span>${esc(s)}</span></div>`).join('')}</div>`;

  const ratesHtml = showRates
    ? `<div class="neon-rates">
        <span><em>${esc(c.bwLabel)}</em> ₹${esc(o.bw)}${esc(c.perPage)}</span>
        <span class="dot">•</span>
        <span><em>${esc(c.colLabel)}</em> ₹${esc(o.colour)}${esc(c.perPage)}</span>
      </div>`
    : '';

  const upiHtml = showUpi
    ? `<div class="neon-upi">
        <div class="neon-upi-qr"><img src="${o.upiQr}" alt="UPI QR"></div>
        <div class="neon-upi-meta">
          <b>${esc(c.upiTitle)}</b>
          <span>${esc(c.upiSub)}</span>
          ${o.upiId ? `<span class="vpa">${esc(o.upiId)}</span>` : ''}
        </div>
      </div>`
    : `<div class="neon-cash">${esc(c.payCounter)}</div>`;

  const footerBrand = renderFooterBrand(showBrand);

  return `<!doctype html><html lang="${htmlLang}"><head><meta charset="utf-8"><style>
    @page { size: ${sz.w} ${sz.h}; margin: 0; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0; width: ${sz.w}; height: ${sz.h};
      background: #09090B; color: #FAFAFA;
      font-family: 'Segoe UI', 'Nirmala UI', 'Noto Sans Telugu', 'Noto Sans Devanagari', Arial, sans-serif;
      -webkit-print-color-adjust: exact; print-color-adjust: exact; overflow: hidden;
    }
    .sheet {
      width: 100%; height: 100%; padding: ${pad};
      background: radial-gradient(circle at 50% 0%, rgba(184,255,0,0.12), transparent 55%), #09090B;
      display: flex; flex-direction: column;
    }
    .neon-frame {
      flex: 1; width: 100%; height: 100%;
      border: 2px solid ${lime};
      border-radius: ${isCompact ? '12px' : '18px'};
      box-shadow: 0 0 18px rgba(184,255,0,0.22), inset 0 0 0 1px rgba(255,255,255,0.06);
      padding: ${isCompact ? '3.5mm 4mm' : size === 'A5' ? '5.5mm 6mm' : '8mm 9mm'};
      display: flex; flex-direction: column; align-items: center; text-align: center;
      background: linear-gradient(180deg, #111115 0%, #09090B 100%);
    }
    .neon-top {
      width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 6px;
      padding-bottom: ${isCompact ? '2mm' : '3.2mm'};
      border-bottom: 1px solid #27272A;
    }
    .shop-wrap { text-align: left; min-width: 0; }
    .shop-title { font-size: ${Math.max(11, sz.shop - 1)}px; font-weight: 800; letter-spacing: -0.02em; color: #FFFFFF; line-height: 1.15; }
    .shop-sub { font-size: ${Math.max(7.5, sz.foot - 0.5)}px; color: #A1A1AA; font-weight: 600; margin-top: 1px; }
    .sticker-pill {
      flex: none; padding: ${isCompact ? '2px 7px' : '4px 11px'};
      border-radius: 999px; background: ${lime}; color: #09090B;
      font-size: ${Math.max(7.5, sz.foot - 0.5)}px; font-weight: 900; letter-spacing: 0.08em;
      text-transform: uppercase;
    }
    .kicker {
      margin-top: ${isCompact ? '2mm' : size === 'A5' ? '3.5mm' : '5mm'};
      font-size: ${Math.max(7.5, sz.foot - 0.5)}px; font-weight: 800; letter-spacing: 0.16em;
      color: ${lime};
    }
    h1 {
      margin: ${isCompact ? '1mm' : '1.8mm'} 0 0;
      font-size: ${isCompact ? 15 : size === 'A5' ? 20 : 28}px;
      line-height: 1.08; letter-spacing: -0.025em; font-weight: 900; color: #FFFFFF; max-width: 96%;
    }
    .qr-stage {
      position: relative;
      margin: ${isCompact ? '2.5mm' : size === 'A5' ? '4mm' : '5.5mm'} 0 ${isCompact ? '2mm' : '3mm'};
      padding: ${isCompact ? '2mm' : '3.2mm'};
    }
    .brk { position: absolute; width: ${isCompact ? '10px' : '16px'}; height: ${isCompact ? '10px' : '16px'}; border-color: ${lime}; border-style: solid; }
    .brk.tl { top: 0; left: 0; border-width: 2.5px 0 0 2.5px; border-top-left-radius: 4px; }
    .brk.tr { top: 0; right: 0; border-width: 2.5px 2.5px 0 0; border-top-right-radius: 4px; }
    .brk.bl { bottom: 0; left: 0; border-width: 0 0 2.5px 2.5px; border-bottom-left-radius: 4px; }
    .brk.br { bottom: 0; right: 0; border-width: 0 2.5px 2.5px 0; border-bottom-right-radius: 4px; }
    .qr-island {
      background: #FFFFFF;
      padding: ${isCompact ? '2mm' : '3.2mm'};
      border-radius: ${isCompact ? '8px' : '12px'};
      border: 2px solid ${accent};
      box-shadow: 0 0 16px rgba(184,255,0,0.18);
    }
    .qr-island img { display: block; width: ${qrMm}; height: ${qrMm}; }
    .badge-tags {
      display: flex; flex-wrap: wrap; justify-content: center; gap: ${isCompact ? '3px' : '5px'};
      margin-bottom: ${isCompact ? '2mm' : '3.5mm'};
    }
    .badge-tags span {
      padding: ${isCompact ? '1.5px 6px' : '2.5px 9px'};
      border-radius: 999px; font-size: ${Math.max(6.8, sz.foot - 1.5)}px; font-weight: 800;
      letter-spacing: 0.08em; text-transform: uppercase;
      background: #18181B; color: #E4E4E7; border: 1px solid #3F3F46;
    }
    .badge-tags span.hi { background: ${accent}; color: ${onAccent}; border-color: ${accent}; }
    .neon-steps {
      display: grid; grid-template-columns: 1fr 1fr; gap: ${size === 'A5' ? '2mm' : '2.8mm'};
      width: 100%; max-width: 162mm;
    }
    .neon-step {
      display: flex; align-items: center; gap: 7px; text-align: left;
      padding: ${size === 'A5' ? '1.8mm 2.5mm' : '2.4mm 3.2mm'};
      border-radius: 8px; background: #18181B; border: 1px solid #27272A;
      font-size: ${Math.max(9.5, sz.step - 0.5)}px; font-weight: 700; color: #F4F4F5;
    }
    .neon-step b {
      padding: 2px 5px; border-radius: 5px; background: ${lime}; color: #09090B;
      font-size: 0.78em; font-weight: 900; flex: none;
    }
    .neon-steps-compact {
      display: flex; flex-wrap: wrap; justify-content: center; gap: 3px 7px;
      font-size: ${sz.step}px; font-weight: 700; color: #E4E4E7;
    }
    .neon-steps-compact b { color: ${lime}; }
    .neon-rates {
      margin-top: ${isCompact ? '2mm' : '3.5mm'};
      display: inline-flex; align-items: center; gap: 2.5mm;
      padding: ${isCompact ? '1.2mm 3mm' : '1.8mm 4.5mm'};
      border-radius: 999px; background: #18181B; border: 1.5px solid ${lime};
      font-size: ${Math.max(8.5, sz.rate - 0.5)}px; font-weight: 800; color: #FFFFFF;
    }
    .neon-rates em { font-style: normal; color: ${lime}; margin-right: 2px; }
    .neon-rates .dot { color: #71717A; }
    .neon-upi {
      margin-top: ${isCompact ? '2mm' : '3.2mm'};
      display: flex; align-items: center; gap: 2.8mm;
      padding: ${isCompact ? '1.4mm 2.5mm' : '2mm 3.5mm'};
      border-radius: 10px; background: #18181B; border: 1px solid #3F3F46;
    }
    .neon-upi-qr { background: #FFFFFF; padding: 1.2mm; border-radius: 6px; flex: none; }
    .neon-upi-qr img { display: block; width: ${upiMm}; height: ${upiMm}; }
    .neon-upi-meta { text-align: left; display: flex; flex-direction: column; gap: 1px; font-size: ${Math.max(7.5, sz.foot - 0.5)}px; color: #A1A1AA; }
    .neon-upi-meta b { color: #FFFFFF; font-size: ${Math.max(8.5, sz.foot + 0.5)}px; }
    .vpa { font-family: Consolas, monospace; color: ${lime}; font-weight: 700; }
    .neon-cash { margin-top: ${isCompact ? '2mm' : '3mm'}; font-size: ${Math.max(8, sz.foot)}px; font-weight: 700; color: #A1A1AA; }
    .foot { margin-top: auto; padding-top: ${isCompact ? '1.5mm' : '2.5mm'}; font-size: ${Math.max(7, sz.foot - 1)}px; color: #A1A1AA; line-height: 1.35; }
    .vendor-foot { margin-top: 2px; color: #71717A; font-size: ${Math.max(6.8, sz.foot - 1.2)}px; display: inline-flex; align-items: center; justify-content: center; gap: 4px; flex-wrap: wrap; }
    .vendor-foot b { color: #D4D4D8; }
    .vendor-foot .arena-badge { flex: none; display: block; color: ${lime}; }
  </style></head><body>
    <div class="sheet">
      <div class="neon-frame">
        <div class="neon-top">
          <div class="shop-wrap">
            <div class="shop-title">${esc(o.shopName || 'Print Shop')}</div>
            ${subText ? `<div class="shop-sub">${esc(subText)}</div>` : ''}
          </div>
          <div class="sticker-pill">DROP YOUR PDF</div>
        </div>
        <div class="kicker">${esc(c.kicker)}</div>
        <h1>${esc(titleText)}</h1>
        <div class="qr-stage">
          <span class="brk tl"></span><span class="brk tr"></span>
          <span class="brk bl"></span><span class="brk br"></span>
          <div class="qr-island"><img src="${o.shopQr || ''}" alt="Shop QR"></div>
        </div>
        <div class="badge-tags">
          <span class="hi">NO WHATSAPP</span>
          <span>INSTANT PRINT</span>
          <span>AUTO-DELETE</span>
        </div>
        ${stepsHtml}
        ${ratesHtml}
        ${upiHtml}
        <div class="foot">
          <div>${esc(c.noWa)}</div>
          ${footerBrand}
        </div>
      </div>
    </div>
  </body></html>`;
}

function buildBrutalPoster({ o, c, sz, size, isCompact, accent, titleText, subText, showRates, showUpi, showBrand, htmlLang }) {
  const qrMm = isCompact ? '33mm' : size === 'A5' ? '45mm' : '64mm';
  const upiMm = isCompact ? '14mm' : size === 'A5' ? '19mm' : '24mm';
  const pad = isCompact ? '5.5mm' : size === 'A5' ? '8.5mm' : '12mm';
  const sh = isCompact ? '3.5px 3.5px 0 #0F172A' : '5px 5px 0 #0F172A';
  const shSm = isCompact ? '2.5px 2.5px 0 #0F172A' : '3.5px 3.5px 0 #0F172A';
  const onAccent = isLightHex(accent) ? '#0F172A' : '#FFFFFF';

  const stepsHtml = isCompact
    ? `<div class="brutal-steps-compact">${c.steps.map((s, i) => `<span><b>${i + 1}.</b> ${esc(s)}</span>`).join('')}</div>`
    : `<div class="brutal-steps">${c.steps.map((s, i) => `<div class="brutal-step"><b>${i + 1}</b><span>${esc(s)}</span></div>`).join('')}</div>`;

  const ratesHtml = showRates
    ? `<div class="brutal-rates">
        <span><b>${esc(c.bwLabel)}:</b> ₹${esc(o.bw)}${esc(c.perPage)}</span>
        <span class="sep">|</span>
        <span><b>${esc(c.colLabel)}:</b> ₹${esc(o.colour)}${esc(c.perPage)}</span>
      </div>`
    : '';

  const upiHtml = showUpi
    ? `<div class="brutal-upi">
        <div class="brutal-upi-qr"><img src="${o.upiQr}" alt="UPI QR"></div>
        <div class="brutal-upi-meta">
          <b>${esc(c.upiTitle)}</b>
          <span>${esc(c.upiSub)}</span>
          ${o.upiId ? `<span class="vpa">${esc(o.upiId)}</span>` : ''}
        </div>
      </div>`
    : `<div class="brutal-cash">${esc(c.payCounter)}</div>`;

  const footerBrand = renderFooterBrand(showBrand);

  return `<!doctype html><html lang="${htmlLang}"><head><meta charset="utf-8"><style>
    @page { size: ${sz.w} ${sz.h}; margin: 0; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0; width: ${sz.w}; height: ${sz.h};
      background: #FEF9C3; color: #0F172A;
      font-family: 'Segoe UI', 'Nirmala UI', 'Noto Sans Telugu', 'Noto Sans Devanagari', Arial, sans-serif;
      -webkit-print-color-adjust: exact; print-color-adjust: exact; overflow: hidden;
    }
    .sheet {
      width: 100%; height: 100%; padding: ${pad};
      background: #FEF9C3;
      display: flex; flex-direction: column; align-items: center; text-align: center;
    }
    .brutal-head {
      width: 100%; background: #FFFFFF;
      border: 2.5px solid #0F172A; border-radius: 10px;
      box-shadow: ${sh};
      padding: ${isCompact ? '2.2mm 3.5mm' : size === 'A5' ? '3.5mm 5mm' : '4.5mm 6mm'};
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
    }
    .shop-meta { text-align: left; }
    .shop-title { font-size: ${Math.max(11, sz.shop)}px; font-weight: 900; letter-spacing: -0.025em; line-height: 1.12; color: #0F172A; }
    .shop-sub { margin-top: 2px; font-size: ${Math.max(7.5, sz.foot - 0.5)}px; font-weight: 700; color: #334155; }
    .sticker-tag {
      flex: none; transform: rotate(-2deg);
      background: ${accent}; color: ${onAccent};
      border: 2.5px solid #0F172A; box-shadow: ${shSm};
      padding: ${isCompact ? '2px 7px' : '4px 12px'};
      border-radius: 6px;
      font-size: ${Math.max(7.5, sz.foot)}px; font-weight: 900; letter-spacing: 0.08em; text-transform: uppercase;
    }
    .kicker {
      margin-top: ${isCompact ? '2.5mm' : size === 'A5' ? '4mm' : '5.5mm'};
      display: inline-block; padding: 2px 9px;
      background: #0F172A; color: #FEF9C3; border-radius: 4px;
      font-size: ${Math.max(7.5, sz.foot - 0.5)}px; font-weight: 800; letter-spacing: 0.14em;
    }
    h1 {
      margin: ${isCompact ? '1.2mm' : '2mm'} 0 0;
      font-size: ${isCompact ? 15.5 : size === 'A5' ? 21 : 29}px;
      line-height: 1.06; letter-spacing: -0.03em; font-weight: 900; color: #0F172A; max-width: 96%;
    }
    .qr-card {
      margin: ${isCompact ? '2.5mm' : size === 'A5' ? '4mm' : '5.5mm'} 0;
      padding: ${isCompact ? '2.2mm' : '3.8mm'};
      background: #FFFFFF; border: 2.5px solid #0F172A; border-radius: 14px;
      box-shadow: ${sh};
    }
    .qr-card img { display: block; width: ${qrMm}; height: ${qrMm}; }
    .brutal-steps {
      display: grid; grid-template-columns: 1fr 1fr; gap: ${size === 'A5' ? '2mm' : '3mm'};
      width: 100%; max-width: 165mm;
    }
    .brutal-step {
      display: flex; align-items: center; gap: 7px; text-align: left;
      padding: ${size === 'A5' ? '1.8mm 2.5mm' : '2.5mm 3.2mm'};
      background: #FFFFFF; border: 2px solid #0F172A; border-radius: 8px; box-shadow: ${shSm};
      font-size: ${Math.max(9.5, sz.step - 0.3)}px; font-weight: 800; color: #0F172A;
    }
    .brutal-step b {
      width: ${size === 'A5' ? 18 : 21}px; height: ${size === 'A5' ? 18 : 21}px;
      border-radius: 5px; background: ${accent}; color: ${onAccent};
      border: 1.5px solid #0F172A;
      display: grid; place-items: center; font-size: 0.8em; font-weight: 900; flex: none;
    }
    .brutal-steps-compact {
      display: flex; flex-wrap: wrap; justify-content: center; gap: 3px 7px;
      font-size: ${sz.step}px; font-weight: 800; color: #0F172A;
    }
    .brutal-steps-compact b { color: ${accent}; }
    .brutal-rates {
      margin-top: ${isCompact ? '2.2mm' : '4mm'};
      display: inline-flex; align-items: center; gap: 2.5mm;
      padding: ${isCompact ? '1.4mm 3.5mm' : '2.2mm 5mm'};
      border-radius: 999px; background: #FFFFFF;
      border: 2.5px solid #0F172A; box-shadow: ${shSm};
      font-size: ${sz.rate}px; font-weight: 800; color: #0F172A;
    }
    .brutal-rates .sep { opacity: 0.45; }
    .brutal-upi {
      margin-top: ${isCompact ? '2mm' : '3.5mm'};
      display: flex; align-items: center; gap: 2.8mm;
      padding: ${isCompact ? '1.4mm 2.8mm' : '2.2mm 3.8mm'};
      background: #FFFFFF; border: 2px solid #0F172A; border-radius: 10px; box-shadow: ${shSm};
    }
    .brutal-upi-qr { background: #FFFFFF; padding: 0.8mm; flex: none; }
    .brutal-upi-qr img { display: block; width: ${upiMm}; height: ${upiMm}; }
    .brutal-upi-meta { text-align: left; display: flex; flex-direction: column; gap: 1px; font-size: ${Math.max(7.5, sz.foot - 0.5)}px; color: #334155; font-weight: 600; }
    .brutal-upi-meta b { color: #0F172A; font-size: ${Math.max(8.5, sz.foot + 0.5)}px; font-weight: 900; }
    .vpa { font-family: Consolas, monospace; color: #0F172A; font-weight: 800; }
    .brutal-cash { margin-top: ${isCompact ? '2mm' : '3.5mm'}; font-size: ${Math.max(8, sz.foot)}px; font-weight: 800; color: #0F172A; }
    .foot { margin-top: auto; padding-top: ${isCompact ? '1.5mm' : '3mm'}; font-size: ${Math.max(7, sz.foot - 0.8)}px; color: #334155; font-weight: 700; line-height: 1.35; }
    .vendor-foot { margin-top: 2px; font-size: ${Math.max(6.8, sz.foot - 1.2)}px; color: #475569; display: inline-flex; align-items: center; justify-content: center; gap: 4px; flex-wrap: wrap; }
    .vendor-foot .arena-badge { flex: none; display: block; color: #0F172A; }
  </style></head><body>
    <div class="sheet">
      <div class="brutal-head">
        <div class="shop-meta">
          <div class="shop-title">${esc(o.shopName || 'Print Shop')}</div>
          ${subText ? `<div class="shop-sub">${esc(subText)}</div>` : ''}
        </div>
        <div class="sticker-tag">SKIP THE LINE</div>
      </div>
      <div class="kicker">${esc(c.kicker)}</div>
      <h1>${esc(titleText)}</h1>
      <div class="qr-card"><img src="${o.shopQr || ''}" alt="Shop QR"></div>
      ${stepsHtml}
      ${ratesHtml}
      ${upiHtml}
      <div class="foot">
        <div>${esc(c.noWa)}</div>
        ${footerBrand}
      </div>
    </div>
  </body></html>`;
}

function buildCampusPoster({ o, c, sz, size, isCompact, accent, titleText, subText, showRates, showUpi, showBrand, htmlLang }) {
  const qrMm = isCompact ? '33mm' : size === 'A5' ? '46mm' : '64mm';
  const upiMm = isCompact ? '14mm' : size === 'A5' ? '19mm' : '24mm';
  const pad = isCompact ? '5mm' : size === 'A5' ? '8mm' : '11mm';
  const gap = isCompact ? '2.2mm' : size === 'A5' ? '3mm' : '4mm';
  const onAccent = isLightHex(accent) ? '#0F172A' : '#FFFFFF';

  const ratesCard = showRates
    ? `<div class="bento-card rates-bento">
        <div class="bento-lbl">${esc(c.rates)}</div>
        <div class="rate-pills">
          <div class="rate-pill"><span>${esc(c.bwLabel)}</span><b>₹${esc(o.bw)}</b><small>${esc(c.perPage)}</small></div>
          <div class="rate-pill col"><span>${esc(c.colLabel)}</span><b>₹${esc(o.colour)}</b><small>${esc(c.perPage)}</small></div>
        </div>
      </div>`
    : `<div class="bento-card rates-bento">
        <div class="bento-lbl">PRIVACY FIRST</div>
        <div class="cash-txt">${esc(c.payCounter)}</div>
      </div>`;

  const upiCard = showUpi
    ? `<div class="bento-card upi-bento">
        <div class="upi-qr-box"><img src="${o.upiQr}" alt="UPI QR"></div>
        <div class="upi-info">
          <div class="bento-lbl">${esc(c.scanToPay)}</div>
          <b>${esc(c.upiTitle)}</b>
          <span>${esc(c.upiSub)}</span>
          ${o.upiId ? `<span class="vpa">${esc(o.upiId)}</span>` : ''}
        </div>
      </div>`
    : '';

  const footerBrand = renderFooterBrand(showBrand);

  return `<!doctype html><html lang="${htmlLang}"><head><meta charset="utf-8"><style>
    @page { size: ${sz.w} ${sz.h}; margin: 0; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0; width: ${sz.w}; height: ${sz.h};
      background: #F1F5F9; color: #0F172A;
      font-family: 'Segoe UI', 'Nirmala UI', 'Noto Sans Telugu', 'Noto Sans Devanagari', Arial, sans-serif;
      -webkit-print-color-adjust: exact; print-color-adjust: exact; overflow: hidden;
    }
    .sheet {
      width: 100%; height: 100%; padding: ${pad};
      display: flex; flex-direction: column; gap: ${gap};
    }
    .campus-banner {
      background: ${accent}; color: ${onAccent};
      border-radius: ${isCompact ? '10px' : '16px'};
      padding: ${isCompact ? '2.8mm 3.8mm' : size === 'A5' ? '4.2mm 5.5mm' : '6mm 7.5mm'};
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
    }
    .banner-left { text-align: left; }
    .shop-title { font-size: ${Math.max(11.5, sz.shop)}px; font-weight: 900; letter-spacing: -0.025em; line-height: 1.12; }
    .shop-sub { margin-top: 2px; font-size: ${Math.max(7.5, sz.foot - 0.5)}px; opacity: 0.9; font-weight: 600; }
    .campus-tag {
      flex: none; padding: ${isCompact ? '2px 7px' : '4px 10px'};
      border-radius: 999px; background: rgba(255,255,255,0.2);
      border: 1px solid rgba(255,255,255,0.35);
      font-size: ${Math.max(7, sz.foot - 0.8)}px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase;
    }
    .bento-mid {
      flex: 1; display: grid;
      grid-template-columns: ${isCompact ? '1fr 41mm' : size === 'A5' ? '1fr 56mm' : '1fr 78mm'};
      gap: ${gap}; min-height: 0;
    }
    .bento-card {
      background: #FFFFFF; border: 1px solid #CBD5E1;
      border-radius: ${isCompact ? '10px' : '14px'};
      padding: ${isCompact ? '2.6mm' : size === 'A5' ? '4mm' : '5.5mm'};
    }
    .hero-bento {
      background: #FFFFFF; border: 1.5px solid #CBD5E1;
      display: flex; flex-direction: column; justify-content: space-between; text-align: left;
    }
    .kicker {
      font-size: ${Math.max(7, sz.foot - 0.8)}px; font-weight: 800;
      letter-spacing: 0.14em; color: ${accent}; text-transform: uppercase;
    }
    h1 {
      margin: ${isCompact ? '1mm' : '1.5mm'} 0 ${isCompact ? '1.5mm' : '2.5mm'};
      font-size: ${isCompact ? 13.5 : size === 'A5' ? 18.5 : 26}px;
      line-height: 1.08; letter-spacing: -0.025em; font-weight: 900; color: #0F172A;
      overflow-wrap: break-word;
    }
    .campus-steps { display: flex; flex-direction: column; gap: ${isCompact ? '1.2mm' : size === 'A5' ? '1.8mm' : '2.6mm'}; }
    .c-step {
      display: flex; align-items: center; gap: ${isCompact ? '5px' : '8px'};
      padding: ${isCompact ? '1.2mm 1.8mm' : size === 'A5' ? '1.8mm 2.4mm' : '2.4mm 3mm'};
      border-radius: 8px; background: #F8FAFC; border: 1px solid #E2E8F0;
      font-size: ${isCompact ? 8 : size === 'A5' ? 10 : 12}px; font-weight: 700; color: #0F172A;
    }
    .c-step b {
      width: ${isCompact ? 14 : size === 'A5' ? 17 : 20}px; height: ${isCompact ? 14 : size === 'A5' ? 17 : 20}px;
      border-radius: 5px; background: ${accent}; color: ${onAccent};
      display: grid; place-items: center; font-size: 0.78em; font-weight: 900; flex: none;
    }
    .qr-bento {
      border: 2.5px solid ${accent}; background: #FFFFFF;
      display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
    }
    .qr-chip {
      margin-bottom: ${isCompact ? '1.5mm' : '2.5mm'};
      padding: ${isCompact ? '1.5px 6px' : '2.5px 10px'};
      border-radius: 999px; background: #F1F5F9; border: 1px solid #CBD5E1;
      font-size: ${Math.max(7, sz.foot - 1)}px; font-weight: 800; color: ${accent}; letter-spacing: 0.08em;
    }
    .qr-quiet { background: #FFFFFF; padding: ${isCompact ? '1mm' : '2mm'}; border-radius: 8px; }
    .qr-quiet img { display: block; width: ${qrMm}; height: ${qrMm}; }
    .qr-sub-note { margin-top: ${isCompact ? '1.5mm' : '2.5mm'}; font-size: ${Math.max(7, sz.foot - 1)}px; font-weight: 700; color: #475569; }
    .bento-bottom {
      display: grid;
      grid-template-columns: ${showUpi ? '1fr 1.25fr' : '1fr'};
      gap: ${gap};
    }
    .bento-lbl { font-size: ${Math.max(7, sz.foot - 1)}px; font-weight: 800; letter-spacing: 0.1em; color: #64748B; text-transform: uppercase; margin-bottom: ${isCompact ? '1mm' : '1.8mm'}; }
    .rates-bento { display: flex; flex-direction: column; justify-content: center; text-align: left; }
    .rate-pills { display: flex; gap: ${isCompact ? '1.5mm' : '2.5mm'}; }
    .rate-pill {
      flex: 1; padding: ${isCompact ? '1.2mm 2mm' : '2mm 3mm'};
      border-radius: 8px; background: #F8FAFC; border: 1px solid #E2E8F0;
      display: flex; align-items: baseline; gap: 3px; flex-wrap: wrap;
    }
    .rate-pill span { font-size: ${Math.max(7.5, sz.foot - 0.5)}px; font-weight: 700; color: #475569; }
    .rate-pill b { font-size: ${isCompact ? 11.5 : size === 'A5' ? 14 : 17}px; font-weight: 900; color: #0F172A; }
    .rate-pill small { font-size: ${Math.max(6.8, sz.foot - 1.5)}px; color: #64748B; }
    .cash-txt { font-size: ${Math.max(8, sz.foot)}px; font-weight: 700; color: #0F172A; }
    .upi-bento { display: flex; align-items: center; gap: ${isCompact ? '2mm' : '3mm'}; text-align: left; }
    .upi-qr-box { background: #FFFFFF; padding: 0.8mm; border: 1px solid #E2E8F0; border-radius: 6px; flex: none; }
    .upi-qr-box img { display: block; width: ${upiMm}; height: ${upiMm}; }
    .upi-info { display: flex; flex-direction: column; gap: 1px; font-size: ${Math.max(7.2, sz.foot - 0.8)}px; color: #475569; min-width: 0; }
    .upi-info b { color: #0F172A; font-size: ${Math.max(8.2, sz.foot)}px; }
    .vpa { font-family: Consolas, monospace; color: #0F172A; font-weight: 700; word-break: break-all; }
    .foot { text-align: center; font-size: ${Math.max(7, sz.foot - 0.8)}px; color: #475569; line-height: 1.35; }
    .vendor-foot { margin-top: 1px; font-size: ${Math.max(6.8, sz.foot - 1.2)}px; color: #64748B; display: inline-flex; align-items: center; justify-content: center; gap: 4px; flex-wrap: wrap; }
    .vendor-foot .arena-badge { flex: none; display: block; color: ${accent}; }
  </style></head><body>
    <div class="sheet">
      <div class="campus-banner">
        <div class="banner-left">
          <div class="shop-title">${esc(o.shopName || 'Print Shop')}</div>
          ${subText ? `<div class="shop-sub">${esc(subText)}</div>` : ''}
        </div>
        <div class="campus-tag">INSTANT PRINT</div>
      </div>
      <div class="bento-mid">
        <div class="bento-card hero-bento">
          <div>
            <div class="kicker">${esc(c.kicker)}</div>
            <h1>${esc(titleText)}</h1>
          </div>
          <div class="campus-steps">
            ${c.steps.map((s, i) => `<div class="c-step"><b>${i + 1}</b><span>${esc(s)}</span></div>`).join('')}
          </div>
        </div>
        <div class="bento-card qr-bento">
          <div class="qr-chip">SCAN TO UPLOAD</div>
          <div class="qr-quiet"><img src="${o.shopQr || ''}" alt="Shop QR"></div>
          <div class="qr-sub-note">PDF · Photo · Docs</div>
        </div>
      </div>
      <div class="bento-bottom">
        ${ratesCard}
        ${upiCard}
      </div>
      <div class="foot">
        <div>${esc(c.noWa)}</div>
        ${footerBrand}
      </div>
    </div>
  </body></html>`;
}

function buildHologramPoster({ o, c, sz, size, isCompact, accent, titleText, subText, showRates, showUpi, showBrand, htmlLang }) {
  const qrMm = isCompact ? '34mm' : size === 'A5' ? '46mm' : '66mm';
  const upiMm = isCompact ? '14mm' : size === 'A5' ? '19mm' : '24mm';
  const pad = isCompact ? '5.5mm' : size === 'A5' ? '8.5mm' : '12mm';
  const grad = `linear-gradient(110deg, ${accent}, #EC4899, #06B6D4)`;

  const stepsHtml = isCompact
    ? `<div class="holo-steps-compact">${c.steps.map((s, i) => `<span><b>${i + 1}.</b> ${esc(s)}</span>`).join('')}</div>`
    : `<div class="holo-steps">${c.steps.map((s, i) => `<div class="holo-step"><b>${i + 1}</b><span>${esc(s)}</span></div>`).join('')}</div>`;

  const ratesHtml = showRates
    ? `<div class="holo-rates">
        <span><b>${esc(c.bwLabel)}:</b> ₹${esc(o.bw)}${esc(c.perPage)}</span>
        <span class="sep">·</span>
        <span><b>${esc(c.colLabel)}:</b> ₹${esc(o.colour)}${esc(c.perPage)}</span>
      </div>`
    : '';

  const upiHtml = showUpi
    ? `<div class="holo-upi">
        <div class="holo-upi-qr"><img src="${o.upiQr}" alt="UPI QR"></div>
        <div class="holo-upi-meta">
          <b>${esc(c.upiTitle)}</b>
          <span>${esc(c.upiSub)}</span>
          ${o.upiId ? `<span class="vpa">${esc(o.upiId)}</span>` : ''}
        </div>
      </div>`
    : `<div class="holo-cash">${esc(c.payCounter)}</div>`;

  const footerBrand = renderFooterBrand(showBrand);

  return `<!doctype html><html lang="${htmlLang}"><head><meta charset="utf-8"><style>
    @page { size: ${sz.w} ${sz.h}; margin: 0; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0; width: ${sz.w}; height: ${sz.h};
      background: #FFFFFF; color: #0F172A;
      font-family: 'Segoe UI', 'Nirmala UI', 'Noto Sans Telugu', 'Noto Sans Devanagari', Arial, sans-serif;
      -webkit-print-color-adjust: exact; print-color-adjust: exact; overflow: hidden;
    }
    .sheet {
      width: 100%; height: 100%;
      background: #FFFFFF;
      display: flex; flex-direction: column; align-items: center; text-align: center;
    }
    .aurora-bar {
      width: 100%;
      height: ${isCompact ? '4.5mm' : size === 'A5' ? '6.5mm' : '9mm'};
      background: ${grad};
      flex: none;
    }
    .holo-body {
      flex: 1; width: 100%; padding: ${isCompact ? '3.5mm' : size === 'A5' ? '5.5mm' : '8mm'} ${pad} ${pad};
      display: flex; flex-direction: column; align-items: center;
    }
    .holo-head {
      width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding-bottom: ${isCompact ? '2mm' : '3.5mm'};
      border-bottom: 1px solid #E2E8F0;
    }
    .shop-left { text-align: left; }
    .shop-title { font-size: ${Math.max(11, sz.shop)}px; font-weight: 800; letter-spacing: -0.025em; line-height: 1.15; color: #0F172A; }
    .shop-sub { margin-top: 2px; font-size: ${Math.max(7.5, sz.foot - 0.5)}px; color: #475569; font-weight: 600; }
    .micro-pill {
      flex: none; padding: ${isCompact ? '2px 7px' : '4px 11px'};
      border-radius: 999px; background: #F8FAFC; border: 1.5px solid #E2E8F0;
      font-size: ${Math.max(7.2, sz.foot - 0.5)}px; font-weight: 800; color: #0F172A; letter-spacing: 0.03em;
    }
    .kicker {
      margin-top: ${isCompact ? '2.2mm' : size === 'A5' ? '3.8mm' : '5.5mm'};
      font-size: ${Math.max(7.5, sz.foot - 0.3)}px; font-weight: 800; letter-spacing: 0.16em; color: ${accent};
    }
    h1 {
      margin: ${isCompact ? '1mm' : '1.8mm'} 0 0;
      font-size: ${isCompact ? 15.5 : size === 'A5' ? 21 : 29}px;
      line-height: 1.08; letter-spacing: -0.025em; font-weight: 800; color: #0F172A; max-width: 96%;
    }
    .glass-border {
      margin: ${isCompact ? '2.5mm' : size === 'A5' ? '4mm' : '5.5mm'} 0;
      padding: 2.5px;
      border-radius: ${isCompact ? '12px' : '18px'};
      background: ${grad};
      box-shadow: 0 10px 26px rgba(15,23,42,0.08);
    }
    .glass-inner {
      background: #FFFFFF;
      border-radius: ${isCompact ? '10px' : '15.5px'};
      padding: ${isCompact ? '2.4mm' : '4mm'};
      position: relative;
    }
    .reticle { position: absolute; width: ${isCompact ? '9px' : '14px'}; height: ${isCompact ? '9px' : '14px'}; border-color: ${accent}; border-style: solid; }
    .reticle.tl { top: ${isCompact ? '1.4mm' : '2.2mm'}; left: ${isCompact ? '1.4mm' : '2.2mm'}; border-width: 2px 0 0 2px; border-top-left-radius: 3px; }
    .reticle.tr { top: ${isCompact ? '1.4mm' : '2.2mm'}; right: ${isCompact ? '1.4mm' : '2.2mm'}; border-width: 2px 2px 0 0; border-top-right-radius: 3px; }
    .reticle.bl { bottom: ${isCompact ? '1.4mm' : '2.2mm'}; left: ${isCompact ? '1.4mm' : '2.2mm'}; border-width: 0 0 2px 2px; border-bottom-left-radius: 3px; }
    .reticle.br { bottom: ${isCompact ? '1.4mm' : '2.2mm'}; right: ${isCompact ? '1.4mm' : '2.2mm'}; border-width: 0 2px 2px 0; border-bottom-right-radius: 3px; }
    .qr-quiet { background: #FFFFFF; padding: ${isCompact ? '1mm' : '2mm'}; border-radius: 8px; }
    .qr-quiet img { display: block; width: ${qrMm}; height: ${qrMm}; }
    .holo-steps {
      display: grid; grid-template-columns: 1fr 1fr; gap: ${size === 'A5' ? '2mm' : '2.8mm'};
      width: 100%; max-width: 165mm;
    }
    .holo-step {
      display: flex; align-items: center; gap: 7px; text-align: left;
      padding: ${size === 'A5' ? '1.8mm 2.5mm' : '2.5mm 3.2mm'};
      border-radius: 9px; background: #F8FAFC; border: 1px solid #E2E8F0;
      font-size: ${Math.max(9.5, sz.step - 0.3)}px; font-weight: 700; color: #0F172A;
    }
    .holo-step b {
      width: ${size === 'A5' ? 17 : 20}px; height: ${size === 'A5' ? 17 : 20}px;
      border-radius: 6px; background: ${grad}; color: #FFFFFF;
      display: grid; place-items: center; font-size: 0.78em; font-weight: 800; flex: none;
    }
    .holo-steps-compact {
      display: flex; flex-wrap: wrap; justify-content: center; gap: 3px 7px;
      font-size: ${sz.step}px; font-weight: 700; color: #0F172A;
    }
    .holo-steps-compact b { color: ${accent}; }
    .holo-rates {
      margin-top: ${isCompact ? '2mm' : '3.8mm'};
      display: inline-flex; align-items: center; gap: 2.5mm;
      padding: ${isCompact ? '1.4mm 3.2mm' : '2mm 4.8mm'};
      border-radius: 999px; background: #F8FAFC; border: 1px solid #CBD5E1;
      font-size: ${sz.rate}px; font-weight: 700; color: #0F172A;
    }
    .holo-rates .sep { opacity: 0.45; }
    .holo-upi {
      margin-top: ${isCompact ? '2mm' : '3.5mm'};
      display: flex; align-items: center; gap: 2.8mm;
      padding: ${isCompact ? '1.4mm 2.8mm' : '2.2mm 3.8mm'};
      border-radius: 10px; background: #F8FAFC; border: 1px solid #E2E8F0;
    }
    .holo-upi-qr { background: #FFFFFF; padding: 0.8mm; border-radius: 6px; border: 1px solid #E2E8F0; flex: none; }
    .holo-upi-qr img { display: block; width: ${upiMm}; height: ${upiMm}; }
    .holo-upi-meta { text-align: left; display: flex; flex-direction: column; gap: 1px; font-size: ${Math.max(7.5, sz.foot - 0.5)}px; color: #475569; }
    .holo-upi-meta b { color: #0F172A; font-size: ${Math.max(8.5, sz.foot + 0.5)}px; }
    .vpa { font-family: Consolas, monospace; color: #0F172A; font-weight: 700; }
    .holo-cash { margin-top: ${isCompact ? '2mm' : '3.5mm'}; font-size: ${Math.max(8, sz.foot)}px; font-weight: 700; color: #475569; }
    .foot { margin-top: auto; padding-top: ${isCompact ? '1.5mm' : '3mm'}; font-size: ${Math.max(7, sz.foot - 0.8)}px; color: #475569; line-height: 1.35; }
    .vendor-foot { margin-top: 2px; font-size: ${Math.max(6.8, sz.foot - 1.2)}px; color: #64748B; display: inline-flex; align-items: center; justify-content: center; gap: 4px; flex-wrap: wrap; }
    .vendor-foot .arena-badge { flex: none; display: block; color: ${accent}; }
  </style></head><body>
    <div class="sheet">
      <div class="aurora-bar"></div>
      <div class="holo-body">
        <div class="holo-head">
          <div class="shop-left">
            <div class="shop-title">${esc(o.shopName || 'Print Shop')}</div>
            ${subText ? `<div class="shop-sub">${esc(subText)}</div>` : ''}
          </div>
          <div class="micro-pill">Scan. Drop. Collect.</div>
        </div>
        <div class="kicker">${esc(c.kicker)}</div>
        <h1>${esc(titleText)}</h1>
        <div class="glass-border">
          <div class="glass-inner">
            <span class="reticle tl"></span><span class="reticle tr"></span>
            <span class="reticle bl"></span><span class="reticle br"></span>
            <div class="qr-quiet"><img src="${o.shopQr || ''}" alt="Shop QR"></div>
          </div>
        </div>
        ${stepsHtml}
        ${ratesHtml}
        ${upiHtml}
        <div class="foot">
          <div>${esc(c.noWa)}</div>
          ${footerBrand}
        </div>
      </div>
    </div>
  </body></html>`;
}

/**
 * @param {object} o shopName, shopQr, upiQr, upiId, bw, colour, lang, template, color, title, subtitle, showRates, showUpi, showBrand, size
 */
function buildPosterHtml(o = {}) {
  const lang = COPY[o.lang] ? o.lang : 'hi';
  const c = COPY[lang];
  const htmlLang = lang === 'en' ? 'en' : lang === 'te' ? 'te' : 'hi';
  const size = SIZE_SPEC[o.size] ? o.size : 'A4';
  const sz = SIZE_SPEC[size];
  const tpl = TEMPLATES.includes(o.template) ? o.template : 'standee';
  const accent = /^#[0-9a-fA-F]{6}$/.test(o.color || '') ? o.color : '#4F46E5';
  const ink = '#0F172A';
  const muted = '#475569';
  const showRates = o.showRates !== false;
  const showUpi = !!o.upiQr;
  const showBrand = o.showBrand !== false;
  const titleText = String(o.title || '').trim() || c.title;
  const subText = String(o.subtitle || '').trim();
  const isCompact = size === 'A6';

  const ctx = { o, c, sz, size, isCompact, accent, titleText, subText, showRates, showUpi, showBrand, htmlLang };
  if (tpl === 'neon') return buildNeonPoster(ctx);
  if (tpl === 'brutal') return buildBrutalPoster(ctx);
  if (tpl === 'campus') return buildCampusPoster(ctx);
  if (tpl === 'hologram') return buildHologramPoster(ctx);

  const isInkSaver = tpl === 'inksaver';
  const isBold = tpl === 'bold';
  const isSplit = tpl === 'split';
  const isMinimal = tpl === 'minimal';
  const boldText = isLightHex(accent) ? '#0F172A' : '#FFFFFF';

  const brandHeader = isInkSaver
    ? `<div class="top-band inksaver-band"><div class="shop-title">${esc(o.shopName || 'Print Shop')}</div>${subText ? `<div class="shop-sub">${esc(subText)}</div>` : ''}</div>`
    : isBold
      ? `<div class="top-band bold-band"><div class="shop-title">${esc(o.shopName || 'Print Shop')}</div>${subText ? `<div class="shop-sub">${esc(subText)}</div>` : ''}</div>`
      : `<div class="top-band clean-band"><div class="shop-title">${esc(o.shopName || 'Print Shop')}</div>${subText ? `<div class="shop-sub">${esc(subText)}</div>` : ''}</div>`;

  const ratesBlock = showRates
    ? `<div class="rates-row">
        <span><b>${esc(c.bwLabel)}:</b> ₹${esc(o.bw)}${esc(c.perPage)}</span>
        <span class="sep">·</span>
        <span><b>${esc(c.colLabel)}:</b> ₹${esc(o.colour)}${esc(c.perPage)}</span>
      </div>`
    : '';

  const stepsBlock = isCompact
    ? `<div class="steps-compact">${c.steps.map((s, i) => `<span><b>${i + 1}.</b> ${esc(s)}</span>`).join(' ')}</div>`
    : `<div class="steps-grid">${c.steps.map((s, i) => `<div class="step"><b>${i + 1}</b><span>${esc(s)}</span></div>`).join('')}</div>`;

  const qrBlock = isSplit && showUpi
    ? `<div class="split-qrs">
        <div class="qr-box-card">
          <div class="qr-box-label">${esc(c.scanToPrint)}</div>
          <div class="qr-quiet"><img src="${o.shopQr || ''}" alt="Shop QR"></div>
        </div>
        <div class="qr-box-card">
          <div class="qr-box-label">${esc(c.scanToPay)}</div>
          <div class="qr-quiet"><img src="${o.upiQr}" alt="UPI QR"></div>
          ${o.upiId ? `<div class="vpa">${esc(o.upiId)}</div>` : ''}
        </div>
      </div>`
    : `<div class="qr-hero">
        <div class="qr-quiet"><img src="${o.shopQr || ''}" alt="Shop QR"></div>
      </div>`;

  const upiStrip = !isSplit && showUpi
    ? `<div class="upi-strip">
        <img src="${o.upiQr}" alt="UPI QR">
        <div class="upi-meta">
          <b>${esc(c.upiTitle)}</b>
          <span>${esc(c.upiSub)}</span>
          ${o.upiId ? `<span class="vpa">${esc(o.upiId)}</span>` : ''}
        </div>
      </div>`
    : `<div class="cash-note">${esc(c.payCounter)}</div>`;

  const footerBrand = renderFooterBrand(showBrand);

  return `<!doctype html><html lang="${htmlLang}"><head><meta charset="utf-8"><style>
    @page { size: ${sz.w} ${sz.h}; margin: 0; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: ${sz.w};
      height: ${sz.h};
      background: #ffffff;
      color: ${isInkSaver ? '#000000' : ink};
      font-family: 'Segoe UI', 'Nirmala UI', 'Noto Sans Telugu', 'Noto Sans Devanagari', Arial, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      overflow: hidden;
    }
    .sheet {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      background: #ffffff;
      ${isInkSaver ? `border: 2px solid #000; padding: ${sz.pad};` : ''}
      ${isMinimal ? `padding: ${sz.pad};` : ''}
      ${tpl === 'standee' || tpl === 'split' ? `padding: ${sz.pad};` : ''}
      ${isBold ? `padding: 0 0 ${sz.pad} 0;` : ''}
    }
    .top-band { width: 100%; flex: none; }
    .clean-band { padding-bottom: ${isCompact ? '2.5mm' : '4mm'}; border-bottom: ${isMinimal ? '1px solid #e2e8f0' : `2px solid ${accent}`}; }
    .inksaver-band { padding-bottom: ${isCompact ? '2.5mm' : '4mm'}; border-bottom: 2px solid #000; }
    .bold-band {
      background: ${accent};
      color: ${boldText};
      padding: ${isCompact ? '4.5mm 6mm' : size === 'A5' ? '7mm 9mm' : '10mm 12mm'};
    }
    .shop-title { font-size: ${sz.shop}px; font-weight: 800; letter-spacing: -0.02em; line-height: 1.15; }
    .shop-sub { margin-top: 2px; font-size: ${Math.max(8, sz.foot)}px; opacity: 0.85; font-weight: 600; }
    .body-wrap {
      flex: 1;
      width: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      ${isBold ? `padding: 0 ${sz.pad};` : ''}
    }
    .kicker {
      margin-top: ${isCompact ? '3mm' : size === 'A5' ? '4.5mm' : '6.5mm'};
      font-size: ${Math.max(8, sz.foot)}px;
      letter-spacing: 0.16em;
      font-weight: 800;
      color: ${isInkSaver ? '#000' : accent};
    }
    h1 {
      margin: ${isCompact ? '1mm' : '2mm'} 0 0;
      font-size: ${sz.h1}px;
      line-height: 1.08;
      letter-spacing: -0.025em;
      font-weight: 800;
      max-width: 96%;
    }
    .qr-hero {
      margin: ${isCompact ? '3mm' : size === 'A5' ? '4.5mm' : '6.5mm'} 0;
      padding: ${isCompact ? '2.5mm' : '4mm'};
      border-radius: ${isMinimal ? '6px' : '14px'};
      background: #ffffff;
      border: ${isInkSaver ? '2px solid #000' : isMinimal ? '1px solid #cbd5e1' : `2.5px solid ${accent}`};
    }
    .qr-quiet { background: #ffffff; padding: ${isCompact ? '1.5mm' : '2.5mm'}; border-radius: 6px; }
    .qr-hero img { display: block; width: ${sz.qr}; height: ${sz.qr}; }
    .split-qrs {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: ${isCompact ? '2.5mm' : '4mm'};
      width: 100%;
      margin: ${isCompact ? '3mm' : size === 'A5' ? '4.5mm' : '6.5mm'} 0;
    }
    .qr-box-card {
      border: ${isInkSaver ? '1.5px solid #000' : `1.5px solid ${accent}`};
      border-radius: 12px;
      padding: ${isCompact ? '2mm' : '3.5mm'};
      background: #fff;
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .qr-box-label { font-size: ${Math.max(8, sz.foot)}px; font-weight: 800; color: ${isInkSaver ? '#000' : accent}; margin-bottom: 2mm; }
    .split-qrs img { display: block; width: ${isCompact ? '28mm' : size === 'A5' ? '38mm' : '54mm'}; height: ${isCompact ? '28mm' : size === 'A5' ? '38mm' : '54mm'}; }
    .steps-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: ${size === 'A5' ? '2mm' : '3mm'};
      width: 100%;
      max-width: 165mm;
    }
    .step {
      display: flex;
      align-items: center;
      gap: 7px;
      text-align: left;
      padding: ${size === 'A5' ? '2mm 2.8mm' : '2.8mm 3.5mm'};
      border-radius: 8px;
      font-size: ${sz.step}px;
      font-weight: 700;
      background: ${isInkSaver || isMinimal ? '#ffffff' : '#f8fafc'};
      border: ${isInkSaver ? '1.5px solid #000' : '1px solid #e2e8f0'};
    }
    .step b {
      width: ${size === 'A5' ? 17 : 20}px;
      height: ${size === 'A5' ? 17 : 20}px;
      border-radius: 5px;
      background: ${isInkSaver ? '#000' : accent};
      color: ${isInkSaver ? '#fff' : boldText};
      display: grid;
      place-items: center;
      font-size: 0.8em;
      flex: none;
    }
    .steps-compact { font-size: ${sz.step}px; font-weight: 700; color: ${isInkSaver ? '#000' : ink}; line-height: 1.45; }
    .steps-compact b { color: ${isInkSaver ? '#000' : accent}; }
    .rates-row {
      margin-top: ${isCompact ? '2.5mm' : '4.5mm'};
      display: inline-flex;
      align-items: center;
      gap: 3mm;
      padding: ${isCompact ? '1.5mm 3.5mm' : '2.2mm 5mm'};
      border-radius: 999px;
      font-size: ${sz.rate}px;
      font-weight: 700;
      background: ${isInkSaver ? '#fff' : '#f1f5f9'};
      border: ${isInkSaver ? '1.5px solid #000' : '1px solid #cbd5e1'};
    }
    .rates-row .sep { opacity: 0.45; }
    .upi-strip {
      margin-top: ${isCompact ? '2.5mm' : '4mm'};
      display: flex;
      align-items: center;
      gap: 3mm;
      padding: ${isCompact ? '1.5mm 3mm' : '2.5mm 4mm'};
      border-radius: 10px;
      border: ${isInkSaver ? '1.5px solid #000' : '1px solid #e2e8f0'};
      background: ${isInkSaver ? '#fff' : '#f8fafc'};
    }
    .upi-strip img { display: block; width: ${sz.upiQr}; height: ${sz.upiQr}; background: #fff; padding: 1mm; }
    .upi-meta { text-align: left; display: flex; flex-direction: column; gap: 1px; font-size: ${Math.max(8, sz.foot)}px; color: ${isInkSaver ? '#000' : muted}; }
    .upi-meta b { color: ${isInkSaver ? '#000' : ink}; font-size: ${Math.max(9, sz.foot + 1)}px; }
    .vpa { font-family: Consolas, monospace; font-size: ${Math.max(7.5, sz.foot - 0.5)}px; color: ${isInkSaver ? '#000' : ink}; font-weight: 700; }
    .cash-note { margin-top: ${isCompact ? '2.5mm' : '4mm'}; font-size: ${Math.max(8.5, sz.foot)}px; font-weight: 700; color: ${isInkSaver ? '#000' : muted}; }
    .foot {
      margin-top: auto;
      padding-top: ${isCompact ? '2mm' : '3.5mm'};
      font-size: ${Math.max(7.5, sz.foot - 0.5)}px;
      color: ${isInkSaver ? '#000' : muted};
      line-height: 1.4;
      width: 100%;
    }
    .vendor-foot {
      margin-top: 2px;
      font-size: ${Math.max(7, sz.foot - 1)}px;
      color: ${isInkSaver ? '#000' : '#64748b'};
      letter-spacing: 0.02em;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      flex-wrap: wrap;
    }
    .vendor-foot .arena-badge { flex: none; display: block; color: ${isInkSaver ? '#000' : accent}; }
  </style></head><body>
    <div class="sheet">
      ${brandHeader}
      <div class="body-wrap">
        <div class="kicker">${esc(c.kicker)}</div>
        <h1>${esc(titleText)}</h1>
        ${qrBlock}
        ${stepsBlock}
        ${ratesBlock}
        ${upiStrip}
        <div class="foot">
          <div>${esc(c.noWa)}</div>
          ${footerBrand}
        </div>
      </div>
    </div>
  </body></html>`;
}


const DUAL_T = {
  en: {
    title: 'Two ways to send files',
    wifiTag: 'Shop Wi-Fi',
    wifiTitle: 'Big file? Use Shop Wi-Fi',
    wifiSub: '100 MB+ PDF / photos - fastest, works without internet',
    cloudTag: 'Internet / 4G',
    cloudTitle: 'Small file? Scan this',
    cloudSub: 'Works from anywhere on mobile data',
    steps: ['Scan QR', 'Upload files', 'Pay at counter', 'Collect print'],
    bw: 'B/W', colour: 'Colour', perPage: '/page',
  },
  hi: {
    title: 'Files bhejne ke 2 tareeke',
    wifiTag: 'Dukaan Wi-Fi',
    wifiTitle: 'Badi file? Dukaan Wi-Fi use karo',
    wifiSub: '100 MB+ PDF / photo - sabse fast, internet ki zaroorat nahi',
    cloudTag: 'Internet / 4G',
    cloudTitle: 'Chhoti file? Ye scan karo',
    cloudSub: 'Kahin se bhi, mobile data par chalega',
    steps: ['QR scan karo', 'Files chuno', 'Counter par paisa do', 'Print le lo'],
    bw: 'B/W', colour: 'Colour', perPage: '/page',
  },
  te: {
    title: 'ఫైళ్లు పంపే 2 మార్గాలు',
    wifiTag: 'షాప్ Wi-Fi',
    wifiTitle: 'పెద్ద ఫైల్? షాప్ Wi-Fi వాడండి',
    wifiSub: '100 MB+ PDF / ఫోటో - వేగంగా, ఇంటర్నెట్ అవసరం లేదు',
    cloudTag: 'ఇంటర్నెట్ / 4G',
    cloudTitle: 'చిన్న ఫైల్? ఇది స్కాన్ చేయండి',
    cloudSub: 'ఎక్కడి నుండైనా, మొబైల్ డేటాతో పనిచేస్తుంది',
    steps: ['QR స్కాన్ చేయండి', 'ఫైళ్లు ఎంచుకోండి', 'కౌంటర్‌లో చెల్లించండి', 'ప్రింట్ తీసుకోండి'],
    bw: 'B/W', colour: 'కలర్', perPage: '/పేజీ',
  },
};

function buildDualQrSheetHtml(o = {}) {
  const size = ['A4', 'A5', 'A6'].includes(o.size) ? o.size : 'A4';
  const dim = size === 'A6'
    ? { w: '105mm', h: '148mm', pad: '6mm', qr: '26mm', h1: 14, shop: 10.5, tag: 7, sub: 8, foot: 6.5 }
    : size === 'A5'
      ? { w: '148mm', h: '210mm', pad: '9mm', qr: '40mm', h1: 19, shop: 13, tag: 9, sub: 9.5, foot: 8 }
      : { w: '210mm', h: '297mm', pad: '12mm', qr: '58mm', h1: 26, shop: 18, tag: 11, sub: 11.5, foot: 9.5 };
  const lang = ['en', 'hi', 'te'].includes(o.lang) ? o.lang : 'hi';
  const L = DUAL_T[lang];
  const accent = /^#[0-9a-f]{6}$/i.test(String(o.color || '')) ? o.color : '#4F46E5';
  const bw = Number(o.bw || 0);
  const colour = Number(o.colour || 0);
  const rates = o.showRates !== false
    ? `<div class="rates"><span>${esc(L.bw)} Rs.${bw}${esc(L.perPage)}</span><span>${esc(L.colour)} Rs.${colour}${esc(L.perPage)}</span></div>`
    : '';
  const card = (cls, tag, title, sub, qr, url) => `
      <div class="qr-card ${cls}">
        <span class="tag">${esc(tag)}</span>
        <h2>${esc(title)}</h2>
        <p class="sub">${esc(sub)}</p>
        <div class="qr-box"><img src="${qr || ''}" alt="QR"></div>
        <div class="url">${esc(url || '')}</div>
      </div>`;
  const stack = size === 'A6' || !o.cloudQr;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<title>${esc(o.shopName || 'Print Shop')} QR</title>
<style>
  @page { size: ${dim.w} ${dim.h}; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { width: ${dim.w}; min-height: ${dim.h}; background: #FFFFFF; color: #111827; font-family: 'Segoe UI', system-ui, sans-serif; padding: ${dim.pad}; }
  .sheet { display: flex; flex-direction: column; gap: 4mm; height: 100%; }
  .head { display: flex; justify-content: space-between; align-items: baseline; gap: 4mm; border-bottom: 2px solid ${accent}; padding-bottom: 2.5mm; }
  .head h1 { margin: 0; font-size: ${dim.h1}px; letter-spacing: -0.01em; }
  .head span { font-size: ${dim.shop}px; color: #6B7280; font-weight: 600; text-align: right; }
  .cards { display: flex; flex-direction: ${stack ? 'column' : 'row'}; gap: ${stack ? '4mm' : '6mm'}; flex: 1; min-height: 0; }
  .qr-card { flex: 1; border: 2px solid #E5E7EB; border-radius: 4mm; padding: ${stack ? '3mm' : '5mm'}; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 1.5mm; }
  .qr-card.wifi { border-color: ${accent}; background: ${accent}0D; }
  .tag { font-size: ${dim.tag}px; font-weight: 800; color: ${accent}; }
  .qr-card h2 { margin: 0; font-size: ${dim.shop}px; }
  .sub { margin: 0; font-size: ${dim.sub}px; color: #4B5563; max-width: 90%; }
  .qr-box { background: #FFFFFF; padding: 2mm; border-radius: 3mm; }
  .qr-box img { display: block; width: ${dim.qr}; height: ${dim.qr}; }
  .url { font-family: 'Cascadia Mono', Consolas, monospace; font-size: ${dim.foot}px; color: #6B7280; word-break: break-all; }
  .foot { display: flex; justify-content: space-between; align-items: center; gap: 4mm; border-top: 1px solid #E5E7EB; padding-top: 2.5mm; flex-wrap: wrap; }
  .rates { display: flex; gap: 4mm; font-size: ${dim.sub}px; font-weight: 700; }
  .rates span { background: #F3F4F6; padding: 1mm 3mm; border-radius: 999px; }
  .steps { display: flex; gap: 3mm; font-size: ${dim.foot}px; color: #6B7280; font-weight: 600; flex-wrap: wrap; }
  .steps b { color: ${accent}; }
  .vendor-foot { display: flex; align-items: center; gap: 2mm; font-size: ${dim.foot}px; color: #9CA3AF; }
  .vendor-foot svg { width: 5mm; height: 5mm; }
  .vendor-foot b { color: #6B7280; }
</style>
</head>
<body>
  <div class="sheet">
    <div class="head"><h1>${esc(o.shopName || 'Print Shop')}</h1><span>${esc(L.title)}</span></div>
    <div class="cards">
      ${card('wifi', L.wifiTag, L.wifiTitle, L.wifiSub, o.lanQr, o.lanUrl)}
      ${o.cloudQr ? card('cloud', L.cloudTag, L.cloudTitle, L.cloudSub, o.cloudQr, o.cloudUrl) : ''}
    </div>
    <div class="foot">
      ${rates}
      <div class="steps">${L.steps.map((s, i) => `<span><b>${i + 1}</b> ${esc(s)}</span>`).join('')}</div>
    </div>
    ${renderFooterBrand(o.showBrand !== false)}
  </div>
</body>
</html>`;
}

module.exports = { buildPosterHtml, buildDualQrSheetHtml, posterDimensionsPx, TEMPLATES, TAGLINE_PRESETS };
