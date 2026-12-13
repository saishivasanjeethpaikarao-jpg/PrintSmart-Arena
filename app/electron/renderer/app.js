// PrintSmart Arena shop UI logic.
// Queue-first design: one hero order, aggregated alerts, optional batch printing.
'use strict';

const $ = (id) => document.getElementById(id);
const api = window.psa || null;

const THEME_META = {
  violet: { label: 'Violet', trio: ['#7E3AFC', '#440499', '#FBD7E6'] },
  blue: { label: 'Cobalt', trio: ['#1558CB', '#030407', '#DAFF24'] },
  green: { label: 'Emerald', trio: ['#608F63', '#000000', '#39FF88'] },
  orange: { label: 'Tape Orange', trio: ['#FD4E00', '#FFD91A', '#000000'] },
  pink: { label: 'Orchid', trio: ['#E7B0DE', '#400B49', '#FF5A0A'] },
};

let S = {
  shopName: 'My Print Shop',
  bw: 2,
  colour: 10,
  upiId: '',
  theme: 'violet',
  darkMode: true,
  language: 'en',
  printer: '',
  sound: true,
  setupDone: false,
  baseUrl: '',
  version: '',
  serverError: '',
};
let orders = [];
let seenPending = new Set();
let firstLoad = true;
let soundOn = true;
let wStep = 1;
let wizardFrom = 'setup';
let batchMode = false;
let selected = new Set();
let batchRunning = false;
let pollTimer = null;

// ---------------- i18n ----------------

const T = {
  en: {
    setupTitle: 'Shop Setup',
    shopName: 'Shop name',
    rates: 'Rates (₹ per page)',
    look: 'Shop look',
    darkMode: 'Dark',
    upiId: 'UPI ID (optional)',
    upiHint: 'Customers can pay by UPI on their phone. Confirm the payment on your soundbox.',
    printer: 'Select printer',
    printerHint: 'Approve prints on this printer.',
    testPrint: '🖨 Test Print',
    qrTitle: 'Your Shop QR',
    qrHint: 'Stick it on the counter. Customers scan it to send files.',
    copy: 'Copy',
    poster: '🖨 Print QR Poster',
    back: '← Back',
    next: 'Next →',
    finish: 'Start ✓',
    pending: 'New Orders',
    waitingPrint: 'Waiting to Print',
    doneToday: 'Printed Today',
    collected: 'Collected',
    settings: 'Settings',
    myQr: 'My QR',
    nowServing: 'NOW SERVING',
    queue: 'Orders',
    selectMode: 'Select / batch',
    empty: 'No orders yet. A customer scans the QR and uploads a file.',
    cancel: 'Cancel',
    ok: 'OK',
    approve: '✅ Approve = Print',
    reject: '✕ Reject',
    printNow: '🖨 Print now',
    retry: '↻ Retry print',
    markDone: '✓ Mark done',
    done: '✓ Done',
    newOrders: 'New orders',
    printing: 'Printing',
    printOk: '✓ Printed',
    printFail: 'Print failed',
    noPrinter: 'No printer found in Windows.',
    testOk: '✓ Test page sent to printer.',
    testFail: 'Test print failed',
    confirmReject: 'Reject this order?',
    rejectBody: 'The customer will not be printed. This cannot be undone.',
    yesReject: 'Yes, reject',
    copied: 'Link copied',
    offline: 'Local server is not running.',
    updateReady: 'Update ready',
    install: 'Install update',
    noOrdersSelected: 'Select at least one order',
    batchDone: 'Batch finished',
    rate: 'rate',
    pages: 'pages',
    copies: 'copies',
    customer: 'Customer',
    order: 'Order',
    paidHint: 'Take payment first, then press Approve.',
    openPage: 'Open customer page',
    testPhone: 'Open this link on a phone on the same Wi-Fi',
    serverOffline: 'Server offline',
    restartApp: 'Restart the app. If it still fails, call support.',
    printerMissing: 'Printer not found. Choose it again in Settings.',
    connecting: 'Connecting…',
    updateAvailable: 'Update available',
    updateNone: 'App is up to date.',
    appVersion: 'Version',
  },
  hi: {
    setupTitle: 'Dukaan Setup',
    shopName: 'Dukaan ka naam',
    rates: 'Rate (₹ per page)',
    look: 'Dukaan ka look',
    darkMode: 'Dark',
    upiId: 'UPI ID (optional)',
    upiHint: 'Customer phone par UPI se paisa bhej sakta hai. Paisa aaya ya nahi, soundbox par confirm karo.',
    printer: 'Printer chuno',
    printerHint: 'Approve dabate hi isi printer par print hoga.',
    testPrint: '🖨 Test Print',
    qrTitle: 'Aapka Shop QR',
    qrHint: 'Counter par lagao. Customer scan karke file bhejega.',
    copy: 'Copy',
    poster: '🖨 QR Poster Print Karo',
    back: '← Peeche',
    next: 'Aage →',
    finish: 'Shuru Karo ✓',
    pending: 'Naye Order',
    waitingPrint: 'Print Baaki',
    doneToday: 'Aaj Print Hue',
    collected: 'Paisa Aaya',
    settings: 'Settings',
    myQr: 'Mera QR',
    nowServing: 'ABHI KA ORDER',
    queue: 'Saare Order',
    selectMode: 'Select / batch',
    empty: 'Abhi koi order nahi. Customer QR scan karke file bhejega.',
    cancel: 'Cancel',
    ok: 'OK',
    approve: '✅ Approve = Print',
    reject: '✕ Mana Karo',
    printNow: '🖨 Print karo',
    retry: '↻ Dobara print',
    markDone: '✓ Ho gaya',
    done: '✓ Ho gaya',
    newOrders: 'Naye order',
    printing: 'Print ho raha',
    printOk: '✓ Print ho gaya',
    printFail: 'Print nahi hua',
    noPrinter: 'Windows me koi printer nahi mila.',
    testOk: '✓ Test page printer ko bheja.',
    testFail: 'Test print fail',
    confirmReject: 'Is order ko mana karein?',
    rejectBody: 'Customer ka print nahi hoga. Wapas nahi hoga.',
    yesReject: 'Haan, mana karo',
    copied: 'Link copy ho gaya',
    offline: 'Local server band hai.',
    updateReady: 'Update taiyar hai',
    install: 'Update install karo',
    noOrdersSelected: 'Kam se kam ek order chuno',
    batchDone: 'Batch poora hua',
    rate: 'rate',
    pages: 'pages',
    copies: 'copies',
    customer: 'Customer',
    order: 'Order',
    paidHint: 'Pehle paisa lo, phir Approve dabao.',
    openPage: 'Customer page kholo',
    testPhone: 'Isi Wi-Fi ke phone par yeh link kholo',
    serverOffline: 'Server band hai',
    restartApp: 'App restart karo. Phir bhi na chale to support ko call karo.',
    printerMissing: 'Printer nahi mila. Settings me dobara chuno.',
    connecting: 'Connect ho raha…',
    updateAvailable: 'Update available',
    updateNone: 'App latest hai.',
    appVersion: 'Version',
  },
};
const t = (key) => (T[S.language] || T.en)[key] || T.en[key] || key;

// ---------------- basics ----------------

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
const tokenNo = (n) => '#' + String(n || 0).padStart(3, '0');
const isToday = (iso) => {
  if (!iso) return false;
  const d = new Date(iso);
  const n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
};

let toastTimer = null;
function toast(msg, kind = '') {
  const el = $('toast');
  el.textContent = msg;
  el.className = 'toast ' + kind;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 4200);
}

function modal(title, body, okLabel) {
  return new Promise((resolve) => {
    $('modalTitle').textContent = title;
    $('modalBody').textContent = body || '';
    $('modalOk').textContent = okLabel || t('ok');
    $('modal').classList.remove('hidden');
    const close = (val) => {
      $('modal').classList.add('hidden');
      $('modalOk').onclick = null;
      $('modalCancel').onclick = null;
      resolve(val);
    };
    $('modalOk').onclick = () => close(true);
    $('modalCancel').onclick = () => close(false);
  });
}

let audioCtx = null;
function unlockAudio() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch {}
}
function beep() {
  if (!soundOn) return;
  try {
    unlockAudio();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    [880, 1174, 880].forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.frequency.value = freq;
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      gain.gain.setValueAtTime(0.2, now + i * 0.18);
      osc.start(now + i * 0.18);
      osc.stop(now + i * 0.18 + 0.16);
    });
  } catch {}
}
document.addEventListener('click', unlockAudio, { once: true });

function applyTheme() {
  const theme = THEME_META[S.theme] ? S.theme : 'violet';
  document.body.className = `${S.darkMode ? 'dark' : 'light'} theme-${theme}`;
}

function applyLang() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key) el.textContent = t(key);
  });
  $('langBtn').textContent = S.language === 'en' ? 'हिंदी' : 'English';
  $('soundBtn').textContent = soundOn ? '🔔' : '🔕';
  $('wNext').textContent = wStep === 3 ? t('finish') : t('next');
}

async function loadSettings() {
  if (api) {
    Object.assign(S, await api.getSettings());
  } else {
    banner('Desktop app me chalao (browser demo mode).', 'info');
  }
  soundOn = S.sound !== false;
  applyTheme();
  applyLang();
  $('shopLabel').textContent = S.shopName;
  updatePrinterChip();
  updateLinkChip();
  if (!S.setupDone) openWizard('setup');
}

async function saveSettings(patch) {
  if (!api) return S;
  Object.assign(S, await api.saveSettings(patch));
  applyTheme();
  applyLang();
  $('shopLabel').textContent = S.shopName;
  updatePrinterChip();
  updateLinkChip();
  return S;
}

function updatePrinterChip() {
  $('printerName').textContent = S.printer ? S.printer.split(',').slice(-1)[0].slice(0, 18) : 'Default';
}
function updateLinkChip() {
  $('linkText').textContent = S.baseUrl ? S.baseUrl.replace(/^https?:\/\//, '') : t('serverOffline');
}

function banner(html, kind = '') {
  const el = $('banner');
  el.className = 'banner ' + kind;
  el.innerHTML = html;
  el.classList.remove('hidden');
}
function hideBanner() {
  $('banner').classList.add('hidden');
}

// ---------------- orders ----------------

function pendingOrders() {
  return orders.filter((o) => o.status === 'Pending').sort((a, b) => new Date(a.created) - new Date(b.created));
}
function waitingOrders() {
  return orders.filter((o) => o.status === 'Approved' || o.status === 'PrintFailed');
}

async function refreshOrders() {
  if (!api) return;
  try {
    orders = await api.orders.list();
    const pending = pendingOrders();
    const fresh = pending.filter((o) => !seenPending.has(o.id));
    if (fresh.length && !firstLoad) {
      beep();
      const total = fresh.reduce((a, o) => a + (o.price || 0), 0);
      const msg = `${fresh.length} ${t('newOrders')} · ₹${total}`;
      api.notify('PrintSmart Arena', msg);
      toast('🔔 ' + msg);
    }
    pending.forEach((o) => seenPending.add(o.id));
    firstLoad = false;
    document.title = pending.length ? `(${pending.length}) PrintSmart Arena` : 'PrintSmart Arena';
    render();
  } catch (err) {
    banner(`${esc(t('offline'))} ${esc(err.message || '')}`, '');
  }
}

function orderMeta(o) {
  const totalPages = (o.copies || 1) * (o.pages || 1);
  return `${esc(o.file)} · ${o.copies} × ${o.pages} = ${totalPages} pages · ${esc(o.colour)} · ₹${esc(o.rate)}/page`;
}

function renderHero() {
  const next = pendingOrders()[0];
  if (!next) {
    $('heroWrap').classList.add('hidden');
    $('heroOrder').innerHTML = '';
    return;
  }
  $('heroWrap').classList.remove('hidden');
  $('heroToken').textContent = tokenNo(next.tokenNo);
  $('heroOrder').innerHTML = `
    <div class="hero-main">
      <div class="hero-top">
        <span class="hero-token-big">${tokenNo(next.tokenNo)} · ${esc(next.customer)}</span>
        <span class="hero-price">₹${esc(next.price)}</span>
      </div>
      <div class="hero-name">${esc(next.file)}</div>
      <div class="hero-meta">${next.copies} × ${next.pages} = ${(next.copies || 1) * (next.pages || 1)} pages · ${esc(next.colour)} · ₹${esc(next.rate)}/page
        ${next.phone ? ' · 📞 ' + esc(next.phone) : ''}</div>
    </div>
    <div class="hero-actions">
      <button class="approve-huge" data-action="approve-print" data-id="${next.id}">${t('approve')}</button>
      <button class="reject-huge" data-action="reject" data-id="${next.id}">${t('reject')}</button>
    </div>
    <div class="hero-hint">${t('paidHint')}</div>`;
}

function rowActions(o) {
  if (o.status === 'Pending') {
    return `<button class="big primary" data-action="approve-print" data-id="${o.id}">${t('approve')}</button>
            <button class="big ghost" data-action="reject" data-id="${o.id}">${t('reject')}</button>`;
  }
  if (o.status === 'Approved') {
    return `<button class="big primary" data-action="print" data-id="${o.id}">${t('printNow')}</button>
            <button class="big ghost" data-action="reject" data-id="${o.id}">${t('reject')}</button>`;
  }
  if (o.status === 'PrintFailed') {
    return `<button class="big primary" data-action="print" data-id="${o.id}">${t('retry')}</button>
            <button class="big ghost" data-action="done" data-id="${o.id}">${t('markDone')}</button>`;
  }
  if (o.status === 'Printed') {
    return `<button class="big ghost" data-action="done" data-id="${o.id}">${t('done')}</button>`;
  }
  return '';
}

function renderQueue() {
  const hero = pendingOrders()[0];
  const rest = orders.filter((o) => !hero || o.id !== hero.id);
  $('empty').classList.toggle('hidden', orders.length > 0);
  $('orders').innerHTML = rest
    .map(
      (o) => `<div class="order ${o.status === 'Pending' ? 'new' : ''}">
        ${batchMode && o.status === 'Pending' ? `<input class="check" type="checkbox" data-check="${o.id}" ${selected.has(o.id) ? 'checked' : ''}>` : ''}
        <div class="token">${tokenNo(o.tokenNo)}</div>
        <div class="info">
          <div class="name">${esc(o.customer)}${o.phone ? ' · ' + esc(o.phone) : ''}</div>
          <div class="meta">${orderMeta(o)}</div>
        </div>
        <div class="price">₹${esc(o.price)}</div>
        <span class="badge ${esc(o.status)}">${esc(o.status)}</span>
        <div class="actions">${rowActions(o)}</div>
      </div>`
    )
    .join('');
}

function renderStats() {
  const pending = pendingOrders();
  const waiting = waitingOrders();
  const printedToday = orders.filter((o) => (o.printedAt || o.finishedAt) && isToday(o.printedAt || o.finishedAt) && (o.status === 'Printed' || o.status === 'Done'));
  const money = printedToday.reduce((a, o) => a + (o.price || 0), 0);
  $('stPending').textContent = pending.length;
  $('stWaiting').textContent = waiting.length;
  $('stDone').textContent = printedToday.length;
  $('stMoney').textContent = '₹' + money;
}

function render() {
  renderStats();
  renderHero();
  renderQueue();
  renderBatchBar();
}

// ---------------- actions ----------------

async function act(id, action) {
  try {
    await api.orders.act(id, action);
    await refreshOrders();
    return true;
  } catch (err) {
    toast(err.message || 'Error', 'bad');
    return false;
  }
}

async function approveAndPrint(id) {
  if (batchRunning) return;
  batchRunning = true;
  try {
    const ok = await act(id, 'approve');
    if (!ok) return;
    toast(t('printing') + '…');
    const result = await api.printOrder(id);
    await refreshOrders();
    if (result.ok) toast(t('printOk'), 'good');
    else if (result.needsPrinter) {
      toast(t('printerMissing'), 'bad');
      openWizard('printer');
    } else {
      toast(`${t('printFail')}: ${result.reason || ''}${result.fallbackOpened ? ' (file khul gayi — Ctrl+P dabao)' : ''}`, 'bad');
    }
  } catch (err) {
    toast(err.message || 'Error', 'bad');
  } finally {
    batchRunning = false;
  }
}

async function printExisting(id) {
  if (batchRunning) return;
  batchRunning = true;
  try {
    toast(t('printing') + '…');
    const result = await api.printOrder(id);
    await refreshOrders();
    if (result.ok) toast(t('printOk'), 'good');
    else if (result.needsPrinter) {
      toast(t('printerMissing'), 'bad');
      openWizard('printer');
    } else toast(`${t('printFail')}: ${result.reason || ''}`, 'bad');
  } finally {
    batchRunning = false;
  }
}

async function rejectOrder(id) {
  const yes = await modal(t('confirmReject'), t('rejectBody'), t('yesReject'));
  if (yes) act(id, 'reject');
}

function renderBatchBar() {
  $('batchBar').classList.toggle('hidden', !batchMode);
  $('batchInfo').textContent = `${selected.size} selected`;
  $('batchPrint').disabled = !selected.size || batchRunning;
}

async function runBatch() {
  if (batchRunning) return toast('Already printing…', 'bad');
  const ids = [...selected];
  if (!ids.length) return toast(t('noOrdersSelected'), 'bad');
  batchRunning = true;
  let okCount = 0;
  let failCount = 0;
  try {
    for (let i = 0; i < ids.length; i += 1) {
      $('batchInfo').textContent = `${t('printing')} ${i + 1}/${ids.length}…`;
      const id = ids[i];
      try {
        await api.orders.act(id, 'approve');
        const r = await api.printOrder(id);
        if (r.ok) okCount += 1;
        else failCount += 1;
      } catch {
        failCount += 1;
      }
      await refreshOrders();
    }
    toast(`${t('batchDone')}: ${okCount} ✓ ${failCount ? '/ ' + failCount + ' ✕' : ''}`, failCount ? 'bad' : 'good');
    selected.clear();
    batchMode = false;
    $('selectMode').checked = false;
  } finally {
    batchRunning = false;
    render();
  }
}

// ---------------- wizard ----------------

async function loadPrinters() {
  const sel = $('wPrinter');
  sel.innerHTML = '<option value="">Windows default printer</option>';
  if (!api) return;
  const printers = await api.listPrinters();
  printers.forEach((p) => {
    const opt = document.createElement('option');
    opt.value = p.name;
    opt.textContent = p.displayName + (p.isDefault ? ' ★ default' : '');
    if (p.name === S.printer) opt.selected = true;
    sel.appendChild(opt);
  });
  if (!printers.length) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = t('noPrinter');
    sel.appendChild(opt);
  }
}

function renderSwatches() {
  const box = $('themeSwatches');
  box.innerHTML = '';
  Object.entries(THEME_META).forEach(([theme, meta]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch ' + (S.theme === theme ? 'selected' : '');
    b.dataset.theme = theme;
    b.style.background = `linear-gradient(135deg, ${meta.trio[0]} 0 40%, ${meta.trio[1]} 40% 70%, ${meta.trio[2]} 70% 100%)`;
    b.title = meta.label;
    b.onclick = () => {
      S.theme = theme;
      applyTheme();
      renderSwatches();
    };
    box.appendChild(b);
  });
}

function setStep(n) {
  wStep = n;
  document.querySelectorAll('.wstep').forEach((el) => el.classList.toggle('hidden', Number(el.dataset.step) !== n));
  document.querySelectorAll('.steps-dots span').forEach((el, i) => el.classList.toggle('on', i < n));
  $('wBack').style.visibility = n === 1 ? 'hidden' : 'visible';
  applyLang();
}

async function openWizard(from = 'settings') {
  wizardFrom = from;
  $('wizard').classList.remove('hidden');
  $('main').classList.add('hidden');
  $('wClose').classList.toggle('hidden', from === 'setup');
  $('wShopName').value = S.shopName;
  $('wBw').value = S.bw;
  $('wColour').value = S.colour;
  $('wUpiId').value = S.upiId || '';
  $('wDark').checked = !!S.darkMode;
  $('testResult').textContent = '';
  renderSwatches();
  await loadPrinters();
  await loadQr();
  setStep(from === 'printer' ? 2 : from === 'qr' ? 3 : 1);
}

function closeWizard() {
  if (wizardFrom === 'setup') return;
  $('wizard').classList.add('hidden');
  $('main').classList.remove('hidden');
}

async function loadQr() {
  if (!api) return;
  try {
    const { dataUrl, url } = await api.getQr();
    $('wQr').src = dataUrl;
    $('wLink').textContent = url;
  } catch {
    $('wLink').textContent = S.baseUrl || 'offline';
  }
}

async function copyLink() {
  const text = $('wLink').textContent || S.baseUrl;
  try {
    await navigator.clipboard.writeText(text);
    toast(t('copied'), 'good');
  } catch {
    const range = document.createRange();
    range.selectNodeContents($('wLink'));
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    document.execCommand('copy');
    toast(t('copied'), 'good');
  }
}

async function printPoster() {
  const qr = $('wQr').src;
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    @page { size: A4; margin: 12mm; }
    body { font-family: 'Segoe UI', Arial, sans-serif; text-align: center; color: #171126; }
    .brand { font-size: 30px; font-weight: 900; letter-spacing: .5px; }
    .brand span { color: #7E03FC; }
    h1 { font-size: 42px; margin: 10px 0 2px; }
    .sub { font-size: 22px; color: #444; margin-bottom: 10px; }
    .qr { width: 330px; height: 330px; margin: 10px auto; padding: 14px; background: #fff; border: 4px solid #5314E7; border-radius: 18px; }
    .steps { font-size: 21px; margin: 12px 0; line-height: 1.7; }
    .rates { display: inline-block; background: #f1eaff; border-radius: 14px; padding: 12px 24px; font-size: 20px; margin-top: 8px; }
    .note { color: #666; font-size: 15px; margin-top: 14px; }
  </style></head><body>
    <div class="brand">▲ Print<span>Smart</span> Arena</div>
    <h1>📱 Scan karo, print karwao</h1>
    <div class="sub">${esc(S.shopName)}</div>
    <img class="qr" src="${qr}">
    <div class="steps">1. Phone se QR scan karo<br>2. File upload karo (PDF / Photo)<br>3. Counter par paisa do aur print lo</div>
    <div class="rates">B/W ₹${esc(S.bw)}/page · Colour ₹${esc(S.colour)}/page</div>
    <div class="note">WhatsApp par file mat bhejo — QR scan karo. Aapka number private rahega.</div>
  </body></html>`;
  const r = await api.printPoster(html);
  if (!r.ok) toast(`${t('printFail')}: ${r.reason || ''}`, 'bad');
}

// ---------------- events ----------------

document.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const { action, id } = btn.dataset;
  btn.disabled = true;
  try {
    if (action === 'approve-print') await approveAndPrint(id);
    else if (action === 'print') await printExisting(id);
    else if (action === 'reject') await rejectOrder(id);
    else if (action === 'done') await act(id, 'done');
  } finally {
    btn.disabled = false;
  }
});

document.addEventListener('change', (e) => {
  const check = e.target.closest('input[data-check]');
  if (!check) return;
  if (check.checked) selected.add(check.dataset.check);
  else selected.delete(check.dataset.check);
  renderBatchBar();
});

$('selectMode').addEventListener('change', () => {
  batchMode = $('selectMode').checked;
  selected.clear();
  render();
});
$('batchCancel').addEventListener('click', () => {
  batchMode = false;
  selected.clear();
  $('selectMode').checked = false;
  render();
});
$('batchPrint').addEventListener('click', runBatch);

$('settingsBtn').addEventListener('click', () => openWizard('settings'));
$('qrBtn').addEventListener('click', () => openWizard('qr'));
$('printerChip').addEventListener('click', () => openWizard('printer'));
$('linkChip').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(S.baseUrl);
    toast(t('copied'), 'good');
  } catch {
    toast(S.baseUrl);
  }
});
$('langBtn').addEventListener('click', async () => {
  S.language = S.language === 'en' ? 'hi' : 'en';
  await saveSettings({ language: S.language });
  render();
});
$('soundBtn').addEventListener('click', async () => {
  soundOn = !soundOn;
  await saveSettings({ sound: soundOn });
  if (soundOn) beep();
  applyLang();
});

$('wClose').addEventListener('click', closeWindowWizard);
function closeWindowWizard() {
  closeWizard();
}
$('wBack').addEventListener('click', () => setStep(Math.max(1, wStep - 1)));
$('wNext').addEventListener('click', async () => {
  if (wStep === 1) {
    if (!$('wShopName').value.trim()) return toast(t('shopName') + '?', 'bad');
    await saveSettings({
      shopName: $('wShopName').value.trim(),
      bw: Number($('wBw').value) || 0,
      colour: Number($('wColour').value) || 0,
      upiId: $('wUpiId').value.trim(),
      theme: S.theme,
      darkMode: $('wDark').checked,
    });
    setStep(2);
  } else if (wStep === 2) {
    await saveSettings({ printer: $('wPrinter').value });
    await loadQr();
    setStep(3);
  } else {
    await saveSettings({ setupDone: true });
    closeWizard();
    await refreshOrders();
  }
});
$('testPrint').addEventListener('click', async () => {
  $('testResult').textContent = '…';
  const r = await api.printTest();
  $('testResult').textContent = r.ok ? t('testOk') : `${t('testFail')}: ${r.reason || ''}`;
});
$('copyLink').addEventListener('click', copyLink);
$('posterBtn').addEventListener('click', printPoster);

if (api) api.update.onReady((version) => {
  banner(`${esc(t('updateReady'))} (${esc(version)}) <button id="installUpdate" class="pill">${esc(t('install'))}</button>`, 'info');
  const b = $('installUpdate');
  if (b) b.onclick = () => api.update.install();
});

// ---------------- boot ----------------

(async () => {
  await loadSettings();
  if (S.serverError) {
    banner(`⚠ ${esc(t('serverOffline'))}: ${esc(S.serverError)}<br><small>${esc(t('restartApp'))}</small>`, '');
  }
  await refreshOrders();
  pollTimer = setInterval(refreshOrders, 3000);
  window.addEventListener('focus', refreshOrders);
})();
