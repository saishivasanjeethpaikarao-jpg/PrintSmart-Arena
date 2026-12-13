// PrintSmart Arena shop UI logic.
// App shell: rail navigation + Counter / History / Settings / Help + first-run welcome.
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
  pin: { enabled: false, type: 'pin' },
  trial: { active: true, daysLeft: 30 },
  siteUrl: 'https://printsmart.arenaai.in',
};
let unlocked = false;
let orders = [];
let seenPending = new Set();
let firstLoad = true;
let soundOn = true;
let wStep = 1;
let wizardFrom = 'setup';
let batchMode = false;
let selected = new Set();
let batchRunning = false;
let activeId = null;
let pollTimer = null;
let currentView = 'counter';
let historyFilter = 'today';
let lastOrdersJson = '';

// ---------------- i18n ----------------

const T = {
  en: {
    navCounter: 'Counter', navHistory: 'History', navSettings: 'Settings', navHelp: 'Help',
    welcomeTitle: 'Bring your print shop online', welcomeSub: 'The customer scans a QR, sends the file, you press Approve and it prints. Three short steps first.',
    welcomeStep1: 'Shop details and rates', welcomeStep2: 'Choose printer, test print', welcomeStep3: 'Print the QR poster',
    welcomeStart: 'Start (2 minutes)', welcomeHelp: 'Read the guide first', welcomeNote: '30-day free trial. Small monthly plan after that.',
    setupTitle: 'Shop Setup', shopName: 'Shop name', rates: 'Rates (₹ per page)', look: 'Shop look', darkMode: 'Dark',
    upiId: 'UPI ID (optional)', upiHint: 'Customers can pay by UPI on their phone. Confirm the payment on your soundbox.',
    printer: 'Select printer', selectPrinter: 'Printer', printerHint: 'Approve prints on this printer.', testPrint: 'Test Print',
    qrTitle: 'Your Shop QR', qrHint: 'Stick it on the counter. Customers scan it to send files.', copy: 'Copy', poster: 'Print QR Poster',
    back: '← Back', next: 'Next →', finish: 'Start',
    pending: 'New Orders', waitingPrint: 'Waiting to Print', doneToday: 'Printed Today', collected: 'Collected',
    settings: 'Settings', myQr: 'My QR', nowServing: 'ACTIVE JOB', queue: 'Orders', selectMode: 'Batch',
    empty: 'No orders yet. A customer scans the QR and uploads a file.',
    cancel: 'Cancel', ok: 'OK', approve: 'Approve = Print', reject: 'Reject', printNow: 'Print now', retry: 'Retry print', markDone: 'Mark done', done: 'Done',
    newOrders: 'New orders', printing: 'Printing', printOk: 'Printed', printFail: 'Print failed',
    noPrinter: 'No printer found in Windows.', testOk: 'Test page sent to printer.', testFail: 'Test print failed',
    confirmReject: 'Reject this order?', rejectBody: 'The customer will not be printed. This cannot be undone.', yesReject: 'Yes, reject',
    copied: 'Link copied', offline: 'Local server is not running.', updateReady: 'Update ready', install: 'Install update',
    noOrdersSelected: 'Select at least one order', batchDone: 'Batch finished',
    paidHint: 'Take payment first, then press Approve.',
    serverOffline: 'Server offline', restartApp: 'Restart the app. If it still fails, call support.',
    printerMissing: 'Printer not found. Choose it again in Settings.',
    soundOn: 'Sound on', soundOff: 'Sound off',
    noOrderTitle: 'No order selected', noOrderText: 'New orders appear here automatically.',
    file: 'File', bill: 'Bill', time: 'Time', customer: 'Customer', token: 'Token', type: 'Type', price: 'Price', status: 'Status', pages: 'Pages', orders: 'Orders',
    statusPending: 'New', statusApproved: 'Ready to print', statusFailed: 'Print failed', statusPrinted: 'Printed', statusDone: 'Done', statusRejected: 'Rejected',
    localServer: 'Local server', version: 'Version',
    today: 'Today', week: '7 days', all: 'All', historyEmpty: 'No orders in this period.',
    shopDetails: 'Shop details', save: 'Save', saved: 'Saved', lookHint: 'Theme and dark/light only change how it looks. Orders are not affected.',
    appInfo: 'App info', checkUpdate: 'Check update', updateNone: 'App is up to date.', updateOffline: 'Updates work in the installed app only.',
    helpSetup: 'Setup (first time)', helpSetup1: 'Settings → shop name and rates → Save.', helpSetup2: 'Choose printer → Test Print. A test page must print.', helpSetup3: 'My QR → Print QR Poster. Stick it on the counter.', helpSetup4: 'Customer scans it from a phone on the same Wi-Fi.',
    helpDaily: 'Daily work', helpDaily1: 'A new order beeps and appears with a token number.', helpDaily2: 'Take the money. Then press the big Approve = Print.', helpDaily3: 'If printing fails, press Retry print. The file stays safe.',
    helpProblems: 'If something goes wrong', helpProb1: 'Phone page does not open? Same Wi-Fi + allow the app in Windows Firewall.', helpProb2: 'Printer not working? Settings → Test Print, reinstall the driver.', helpProb3: 'Order did not print? Retry print; the file opens as fallback.', helpProb4: 'Everything failing? Restart the app. Orders are saved.',
    helpSupport: 'Support', helpSupportText: 'WhatsApp support Hindi/English. Remote setup help available.',
  },
  hi: {
    navCounter: 'Counter', navHistory: 'History', navSettings: 'Settings', navHelp: 'Madad',
    welcomeTitle: 'Dukaan ko digital banao', welcomeSub: 'Customer QR scan karega, file bhejega, aap Approve dabao aur print. Pehle 3 chhote steps.',
    welcomeStep1: 'Dukaan details aur rate', welcomeStep2: 'Printer chuno, test print', welcomeStep3: 'QR poster print karo',
    welcomeStart: 'Shuru karo (2 minute)', welcomeHelp: 'Pehle guide padho', welcomeNote: '30 din free trial. Uske baad chhota monthly plan.',
    setupTitle: 'Dukaan Setup', shopName: 'Dukaan ka naam', rates: 'Rate (₹ per page)', look: 'Dukaan ka look', darkMode: 'Dark',
    upiId: 'UPI ID (optional)', upiHint: 'Customer phone par UPI se paisa bhej sakta hai. Paisa aaya ya nahi, soundbox par confirm karo.',
    printer: 'Printer chuno', selectPrinter: 'Printer', printerHint: 'Approve dabate hi isi printer par print hoga.', testPrint: 'Test Print',
    qrTitle: 'Aapka Shop QR', qrHint: 'Counter par lagao. Customer scan karke file bhejega.', copy: 'Copy', poster: 'QR Poster Print Karo',
    back: '← Peeche', next: 'Aage →', finish: 'Shuru Karo',
    pending: 'Naye Order', waitingPrint: 'Print Baaki', doneToday: 'Aaj Print Hue', collected: 'Paisa Aaya',
    settings: 'Settings', myQr: 'Mera QR', nowServing: 'ABHI KA ORDER', queue: 'Saare Order', selectMode: 'Batch',
    empty: 'Abhi koi order nahi. Customer QR scan karke file bhejega.',
    cancel: 'Cancel', ok: 'OK', approve: 'Approve = Print', reject: 'Mana Karo', printNow: 'Print karo', retry: 'Dobara print', markDone: 'Ho gaya', done: 'Ho gaya',
    newOrders: 'Naye order', printing: 'Print ho raha', printOk: 'Print ho gaya', printFail: 'Print nahi hua',
    noPrinter: 'Windows me koi printer nahi mila.', testOk: 'Test page printer ko bheja.', testFail: 'Test print fail',
    confirmReject: 'Is order ko mana karein?', rejectBody: 'Customer ka print nahi hoga. Wapas nahi hoga.', yesReject: 'Haan, mana karo',
    copied: 'Link copy ho gaya', offline: 'Local server band hai.', updateReady: 'Update taiyar hai', install: 'Update install karo',
    noOrdersSelected: 'Kam se kam ek order chuno', batchDone: 'Batch poora hua',
    paidHint: 'Pehle paisa lo, phir Approve dabao.',
    serverOffline: 'Server band hai', restartApp: 'App restart karo. Phir bhi na chale to support ko call karo.',
    printerMissing: 'Printer nahi mila. Settings me dobara chuno.',
    soundOn: 'Sound on', soundOff: 'Sound off',
    noOrderTitle: 'Koi order select nahi', noOrderText: 'Naye order yahan aapne aap aate hain.',
    file: 'File', bill: 'Bill', time: 'Time', customer: 'Customer', token: 'Token', type: 'Type', price: 'Price', status: 'Status', pages: 'Pages', orders: 'Orders',
    statusPending: 'Naya', statusApproved: 'Print baaki', statusFailed: 'Print fail', statusPrinted: 'Print hua', statusDone: 'Ho gaya', statusRejected: 'Mana kiya',
    localServer: 'Local server', version: 'Version',
    today: 'Aaj', week: '7 din', all: 'Sab', historyEmpty: 'Is time me koi order nahi.',
    shopDetails: 'Dukaan details', save: 'Save karo', saved: 'Save ho gaya', lookHint: 'Theme aur dark/light sirf dikhne ke liye hai. Order par asar nahi.',
    appInfo: 'App info', checkUpdate: 'Update check karo', updateNone: 'App latest hai.', updateOffline: 'Update sirf installed app me chalta hai.',
    helpSetup: 'Setup (pehli baar)', helpSetup1: 'Settings → dukaan ka naam aur rate → Save.', helpSetup2: 'Printer chuno → Test Print. Test page print hona chahiye.', helpSetup3: 'My QR → Print QR Poster. Counter par chipkao.', helpSetup4: 'Customer usi Wi-Fi ke phone se scan kare.',
    helpDaily: 'Roz ka kaam', helpDaily1: 'Naya order sound ke saath token number ke saath aata hai.', helpDaily2: 'Paisa lo. Phir bada Approve = Print dabao.', helpDaily3: 'Print fail ho to Dobara print. File safe rehti hai.',
    helpProblems: 'Problem aaye to', helpProb1: 'Phone par page nahi khulta? Same Wi-Fi + Windows Firewall me Allow.', helpProb2: 'Printer nahi chalta? Settings → Test Print, driver reinstall karo.', helpProb3: 'Order print nahi hua? Dobara print dabao, file khul jayegi.', helpProb4: 'Sab fail? App restart karo. Orders saved rehte hain.',
    helpSupport: 'Support', helpSupportText: 'WhatsApp support Hindi/English. Remote setup help available.',
  },
};
const t = (key) => (T[S.language] || T.en)[key] || T.en[key] || key;

const STATUS_KEYS = { Pending: 'statusPending', Approved: 'statusApproved', PrintFailed: 'statusFailed', Printed: 'statusPrinted', Done: 'statusDone', Rejected: 'statusRejected' };
const statusLabel = (status) => t(STATUS_KEYS[status] || 'statusPending');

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
function toast(text, kind = '') {
  const el = $('toast');
  el.textContent = text;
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
  document.documentElement.lang = S.language === 'hi' ? 'hi' : 'en';
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key && t(key)) el.textContent = t(key);
  });
  $('langBtn').textContent = S.language === 'en' ? 'हिंदी' : 'English';
  $('soundBtn').textContent = soundOn ? t('soundOn') : t('soundOff');
  $('wNext').textContent = wStep === 3 ? t('finish') : t('next');
}

async function loadSettings() {
  if (api) Object.assign(S, await api.getSettings());
  else banner('Open this inside the desktop app.', 'info');
  soundOn = S.sound !== false;
  applyTheme();
  applyLang();
  $('shopLabel').textContent = S.shopName;
  $('railShop').textContent = S.shopName;
  $('railVersion').textContent = 'v' + (S.version || '1.0.0');
  updatePrinterChip();
  updateLinkChip();
  updateStatusbar();
  applyTrialBanner();
  if (!S.setupDone) setView('welcome');
  else if (S.trial && S.trial.active === false) setView('plan', true);
  else setView('counter');
}

function applyTrialBanner() {
  const trial = S.trial || { active: true, daysLeft: 30 };
  $('navPlan').classList.toggle('hidden', !!trial.active);
  if (trial.active === false) {
    banner(`${esc(t('trialExpired'))} <button id="goPlan" class="pill">${esc(t('navPlan'))}</button>`, 'info');
    const b = $('goPlan');
    if (b) b.onclick = () => setView('plan', true);
  } else if (trial.daysLeft <= 7) {
    banner(`${esc(t('trialLeft'))}: ${trial.daysLeft}`, 'info');
  }
}

async function saveSettings(patch) {
  if (!api) return S;
  Object.assign(S, await api.saveSettings(patch));
  applyTheme();
  applyLang();
  $('shopLabel').textContent = S.shopName;
  $('railShop').textContent = S.shopName;
  updatePrinterChip();
  updateLinkChip();
  return S;
}

function updatePrinterChip() {
  $('printerName').textContent = S.printer ? S.printer.slice(0, 32) : 'Default printer';
}
function updateLinkChip() {
  $('linkText').textContent = S.baseUrl ? S.baseUrl.replace(/^https?:\/\//, '') : t('serverOffline');
  $('sbLink').textContent = S.baseUrl || '';
}
function updateStatusbar() {
  $('sbServer').textContent = S.serverError ? `${t('localServer')}: ${t('serverOffline')}` : `${t('localServer')}: online`;
  $('sbVersion').textContent = `${t('version')} ${S.version || '1.0.0'}`;
}
function banner(html, kind = '') {
  const el = $('banner');
  el.className = 'banner ' + kind;
  el.innerHTML = html;
  el.classList.remove('hidden');
}

// ---------------- views ----------------

async function setView(view, force = false) {
  if (!force && (view === 'settings' || view === 'history') && S.pin && S.pin.enabled && !unlocked) {
    const ok = await askUnlock();
    if (!ok) return;
  }
  currentView = view;
  document.querySelectorAll('.view').forEach((el) => el.classList.toggle('hidden', el.id !== 'view-' + view));
  document.querySelectorAll('.nav-item').forEach((el) => el.classList.toggle('active', el.dataset.view === view));
  if (view === 'history') renderHistory();
  if (view === 'settings') refreshSettingsPage();
  if (view === 'counter') renderCounter();
}

function askSecret(title) {
  return new Promise((resolve) => {
    $('modalTitle').textContent = title;
    $('modalBody').innerHTML = '<input id="askSecretInput" type="password" class="modal-input" maxlength="64" autocomplete="off">';
    $('modalOk').textContent = t('ok');
    $('modal').classList.remove('hidden');
    setTimeout(() => {
      const el = $('askSecretInput');
      if (el) el.focus();
    }, 50);
    const close = (val) => {
      $('modal').classList.add('hidden');
      $('modalOk').onclick = null;
      $('modalCancel').onclick = null;
      resolve(val);
    };
    $('modalOk').onclick = () => close($('askSecretInput').value);
    $('modalCancel').onclick = () => close(null);
    $('askSecretInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') $('modalOk').click();
    });
  });
}

async function askUnlock() {
  let wrong = false;
  for (;;) {
    const secret = await askSecret(wrong ? t('wrongPin') : t('enterPin'));
    if (secret === null) return false;
    const ok = await api.pin.unlock(secret);
    if (ok) {
      unlocked = true;
      return true;
    }
    wrong = true;
  }
}

async function refreshSettingsPage() {
  $('wShopName').value = S.shopName;
  $('wBw').value = S.bw;
  $('wColour').value = S.colour;
  $('wUpiId').value = S.upiId || '';
  $('wDark').checked = !!S.darkMode;
  $('pinType').value = (S.pin && S.pin.type) || 'pin';
  $('posterLang').value = S.posterLang || 'hi';
  $('posterSize').value = S.posterSize || 'A4';
  $('posterRates').checked = S.posterShowRates !== false;
  $('posterUpi').checked = S.posterShowUpi !== false;
  $('appInfoLine').textContent = `PrintSmart Arena v${S.version || '1.0.0'}`;
  renderSwatches();
  await loadPrinters();
  await loadQr();
}

// ---------------- orders ----------------

function pendingOrders() {
  return orders.filter((o) => o.status === 'Pending').sort((a, b) => new Date(a.created) - new Date(b.created));
}
function waitingOrders() {
  return orders.filter((o) => o.status === 'Approved' || o.status === 'PrintFailed');
}
function activeOrder() {
  if (activeId) {
    const found = orders.find((o) => o.id === activeId);
    if (found) return found;
  }
  return pendingOrders()[0] || waitingOrders()[0] || orders[0] || null;
}

async function refreshOrders() {
  if (!api) return;
  try {
    const list = await api.orders.list();
    const json = JSON.stringify(list);
    // Render only when something actually changed: keeps the UI snappy.
    if (json === lastOrdersJson) return;
    lastOrdersJson = json;
    orders = list;
    const pending = pendingOrders();
    const fresh = pending.filter((o) => !seenPending.has(o.id));
    if (fresh.length && !firstLoad) {
      beep();
      const total = fresh.reduce((a, o) => a + (o.price || 0), 0);
      const text = `${fresh.length} ${t('newOrders')} · ₹${total}`;
      api.notify('PrintSmart Arena', text);
      toast(text);
    }
    pending.forEach((o) => seenPending.add(o.id));
    firstLoad = false;
    document.title = pending.length ? `(${pending.length}) PrintSmart Arena` : 'PrintSmart Arena';
    $('navPending').textContent = pending.length;
    render();
  } catch (err) {
    banner(`${esc(t('offline'))} ${esc(err.message || '')}`, '');
  }
}

function renderStats() {
  const pending = pendingOrders();
  const waiting = waitingOrders();
  const printedToday = orders.filter((o) => (o.printedAt || o.finishedAt) && isToday(o.printedAt || o.finishedAt) && (o.status === 'Printed' || o.status === 'Done'));
  $('stPending').textContent = pending.length;
  $('stWaiting').textContent = waiting.length;
  $('stDone').textContent = printedToday.length;
  $('stMoney').textContent = '₹' + printedToday.reduce((a, o) => a + (o.price || 0), 0);
  $('queueCount').textContent = orders.length;
}

function renderQueue() {
  $('empty').classList.toggle('hidden', orders.length > 0);
  const active = activeOrder();
  // Cap the DOM rows; a long history lives in the History tab.
  $('orders').innerHTML = orders
    .slice(0, 200)
    .map(
      (o) => `<div class="qrow ${o.status} ${active && o.id === active.id ? 'active' : ''}" data-open="${o.id}">
        ${batchMode && o.status === 'Pending' ? `<input type="checkbox" class="check" data-check="${o.id}" ${selected.has(o.id) ? 'checked' : ''}>` : ''}
        <span class="qtoken">${tokenNo(o.tokenNo)}</span>
        <span class="qmain"><b>${esc(o.customer)}</b><small>${esc(o.file)} · ${o.copies}×${o.pages} · ${esc(o.colour)}</small></span>
        <span class="qprice">₹${esc(o.price)}</span>
        <span class="status ${o.status}"><i></i>${statusLabel(o.status)}</span>
      </div>`
    )
    .join('');
}

function detailActions(o) {
  if (o.status === 'Pending') {
    return `<button class="btn-approve" data-action="approve-print" data-id="${o.id}">${t('approve')}</button>
            <button class="btn-quiet" data-action="reject" data-id="${o.id}">${t('reject')}</button>`;
  }
  if (o.status === 'Approved') {
    return `<button class="btn-approve" data-action="print" data-id="${o.id}">${t('printNow')}</button>
            <button class="btn-quiet" data-action="reject" data-id="${o.id}">${t('reject')}</button>`;
  }
  if (o.status === 'PrintFailed') {
    return `<button class="btn-approve" data-action="print" data-id="${o.id}">${t('retry')}</button>
            <button class="btn-quiet" data-action="done" data-id="${o.id}">${t('markDone')}</button>`;
  }
  if (o.status === 'Printed') return `<button class="btn-quiet" data-action="done" data-id="${o.id}">${t('done')}</button>`;
  return '';
}

function renderDetail() {
  const o = activeOrder();
  if (!o) {
    $('heroToken').textContent = '---';
    $('heroOrder').innerHTML = `<div class="detail-empty"><h3>${t('noOrderTitle')}</h3><p>${t('noOrderText')}</p></div>`;
    return;
  }
  activeId = o.id;
  $('heroToken').textContent = tokenNo(o.tokenNo);
  const totalPages = (o.copies || 1) * (o.pages || 1);
  $('heroOrder').innerHTML = `
    <div class="detail-top">
      <div class="detail-price">₹${esc(o.price)}</div>
      <span class="status ${o.status}"><i></i>${statusLabel(o.status)}</span>
    </div>
    <div class="detail-name">${esc(o.customer)}${o.phone ? `<span class="detail-phone">${esc(o.phone)}</span>` : ''}</div>
    <dl class="detail-meta">
      <div><dt>${t('file')}</dt><dd>${esc(o.file)}</dd></div>
      <div><dt>${t('bill')}</dt><dd>${o.copies} × ${o.pages} = ${totalPages} pages · ${esc(o.colour)} · ₹${esc(o.rate)}/page</dd></div>
      <div><dt>${t('time')}</dt><dd>${new Date(o.created).toLocaleTimeString()}</dd></div>
    </dl>
    <div class="detail-actions">${detailActions(o)}</div>
    ${o.status === 'Pending' ? `<p class="detail-hint">${t('paidHint')}</p>` : ''}`;
}

function renderBatchBar() {
  $('batchBar').classList.toggle('hidden', !batchMode);
  $('batchInfo').textContent = `${selected.size} selected`;
  $('batchPrint').disabled = !selected.size || batchRunning;
}

function renderCounter() {
  renderStats();
  renderQueue();
  renderDetail();
  renderBatchBar();
}

function renderHistory() {
  const now = Date.now();
  const cutoff = historyFilter === 'today' ? new Date(new Date().setHours(0, 0, 0, 0)).getTime() : historyFilter === 'week' ? now - 7 * 24 * 60 * 60 * 1000 : 0;
  const list = orders.filter((o) => (Date.parse(o.created) || 0) >= cutoff);
  const paid = list.filter((o) => o.status === 'Printed' || o.status === 'Done');
  $('hCount').textContent = list.length;
  $('hPages').textContent = list.reduce((a, o) => a + (o.copies || 1) * (o.pages || 1), 0);
  $('hMoney').textContent = '₹' + paid.reduce((a, o) => a + (o.price || 0), 0);
  $('historyEmpty').classList.toggle('hidden', list.length > 0);
  $('historyBody').innerHTML = list
    .map(
      (o) => `<tr>
        <td class="num">${tokenNo(o.tokenNo)}</td>
        <td>${esc(o.customer)}</td>
        <td class="file-cell" title="${esc(o.file)}">${esc(o.file)}</td>
        <td class="num">${(o.copies || 1) * (o.pages || 1)}</td>
        <td>${esc(o.colour)}</td>
        <td class="num money">₹${esc(o.price)}</td>
        <td><span class="status ${o.status}"><i></i>${statusLabel(o.status)}</span></td>
        <td class="num time">${new Date(o.created).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
      </tr>`
    )
    .join('');
}

function render() {
  if (currentView === 'counter') renderCounter();
  else if (currentView === 'history') renderHistory();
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
      setView('settings');
    } else toast(`${t('printFail')}: ${result.reason || ''}${result.fallbackOpened ? ' (file opened — press Ctrl+P)' : ''}`, 'bad');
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
      setView('settings');
    } else toast(`${t('printFail')}: ${result.reason || ''}`, 'bad');
  } finally {
    batchRunning = false;
  }
}

async function rejectOrder(id) {
  const yes = await modal(t('confirmReject'), t('rejectBody'), t('yesReject'));
  if (yes) act(id, 'reject');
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
    toast(`${t('batchDone')}: ${okCount} ok${failCount ? ` / ${failCount} failed` : ''}`, failCount ? 'bad' : 'good');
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
  if (!api) return;
  const printers = await api.listPrinters();
  for (const sel of [$('wPrinter'), $('zPrinter')]) {
    if (!sel) continue;
    sel.innerHTML = '<option value="">Windows default printer</option>';
    printers.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.name;
      opt.textContent = p.displayName + (p.isDefault ? ' (default)' : '');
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
}

function renderSwatches() {
  const html = Object.entries(THEME_META)
    .map(
      ([theme, meta]) =>
        `<button type="button" class="swatch ${S.theme === theme ? 'selected' : ''}" data-theme="${theme}" title="${meta.label}" style="background:linear-gradient(135deg, ${meta.trio[0]} 0 40%, ${meta.trio[1]} 40% 70%, ${meta.trio[2]} 70% 100%)"></button>`
    )
    .join('');
  for (const box of [$('themeSwatches'), $('zSwatches')]) if (box) box.innerHTML = html;
}

function setStep(n) {
  wStep = n;
  document.querySelectorAll('.wstep').forEach((el) => el.classList.toggle('hidden', Number(el.dataset.step) !== n));
  document.querySelectorAll('.steps-dots span').forEach((el, i) => el.classList.toggle('on', i < n));
  $('wBack').style.visibility = n === 1 ? 'hidden' : 'visible';
  applyLang();
}

async function openWizard(from = 'setup') {
  wizardFrom = from;
  $('wizard').classList.remove('hidden');
  $('wClose').classList.toggle('hidden', from === 'setup');
  $('zShopName').value = S.shopName;
  $('zBw').value = S.bw;
  $('zColour').value = S.colour;
  $('zUpiId').value = S.upiId || '';
  $('zDark').checked = !!S.darkMode;
  $('zTestResult').textContent = '';
  renderSwatches();
  await loadPrinters();
  await loadQr();
  setStep(1);
}

function closeWizard() {
  if (wizardFrom === 'setup') return;
  $('wizard').classList.add('hidden');
}

async function loadQr() {
  if (!api) return;
  try {
    const info = await api.getQr();
    for (const id of ['wLink', 'zLink']) if ($(id)) $(id).textContent = info.url;
  } catch {
    for (const id of ['wLink', 'zLink']) if ($(id)) $(id).textContent = S.baseUrl || 'offline';
  }
  try {
    const p = await api.poster.preview();
    if (p && p.ok) for (const id of ['wQr', 'zQr']) if ($(id)) $(id).src = p.dataUrl;
  } catch {}
}

async function copyLink(which) {
  const el = $(which === 'wizard' ? 'zLink' : 'wLink');
  const text = (el && el.textContent) || S.baseUrl;
  try {
    await navigator.clipboard.writeText(text);
    toast(t('copied'), 'good');
  } catch {
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    document.execCommand('copy');
    toast(t('copied'), 'good');
  }
}

async function printPoster() {
  const r = await api.poster.print();
  if (!r.ok) toast(`${t('printFail')}: ${r.reason || ''}`, 'bad');
}

// ---------------- events ----------------

$('railNav').addEventListener('click', (e) => {
  const btn = e.target.closest('.nav-item');
  if (btn) setView(btn.dataset.view);
});

document.addEventListener('click', async (e) => {
  const swatch = e.target.closest('.swatch');
  if (swatch) {
    S.theme = swatch.dataset.theme;
    applyTheme();
    renderSwatches();
    return;
  }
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

$('orders').addEventListener('click', (e) => {
  if (e.target.closest('input[data-check]')) return;
  const row = e.target.closest('[data-open]');
  if (!row) return;
  activeId = row.dataset.open;
  render();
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

$('historyFilters').addEventListener('click', (e) => {
  const f = e.target.closest('.filter');
  if (!f) return;
  historyFilter = f.dataset.filter;
  document.querySelectorAll('#historyFilters .filter').forEach((b) => b.classList.toggle('active', b === f));
  renderHistory();
});

$('settingsBtn').addEventListener('click', () => setView('settings'));
$('qrBtn').addEventListener('click', () => setView('settings'));
$('printerChip').addEventListener('click', () => setView('settings'));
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

$('welcomeStart').addEventListener('click', () => openWizard('setup'));
$('welcomeHelp').addEventListener('click', () => setView('help'));

$('saveShop').addEventListener('click', async () => {
  await saveSettings({
    shopName: $('wShopName').value.trim() || S.shopName,
    bw: Number($('wBw').value) || 0,
    colour: Number($('wColour').value) || 0,
    upiId: $('wUpiId').value.trim(),
    theme: S.theme,
    darkMode: $('wDark').checked,
  });
  $('saveShopMsg').textContent = t('saved');
  setTimeout(() => ($('saveShopMsg').textContent = ''), 2500);
});
$('testPrint').addEventListener('click', async () => {
  $('testResult').textContent = '…';
  const r = await api.printTest();
  $('testResult').textContent = r.ok ? t('testOk') : `${t('testFail')}: ${r.reason || ''}`;
});
$('wPrinter').addEventListener('change', () => saveSettings({ printer: $('wPrinter').value }));
$('copyLink').addEventListener('click', () => copyLink('settings'));
$('posterBtn').addEventListener('click', printPoster);
for (const [id, key] of Object.entries({ posterLang: 'posterLang', posterSize: 'posterSize', posterRates: 'posterShowRates', posterUpi: 'posterShowUpi' })) {
  $(id).addEventListener('change', async () => {
    const el = $(id);
    await saveSettings({ [key]: el.type === 'checkbox' ? el.checked : el.value });
    await loadQr();
  });
}
$('savePin').addEventListener('click', async () => {
  const secret = $('pinSecret').value;
  if (secret !== $('pinConfirm').value) return pinMsg(t('mismatch'), true);
  const r = await api.pin.set({ type: $('pinType').value, secret });
  if (r.ok) {
    unlocked = true;
    S.pin = { enabled: true, type: $('pinType').value };
    $('pinSecret').value = '';
    $('pinConfirm').value = '';
    pinMsg(t('saved'), false);
  } else pinMsg(r.reason || 'Error', true);
});
$('removePin').addEventListener('click', async () => {
  const current = await askSecret(t('enterPin'));
  if (current === null) return;
  const r = await api.pin.clear(current);
  if (r.ok) {
    S.pin = { enabled: false, type: 'pin' };
    pinMsg(t('saved'), false);
  } else pinMsg(r.reason || 'Error', true);
});
$('buyPlan').addEventListener('click', () => api.openSite());
$('openCounter').addEventListener('click', () => setView('counter', true));
function pinMsg(text, bad) {
  const el = $('pinMsg');
  el.textContent = text;
  el.style.color = bad ? 'var(--bad)' : 'var(--ok)';
  setTimeout(() => (el.textContent = ''), 3000);
}
$('checkUpdate').addEventListener('click', async () => {
  const r = await api.update.check();
  $('updateMsg').textContent = r.ok ? `${t('version')} ${r.version}` : r.reason || t('updateOffline');
});

$('wClose').addEventListener('click', closeWizard);
$('wBack').addEventListener('click', () => setStep(Math.max(1, wStep - 1)));
$('wNext').addEventListener('click', async () => {
  if (wStep === 1) {
    if (!$('zShopName').value.trim()) return toast(t('shopName') + '?', 'bad');
    await saveSettings({
      shopName: $('zShopName').value.trim(),
      bw: Number($('zBw').value) || 0,
      colour: Number($('zColour').value) || 0,
      upiId: $('zUpiId').value.trim(),
      theme: S.theme,
      darkMode: $('zDark').checked,
    });
    setStep(2);
  } else if (wStep === 2) {
    await saveSettings({ printer: $('zPrinter').value });
    await loadQr();
    setStep(3);
  } else {
    await saveSettings({ setupDone: true });
    closeWizard();
    setView('counter');
    await refreshOrders();
  }
});
$('zTestPrint').addEventListener('click', async () => {
  $('zTestResult').textContent = '…';
  const r = await api.printTest();
  $('zTestResult').textContent = r.ok ? t('testOk') : `${t('testFail')}: ${r.reason || ''}`;
});
$('zCopyLink').addEventListener('click', () => copyLink('wizard'));
$('zPoster').addEventListener('click', printPoster);

if (api)
  api.update.onReady((version) => {
    banner(`${esc(t('updateReady'))} (${esc(version)}) <button id="installUpdate" class="pill">${esc(t('install'))}</button>`, 'info');
    const b = $('installUpdate');
    if (b) b.onclick = () => api.update.install();
  });

// ---------------- boot ----------------

(async () => {
  await loadSettings();
  if (S.serverError) banner(`${esc(t('serverOffline'))} ${esc(S.serverError)} — ${esc(t('restartApp'))}`, '');
  await refreshOrders();
  pollTimer = setInterval(refreshOrders, 3000);
  window.addEventListener('focus', refreshOrders);
})();
