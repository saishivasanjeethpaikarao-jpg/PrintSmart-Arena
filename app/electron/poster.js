// QR counter poster: one template used for both the in-app preview and the printout.
'use strict';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const COPY = {
  hi: {
    scan: 'SCAN KARO',
    title: 'File bhejo, print karwao',
    steps: ['QR scan karo', 'File upload karo', 'Counter par paisa do', 'Print le lo'],
    rates: 'Rate',
    upi: 'UPI se paisa bhej sakte ho',
    payCounter: 'Paisa counter par bhi de sakte ho',
    wa: 'WhatsApp par file mat bhejo — QR scan karo',
    privacy: 'Aapka number private rehta hai',
  },
  en: {
    scan: 'SCAN ME',
    title: 'Send your file, get it printed',
    steps: ['Scan the QR', 'Upload your file', 'Pay at the counter', 'Collect the print'],
    rates: 'Rates',
    upi: 'You can also pay by UPI',
    payCounter: 'Cash payment at the counter is fine too',
    wa: 'No WhatsApp file sending — just scan',
    privacy: 'Your phone number stays private',
  },
};

/**
 * @param {object} o shopName, shopQr (data URL), upiQr (data URL), bw, colour, lang, showRates, size
 */
function buildPosterHtml(o = {}) {
  const lang = o.lang === 'en' ? 'en' : 'hi';
  const c = COPY[lang];
  const size = o.size === 'A5' ? 'A5' : 'A4';
  const showRates = o.showRates !== false;
  const showUpi = !!o.upiQr;
  const accent = '#7E03FC';
  const deep = '#5314E7';
  const ink = '#171126';

  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><style>
    @page { size: ${size}; margin: 0; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: 'Segoe UI', Arial, sans-serif;
      color: ${ink};
      background: #fff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: 100%; min-height: ${size === 'A5' ? '210mm' : '297mm'};
      padding: ${size === 'A5' ? '9mm' : '12mm'};
      display: flex; flex-direction: column; align-items: center; text-align: center;
    }
    .brand { display: flex; align-items: center; justify-content: center; gap: 8px; font-size: ${size === 'A5' ? 16 : 20}px; font-weight: 900; letter-spacing: .02em; }
    .brand .dot { width: 10px; height: 10px; border-radius: 50%; background: ${accent}; }
    .brand span { color: ${accent}; text-transform: uppercase; letter-spacing: .1em; font-size: .78em; }
    .shop { margin-top: 6px; font-size: ${size === 'A5' ? 15 : 19}px; color: #4b4560; font-weight: 700; }
    .kicker { margin-top: ${size === 'A5' ? '5mm' : '8mm'}; font-size: ${size === 'A5' ? 10 : 12}px; letter-spacing: .28em; color: ${accent}; font-weight: 800; }
    h1 { margin: 2mm 0 0; font-size: ${size === 'A5' ? 24 : 33}px; line-height: 1.08; letter-spacing: -0.02em; max-width: 92%; }
    .qr-card {
      margin: ${size === 'A5' ? '5mm' : '8mm'} 0 ${size === 'A5' ? '4mm' : '6mm'};
      border: 3px solid ${deep};
      border-radius: 20px;
      padding: ${size === 'A5' ? '5mm' : '7mm'};
      background: #fff;
      box-shadow: 0 0 0 6px #f1eaff;
    }
    .qr-card img { display: block; width: ${size === 'A5' ? '52mm' : '70mm'}; height: ${size === 'A5' ? '52mm' : '70mm'}; }
    .steps { display: grid; grid-template-columns: 1fr 1fr; gap: ${size === 'A5' ? '2.5mm' : '3.5mm'}; width: 100%; max-width: 150mm; }
    .step { display: flex; align-items: center; gap: 8px; background: #f6f1ff; border-radius: 12px; padding: ${size === 'A5' ? '2.6mm 3mm' : '3mm 4mm'}; font-size: ${size === 'A5' ? 10.5 : 12.5}px; font-weight: 700; text-align: left; }
    .step b { width: ${size === 'A5' ? 17 : 20}px; height: ${size === 'A5' ? 17 : 20}px; border-radius: 6px; background: ${accent}; color: #fff; display: grid; place-items: center; font-size: .82em; flex: none; }
    .rates { margin-top: ${size === 'A5' ? '4mm' : '6mm'}; display: inline-flex; gap: 4mm; align-items: center; background: #f1eaff; border-radius: 999px; padding: ${size === 'A5' ? '2mm 5mm' : '2.5mm 6mm'}; font-size: ${size === 'A5' ? 11 : 13}px; font-weight: 700; color: ${deep}; }
    .rates b { color: ${ink}; }
    .upi { margin-top: ${size === 'A5' ? '4mm' : '6mm'}; display: flex; align-items: center; gap: 4mm; justify-content: center; }
    .upi img { width: ${size === 'A5' ? '22mm' : '28mm'}; height: ${size === 'A5' ? '22mm' : '28mm'}; }
    .upi .txt { text-align: left; font-size: ${size === 'A5' ? 9.5 : 11.5}px; color: #4b4560; line-height: 1.45; }
    .upi .txt b { display: block; font-size: ${size === 'A5' ? 11 : 13}px; color: ${ink}; }
    .foot { margin-top: auto; padding-top: ${size === 'A5' ? '4mm' : '6mm'}; color: #8b82a3; font-size: ${size === 'A5' ? 9 : 11}px; line-height: 1.6; }
    .foot b { color: #4b4560; }
  </style></head><body>
    <div class="sheet">
      <div class="brand"><span class="dot"></span>Print<span>Smart</span> Arena</div>
      <div class="shop">${esc(o.shopName || 'Print Shop')}</div>

      <div class="kicker">${c.scan}</div>
      <h1>${c.title}</h1>

      <div class="qr-card"><img src="${o.shopQr || ''}" alt="Shop QR"></div>

      <div class="steps">
        ${c.steps.map((s, i) => `<div class="step"><b>${i + 1}</b>${s}</div>`).join('')}
      </div>

      ${showRates ? `<div class="rates">${c.rates}: <b>B/W ₹${esc(o.bw)}</b> / page · <b>Colour ₹${esc(o.colour)}</b> / page</div>` : ''}

      ${showUpi ? `<div class="upi"><img src="${o.upiQr}" alt="UPI QR"><div class="txt"><b>${c.upi}</b>${c.payCounter}</div></div>` : `<div class="foot" style="margin-top:${size === 'A5' ? '3mm' : '4mm'}"><b>${c.payCounter}</b></div>`}

      <div class="foot">${c.wa}<br>${c.privacy} · PrintSmart Arena</div>
    </div>
  </body></html>`;
}

module.exports = { buildPosterHtml };
