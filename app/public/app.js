// PrintSmart Arena customer upload page logic.
'use strict';

const $ = (id) => document.getElementById(id);

const T = {
  hi: {
    sendTitle: 'File bhejo',
    yourName: 'Aapka naam',
    phone: 'Phone (optional)',
    file: 'File (PDF / Photo)',
    fileHint: 'PDF, JPG, PNG · max 25 MB',
    copies: 'Copies',
    pages: 'Pages',
    pagesHint: 'PDF me kitne page hain? Pata na ho to 1 rakho — counter par check ho jayega.',
    type: 'Type',
    bw: 'Black & White',
    colour: 'Colour',
    price: 'Price',
    priceHint: 'Final price counter par confirm hoga.',
    send: 'Send to shop →',
    privacy: '🔒 File print ke baad delete ho jayegi. Aapka phone number shop ke alawa kisi ko nahi dikhega.',
    newOrder: 'Naya order',
    footer: 'Payment counter par',
    chooseFile: '📄 Tap karke file chuno',
    shopClosed: 'Shop se connection nahi hai. Shop ke Wi-Fi me connect ho?',
    uploading: 'Upload ho raha hai…',
    sent: 'Order shop tak pahunch gaya!',
    pendingText: 'Shop ne order liya. Paisa counter par do, print ke baad file le lo.',
    approvedText: 'Print ho raha hai… thoda ruko.',
    printedText: '✅ Print ho gaya! Counter se apni copy le lo.',
    failedText: 'Printer me dikkat aayi. Shop wale ko dikhao.',
    rejectedText: 'Shop ne order mana kar diya. Naya order banao.',
    needFile: 'Pehle file chuno.',
    badSize: 'File 25 MB se badi hai. Choti file bhejo.',
    badType: 'Sirf PDF, JPG ya PNG file bhejo.',
    badName: 'Apna naam likho.',
    failed: 'Kuch gadbad hui. Dobara try karo.',
    errTooBig: 'File 25 MB se badi hai.',
    errType: 'Sirf PDF, JPG ya PNG bhejo.',
    errBroken: 'File kharab lag rahi hai. Dusri file try karo.',
    errNoFile: 'Pehle file chuno.',
    token: 'Token',
    upiPay: '📲 UPI se paisa bhejo',
  },
  en: {
    sendTitle: 'Send your file',
    yourName: 'Your name',
    phone: 'Phone (optional)',
    file: 'File (PDF / Photo)',
    fileHint: 'PDF, JPG, PNG · max 25 MB',
    copies: 'Copies',
    pages: 'Pages',
    pagesHint: 'How many pages in the PDF? Not sure? Keep 1 — the shop will check.',
    type: 'Type',
    bw: 'Black & White',
    colour: 'Colour',
    price: 'Price',
    priceHint: 'Final price is confirmed at the counter.',
    send: 'Send to shop →',
    privacy: '🔒 Files are deleted after printing. Your phone number stays private.',
    newOrder: 'New order',
    footer: 'Pay at the counter',
    chooseFile: '📄 Tap to choose a file',
    shopClosed: "Can't reach the shop. Connect to the shop's Wi-Fi?",
    uploading: 'Uploading…',
    sent: 'Order reached the shop!',
    pendingText: 'The shop has your order. Pay at the counter and collect the print.',
    approvedText: 'Printing… please wait.',
    printedText: '✅ Printed! Collect your copy at the counter.',
    failedText: 'Printer problem. Please show this to the shop.',
    rejectedText: 'The shop rejected this order. Please make a new one.',
    needFile: 'Choose a file first.',
    badSize: 'File is over 25 MB. Send a smaller one.',
    badType: 'Only PDF, JPG or PNG files.',
    badName: 'Please enter your name.',
    failed: 'Something went wrong. Please try again.',
    errTooBig: 'File is over 25 MB.',
    errType: 'Only PDF, JPG or PNG files.',
    errBroken: 'This file looks broken. Try another one.',
    errNoFile: 'Choose a file first.',
    token: 'Token',
    upiPay: '📲 Pay with UPI',
  },
};

let lang = 'hi';
const t = (k) => T[lang][k] || T.hi[k] || k;

let shop = { name: 'Print Shop', bw: 2, colour: 10 };
let colourMode = 'bw';
let currentOrder = null;
let pollTimer = null;

function applyLang() {
  document.documentElement.lang = lang === 'hi' ? 'hi' : 'en';
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key && t(key)) el.textContent = t(key);
  });
  $('langBtn').textContent = lang === 'hi' ? 'English' : 'हिंदी';
  if (!$('file').files.length) $('fileLabel').textContent = t('chooseFile');
  updatePrice();
}

function updatePrice() {
  const copies = Math.max(1, Number($('copies').value) || 1);
  const pages = Math.max(1, Number($('pages').value) || 1);
  const rate = colourMode === 'colour' ? shop.colour : shop.bw;
  $('price').textContent = '₹' + Math.round(copies * pages * rate * 100) / 100;
}

function msg(text, kind = '') {
  const el = $('msg');
  el.textContent = text || '';
  el.className = 'msg ' + kind;
}

function plainError(serverError) {
  const e = String(serverError || '');
  if (/25 MB|too big|large/i.test(e)) return t('errTooBig');
  if (/PDF, PNG or JPG|allowed/i.test(e)) return t('errType');
  if (/broken|real PDF/i.test(e)) return t('errBroken');
  if (/choose a file/i.test(e)) return t('errNoFile');
  return t('failed');
}

async function loadShop() {
  try {
    const r = await fetch('/api/shop');
    if (r.ok) shop = await r.json();
  } catch {}
  $('shopName').textContent = shop.name || 'Print Shop';
  $('shopRates').textContent = `B/W ₹${shop.bw}/page · Colour ₹${shop.colour}/page`;
  updatePrice();
}

function validateFile(file) {
  if (!file) return t('needFile');
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (!['pdf', 'png', 'jpg', 'jpeg'].includes(ext)) return t('badType');
  if (file.size > 25 * 1024 * 1024) return t('badSize');
  return '';
}

function renderBill(o) {
  const totalPages = (o.copies || 1) * (o.pages || 1);
  const parts = [];
  if (o.copies > 1) parts.push(`${o.copies} copies`);
  parts.push(`${o.pages} pages`);
  $('billLine').textContent = `₹${o.price} = ${parts.join(' × ')} × ₹${o.rate}  (${totalPages} pages ${o.colour})`;
}

function renderUpi(o) {
  const a = $('upiPay');
  if (!shop.upiId) {
    a.classList.add('hidden');
    return;
  }
  const params = new URLSearchParams({
    pa: shop.upiId,
    pn: shop.name || 'Print Shop',
    am: String(o.price),
    cu: 'INR',
    tn: `Print ${'#' + String(o.tokenNo || 0).padStart(3, '0')}`,
  });
  a.href = 'upi://pay?' + params.toString();
  a.textContent = t('upiPay') + ' ₹' + o.price;
  a.classList.remove('hidden');
}

async function send() {
  const file = $('file').files[0];
  const err = validateFile(file);
  if (err) return msg(err, 'bad');
  if (!$('customer').value.trim()) return msg(t('badName'), 'bad');

  const fd = new FormData();
  fd.append('customer', $('customer').value.trim());
  fd.append('phone', $('phone').value.trim());
  fd.append('copies', $('copies').value);
  fd.append('pages', $('pages').value);
  fd.append('colour', colourMode);
  fd.append('file', file);

  $('sendBtn').disabled = true;
  msg(t('uploading'));
  try {
    const r = await fetch('/api/orders', { method: 'POST', body: fd });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) {
      msg(plainError(body.error), 'bad');
      return;
    }
    currentOrder = { id: body.id, token: body.token };
    $('formCard').classList.add('hidden');
    $('statusCard').classList.remove('hidden');
    $('tokenNo').textContent = '#' + String(body.tokenNo || 0).padStart(3, '0');
    $('statusPrice').textContent = '₹' + body.price;
    $('statusBadge').textContent = 'Pending';
    $('statusBadge').className = 'badge';
    $('statusTitle').textContent = t('sent');
    $('statusText').textContent = t('pendingText');
    renderBill(body);
    renderUpi(body);
    pollStatus();
    pollTimer = setInterval(pollStatus, 4000);
  } catch {
    msg(t('shopClosed'), 'bad');
  } finally {
    $('sendBtn').disabled = false;
  }
}

async function pollStatus() {
  if (!currentOrder) return;
  try {
    const r = await fetch(`/api/orders/${currentOrder.id}?token=${encodeURIComponent(currentOrder.token)}`);
    if (!r.ok) return;
    const o = await r.json();
    $('statusBadge').textContent = o.status;
    $('statusBadge').className = 'badge ' + o.status;
    $('statusPrice').textContent = '₹' + o.price;
    if (o.rate) renderBill(o);
    const map = {
      Pending: ['pendingText', false],
      Approved: ['approvedText', false],
      PrintFailed: ['failedText', false],
      Printed: ['printedText', true],
      Done: ['printedText', true],
      Rejected: ['rejectedText', true],
    };
    const [key, stop] = map[o.status] || ['pendingText', false];
    $('statusText').textContent = t(key);
    if (stop && pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  } catch {}
}

function resetForm() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
  currentOrder = null;
  $('statusCard').classList.add('hidden');
  $('formCard').classList.remove('hidden');
  $('upiPay').classList.add('hidden');
  $('billLine').textContent = '';
  $('file').value = '';
  $('fileBox').classList.remove('has-file');
  $('fileLabel').textContent = t('chooseFile');
  msg('');
  updatePrice();
}

$('langBtn').addEventListener('click', () => {
  lang = lang === 'hi' ? 'en' : 'hi';
  applyLang();
});
$('file').addEventListener('change', () => {
  const f = $('file').files[0];
  if (!f) return;
  $('fileLabel').textContent = `${f.name} · ${(f.size / 1024 / 1024).toFixed(1)} MB`;
  $('fileBox').classList.add('has-file');
});
['copies', 'pages'].forEach((id) => $(id).addEventListener('input', updatePrice));
$('colourSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-colour]');
  if (!b) return;
  colourMode = b.dataset.colour;
  document.querySelectorAll('#colourSeg button').forEach((x) => x.classList.toggle('on', x === b));
  updatePrice();
});
$('sendBtn').addEventListener('click', send);
$('newOrder').addEventListener('click', resetForm);

applyLang();
loadShop();
