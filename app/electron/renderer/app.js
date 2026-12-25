// PrintSmart Arena shop UI logic (P3 Desktop Pro).
// App shell: rail navigation + Counter / History / Khata / Settings / Help + first-run welcome.
'use strict';

const $ = (id) => document.getElementById(id);
const api = window.psa || null;

const THEME_META = {
  violet: { label: 'Violet', color: '#7E3AFC' },
  blue: { label: 'Cobalt', color: '#2563EB' },
  green: { label: 'Emerald', color: '#15803D' },
  orange: { label: 'Terracotta', color: '#C2410C' },
  pink: { label: 'Rose', color: '#BE185D' },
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
  printerBw: '',
  printerColour: '',
  printerStatuses: [],
  sound: true,
  voiceAlert: false,
  rushMode: false,
  autoStart: false,
  updateChannel: 'latest',
  ownerWhatsapp: '',
  phone: '',
  setupDone: false,
  baseUrl: '',
  version: '',
  serverError: '',
  pin: { enabled: false, type: 'pin' },
  trial: { active: true, daysLeft: 30 },
  posterLang: 'hi',
  posterTemplate: 'standee',
  posterColor: '#4F46E5',
  posterTitle: '',
  posterSubtitle: '',
  posterShowRates: true,
  posterShowUpi: true,
  posterShowBrand: true,
  posterSize: 'A4',
  qrStyle: 'rounded',
  qrEye: 'rounded',
  qrBadge: '',
  siteUrl: 'https://print.arenaai.in',
  qrMode: 'lan',
  qrUrl: '',
  crashRecoveredCount: 0,
  cloud: {
    signedIn: false,
    email: '',
    shopName: '',
    branchId: '',
    branchName: '',
    qrMode: 'lan',
    qrUrl: '',
    lanUrl: '',
    cloudUrl: '',
    online: false,
    realtimeState: 'DISCONNECTED',
    lastSyncAt: '',
    lastError: '',
    pendingOutboxCount: 0,
  },
};
let settingsTab = 'shop';
let unlocked = false;
let currentRole = 'owner';
let staffPermissions = { khata: false, reports: false, settings: false, refunds: false };
function canStaff(perm) {
  return currentRole !== 'staff' || !!staffPermissions[perm];
}
function applyRoleGating() {
  const map = { history: 'reports', khata: 'khata', settings: 'settings' };
  document.querySelectorAll('.nav-item[data-view]').forEach((btn) => {
    const perm = map[btn.dataset.view];
    if (!perm) return;
    btn.style.display = canStaff(perm) ? '' : 'none';
  });
  const badge = $('roleBadge');
  if (badge) {
    const isStaff = currentRole === 'staff';
    badge.classList.toggle('hidden', !isStaff);
    badge.textContent = isStaff ? t('roleStaff') : '';
  }
  if (currentRole === 'staff') {
    if (currentView === 'history' && !canStaff('reports')) setView('counter', true);
    if (currentView === 'khata' && !canStaff('khata')) setView('counter', true);
    if (currentView === 'settings' && !canStaff('settings')) setView('counter', true);
  }
}
let orders = [];
let seenPending = new Set();
let firstLoad = true;
let soundOn = true;
let posterDual = false;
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
let offlineBanner = false;
let crashBannerDismissed = false;
let cloudBusy = false;
let lastKnownQrUrl = '';
let updateReadyVersion = '';
let updateState = {
  status: 'idle',
  version: '',
  notes: '',
  percent: 0,
  error: '',
  manualCheck: false,
};
let updateCardDismissed = false;
const UPI_STRICT_RE = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z0-9]{2,64}$/;
const isValidUpi = (v) => !v || UPI_STRICT_RE.test(v);
const POSTER_ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
let posterZoomMode = 'fit';
let posterZoom = 1;
let posterNaturalSize = { width: 794, height: 1123 };
let lastPosterHtml = '';
let upiQrSeq = 0;
let posterUpiSaveTimer = null;
let printersList = [];
let khataCustomers = [];
let khataQuery = '';
let countersList = [];
let counterHealth = {
  counterRole: 'primary',
  primaryUrl: '',
  primaryOnline: true,
  primaryOffline: false,
  manualTakeover: false,
  revoked: false,
  pairedCounterId: '',
  pairedCounters: [],
};
const jobPrinterOverrides = {};
const jobPaymentOverrides = {};
const OWNER_WHATSAPP = '+917842076378';
const PLAN_CATALOG_UI = {
  '1m': { id: '1m', titleKey: 'plan1mTitle', mrp: '₹149', price: '₹149', save: '' },
  '3m': { id: '3m', titleKey: 'plan3mTitle', mrp: '₹447', price: '₹399', save: '₹48' },
  '6m': { id: '6m', titleKey: 'plan6mTitle', mrp: '₹894', price: '₹699', save: '₹195' },
  '1y': { id: '1y', titleKey: 'plan1yTitle', mrp: '₹1,788', price: '₹1,199', save: '₹589' },
  lifetime_offline: { id: 'lifetime_offline', titleKey: 'planLifetimeTitle', mrp: '', price: 'Ask on WhatsApp', save: '' },
};
let licenseState = {
  state: 'TRIAL_ACTIVE',
  allowed: true,
  cloudAllowed: true,
  daysLeft: 30,
  plan: 'trial',
  machineCode: '',
  machineHash: '',
  reason: '',
  paidUntil: null,
  trialEnds: null,
  cloudUntil: null,
};
let planRefreshBusy = false;

// ---------------- i18n (EN / HI / TE strict key parity) ----------------

const T = {
  en: {
    navCounter: 'Counter', navHistory: 'History', navKhata: 'Khata', navSettings: 'Settings', navHelp: 'Help', navPlan: 'Plan',
    welcomeTitle: 'Bring your print shop online', welcomeSub: 'The customer scans a QR, sends the file, you press Approve and it prints. Three short steps first.',
    welcomeStep1: 'Shop details and rates', welcomeStep2: 'Choose printer, test print', welcomeStep3: 'Print the QR poster',
    welcomeStart: 'Start (2 minutes)', welcomeHelp: 'Read the guide first', welcomeNote: '30-day free trial. Small monthly plan after that.',
    bootLangTitle: 'Choose your language', bootLangSub: 'You can change it anytime in Settings.',
    bootLangSoon: 'Gujarati, Marathi, Tamil and Kannada are coming soon.',
    bootModeTitle: 'Dukaan ka counter, ek screen par',
    bootModeLocal: 'Local (Wi-Fi)', bootModeLocalSub: 'Bina internet chalao. Customer ka phone dukaan Wi-Fi se judega.',
    bootModeCloud: 'Cloud account', bootModeCloudSub: 'Online QR - customer kahin se bhi upload kare.',
    bootModeSkip: 'Baad me kar sakte ho', bootContinue: 'Continue',
    bootCloudGoogle: 'Google', bootCloudEmail: 'Email',
    bootCloudSignIn: 'Sign In', bootCloudSignUp: 'Create Account',
    bootCloudNeedFields: 'Enter email and password (6+ characters).',
    bootCloudSigningIn: 'Signing in…', bootCloudSignedIn: 'Cloud account connected.',
    bootCloudFailed: 'Could not sign in. You can continue with Local.',
    bootCloudConfirm: 'Check your email to confirm, then sign in.',
    bootDevicesTitle: 'Connect your devices', bootDevicesSub: 'Printers, Wi-Fi and cloud are checked live.',
    bootDevHub: 'Counter', bootDevBw: 'Printer (B/W)', bootDevColour: 'Printer (Colour)',
    bootDevWifi: 'Shop Wi-Fi', bootDevCloud: 'Internet / Cloud', bootDevUpi: 'UPI (optional)',
    bootDevNoPrinter: 'Printer on karo ya USB se jodo', bootDevPickPrinter: 'Settings me printer chuno',
    bootDevNoWifi: 'Wi-Fi same network par hona chahiye', bootDevCloudNoNet: 'Internet nahi hai',
    bootDevCloudLater: 'Baad me Settings se login karo', bootDevUpiLater: 'Settings me UPI ID daalo',
    bootDevOptional: 'Optional',
    bootDevWifiHint: 'Customer ka phone isi Wi-Fi par ho', bootDevUpiTip: 'Wizard step 1 me UPI ID daal sakte ho', bootRetry: 'Retry',
    bootReadyTitle: 'Sab taiyaar hai', bootReadyStart: 'Setup shuru karo', bootReadyCounter: 'Counter kholo',
    bootSummaryPrinters: 'printer ready', bootReadyNone: 'Koi device nahi mila - phir bhi chala sakte ho',
    devicesCheck: 'Device check', devicesCheckHint: 'Printer, Wi-Fi, cloud ek screen par.',
    setupTitle: 'Shop Setup', shopName: 'Shop name', rates: 'Rates (₹ per page)', look: 'Shop look', darkMode: 'Dark',
    upiId: 'UPI ID (optional)', upiHint: 'Customers can pay by UPI on their phone. Confirm the payment on your soundbox.',
    invalidUpi: 'Invalid UPI ID (example: name@okaxis)', invalidRates: 'Rates must be 0 or more.',
    printer: 'Select printer', selectPrinter: 'Printer', defaultPrinter: 'Default printer', printerHint: 'Approve prints directly on the right printer without popups.', testPrint: 'Test Print',
    printerRouting: 'Multi-Printer Routing', printerBwLabel: 'B/W Printer', printerColourLabel: 'Colour Printer', printerFallbackLabel: 'Default / Fallback Printer',
    alertsSystem: 'Alerts & Startup', ownerWhatsappLabel: 'Owner WhatsApp alert number', ownerWhatsappHint: 'Used as fallback for quick WhatsApp job updates & reminders.',
    updateChannelLabel: 'Update channel', channelStable: 'Stable (recommended)', channelBeta: 'Beta (early features)',
    autoStartLabel: 'Start automatically with Windows', voiceAlertLabel: 'Voice announcement on new orders',
    printerReady: 'Ready', printerBusy: 'Busy', printerOffline: 'Offline', printerError: 'Error', printerPaper: 'Paper/Ink',
    qrTitle: 'Your Shop QR', qrHint: 'Stick it on the counter. Customers scan it to send files.', copy: 'Copy', poster: 'Print QR Poster',
    tabShop: 'Shop & Rates', tabPoster: 'QR Poster Studio', tabPrinter: 'Printer & Alerts', tabSecurity: 'Appearance & Lock',
    posterStudio: 'QR Poster Designer', posterTemplate: 'Template style', posterColor: 'Poster accent color',
    posterTitle: 'Custom headline (optional)', posterSubtitle: 'Counter note / phone / address (optional)',
    posterBrand: 'Show "Powered by PrintSmart" footer', exportPng: 'Save PNG', exportPdf: 'Save PDF', livePreview: 'Live print preview',
    mktTitle: 'Marketing kit', mktPreview: 'Preview', mktPrint: 'Print',
    mktStatusRates: 'Status Rate Card', mktStandee: 'Counter Standee', mktExamRush: 'Exam Rush Notice', mktUpiDesk: 'UPI Desk Card',
    staffTitle: 'Staff PIN & permissions', staffHint: 'Staff login sees the counter only unless you allow more.',
    staffPinPh: 'Staff PIN (4-8 digits)', staffSet: 'Set staff PIN', staffClear: 'Remove staff PIN',
    staffKhata: 'Khata', staffReports: 'Reports & History', staffSettings: 'Settings', staffRefunds: 'Refunds',
    roleStaff: 'Staff', roleOwner: 'Owner',
    tvTitle: 'Token TV (/display)', tvBanner: 'Notice banner (optional)', tvChime: 'Chime on new token',
    tvFont: 'Token font size', tvFontNormal: 'Normal', tvFontLarge: 'Large',
    tvShowUpi: 'Show UPI QR on TV', tvCounterLabel: 'Counter name on TV',
    waBillLabel: 'Bill', waReorder: 'Reorder on WhatsApp',
    refundBtn: 'Refund', refundPrompt: 'Refund amount (₹)', refundDone: 'Refund recorded', refundBad: 'Enter a valid refund amount',
    shopWhatsappLabel: 'Shop WhatsApp number (for customer reorder, optional)', shopWhatsappHint: 'Customers see a WhatsApp reorder button only if you set this.',
    posterSaved: 'Poster saved',
    posterUpiId: 'UPI ID (auto-converts to QR)', saveUpiQr: 'Save UPI QR', upiQrReady: 'UPI QR ready', upiQrSaved: 'UPI QR saved', zoomFit: 'Fit',
    tplNeon: 'Cyber Pop', tplNeonSub: 'Neon dark glow',
    tplBrutal: 'Neo-Brutalist', tplBrutalSub: 'Bold sticker frame',
    tplCampus: 'Campus Bento', tplCampusSub: 'Hostel & college',
    tplHologram: 'Aurora Frame', tplHologramSub: 'Gradient glass',
    tplStandee: 'Standee', tplStandeeSub: 'Classic framed', tplInk: 'Ink-Saver B/W', tplInkSub: 'For laser printers',
    tplBold: 'Bold Header', tplBoldSub: 'High visibility', tplSplit: 'Dual Scan + Pay', tplSplitSub: 'Side-by-side QR',
    tplMinimal: 'Minimal', tplMinimalSub: 'Clean editorial',
    qrStyleLabel: 'QR style', qrStyleSquare: 'Square', qrStyleRounded: 'Rounded', qrStyleDots: 'Dots', qrStyleDiamond: 'Diamond',
    qrEyeLabel: 'QR eye style', qrEyeSharp: 'Sharp', qrEyeRounded: 'Rounded', qrEyeLeaf: 'Leaf',
    qrBadgeLabel: 'Center badge',
    posterLang: 'Language', posterSize: 'Paper size', posterRates: 'Show per-page rates', posterUpi: 'Include UPI payment QR',
    appLock: 'App lock', appLockHint: 'PIN or password to open Settings, History, and Khata. Customer orders are never affected.',
    lockType: 'Lock type', pinOption: '4–8 digit PIN', passwordOption: 'Password', newSecret: 'New PIN / password', confirmSecret: 'Confirm',
    saveLock: 'Save lock', removeLock: 'Remove lock', lockNow: 'Lock now', lockStatusOn: 'On', lockStatusOff: 'Off',
    lockedToast: 'Locked', enterPin: 'Enter PIN / password', wrongPin: 'Wrong PIN / password. Try again', mismatch: 'Both fields do not match',
    planTitle: 'Trial ended', planSub: 'Choose a PrintSmart Arena plan. Existing orders stay safe and can still be printed.',
    buyPlan: 'Buy plan', openCounter: 'Open counter (print pending)', planNote: 'Plans at print.arenaai.in. New customer uploads pause until activated.',
    trialExpired: 'Trial ended — new uploads paused', trialLeft: 'Trial days left',
    back: '← Back', next: 'Next →', finish: 'Start',
    pending: 'New Orders', waitingPrint: 'Waiting to Print', doneToday: 'Printed Today', collected: 'Collected',
    settings: 'Settings', myQr: 'My QR', nowServing: 'ACTIVE JOB', queue: 'Orders', selectMode: 'Batch', printSelected: 'Print selected', batchSelected: 'selected',
    rushMode: 'Rush', rushOnBadge: 'RUSH MODE', expressTag: 'Express',
    displayScreen: 'Display', voiceOn: 'Voice on', voiceOff: 'Voice off',
    empty: 'No orders yet. A customer scans the QR and uploads a file.',
    cancel: 'Cancel', ok: 'OK', approve: 'Approve = Print', reject: 'Reject', printNow: 'Print now', retry: 'Retry print', markDone: 'Mark done', done: 'Done', reprint: 'Reprint',
    openFile: 'Open file', editOrder: 'Edit pages / bill', editBillTitle: 'Edit order bill', fileOpened: 'File opened for preview',
    editImage: 'Edit', imgPreviewAlt: 'File preview', previewUnavailable: 'Preview not available',
    imgEditTitle: 'Edit image', imgEditRotate: 'Rotate', imgEditFlipH: 'Flip H', imgEditFlipV: 'Flip V',
    imgEditBrightness: 'Brightness', imgEditContrast: 'Contrast',
    imgEditHint: 'Crop, rotate, flip or adjust. The edited image is what prints.',
    imgEditReset: 'Reset', imgEditApply: 'Apply changes', imgEditSaved: 'Image updated', imgEditSaveFail: 'Image could not be saved',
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
    file: 'File', bill: 'Bill', time: 'Time', customer: 'Customer', token: 'Token', type: 'Type', price: 'Price', status: 'Status', pages: 'Pages', orders: 'Orders', payment: 'Pay',
    statusPending: 'New', statusApproved: 'Ready to print', statusFailed: 'Print failed', statusPrinted: 'Printed', statusDone: 'Done', statusRejected: 'Rejected',
    localServer: 'Local server', version: 'Version',
    today: 'Today', week: '7 days', month: '30 days', all: 'All', historyEmpty: 'No orders in this period.', exportCsv: 'Export CSV', csvSaved: 'CSV report saved',
    peakHoursTitle: 'Busiest hours', peakBusiest: 'Busiest', peakEmpty: 'No orders in this period.',
    drawerTitle: 'Drawer tally', drawerCash: 'Cash', drawerUpi: 'UPI', drawerKhataAdded: 'Khata added', drawerKhataCollected: 'Khata collected', drawerReprints: 'Reprints', drawerNet: 'Net',
    payCash: 'Cash', payUpi: 'UPI', payKhata: 'Khata', autoRoute: 'Auto route', whatsappAlert: 'WhatsApp',
    keyApprove: 'Approve & Print', keyKhata: 'Send to Khata', keyRetry: 'Retry', keyWhatsapp: 'WhatsApp',
    khataTitle: 'Khata — Credit Book', khataAdd: '+ Add Customer', khataReceivable: 'Total Receivable', khataCustomers: 'Customers', khataTotalPaid: 'Total Collected',
    khataNewCustomer: 'Add / Update Customer', phoneLabel: 'Phone', khataNoteLabel: 'Note (optional)',
    khataEmpty: 'No Khata customers yet. Add regular students or departments to track credit.',
    khataCollect: 'Collect ₹', khataCharge: 'Add Charge', khataRemind: 'WhatsApp Reminder', khataDelete: 'Remove',
    khataBalDue: 'Due', khataBalClear: 'Clear', khataSelectCustomer: 'Send order to Khata', khataAmount: 'Amount (₹)', khataNameReq: 'Enter customer name',
    khataCharged: 'Added to Khata', khataSettled: 'Payment recorded', khataConfirmDel: 'Remove this Khata customer?',
    enterWaPhone: 'Send WhatsApp Update', waPhonePrompt: 'Customer WhatsApp number (10 digits)', waMissing: 'Enter a valid WhatsApp number',
    shopDetails: 'Shop details', save: 'Save', saved: 'Saved', lookHint: 'Theme and dark/light only change how it looks. Orders are not affected.',
    appInfo: 'App info', checkUpdate: 'Check update', updateNone: 'App is up to date.', updateOffline: 'Updates work in the installed app only.',
    helpSetup: 'Setup (first time)', helpSetup1: 'Settings → shop name and rates → Save.', helpSetup2: 'Choose printer → Test Print. A test page must print.', helpSetup3: 'My QR → Print QR Poster. Stick it on the counter.', helpSetup4: 'Customer scans it from a phone on the same Wi-Fi.',
    helpDaily: 'Daily work', helpDaily1: 'A new order beeps and appears with a token number.', helpDaily2: 'Take the money. Then press the big Approve = Print.', helpDaily3: 'If printing fails, press Retry print. The file stays safe.',
    helpProblems: 'If something goes wrong', helpProb1: 'Phone page does not open? Same Wi-Fi + allow the app in Windows Firewall.', helpProb2: 'Printer not working? Settings → Test Print, reinstall the driver.', helpProb3: 'Order did not print? Retry print; the file opens as fallback.', helpProb4: 'Everything failing? Restart the app. Orders are saved.',
    helpSupport: 'Support', helpSupportText: 'WhatsApp support Hindi/English. Remote setup help available.',
    tabCloud: 'Cloud Account',
    cloudPillOnline: 'Cloud online',
    cloudPillOffline: 'Cloud offline · LAN',
    cloudPillLocal: 'Wi-Fi only · Enable 4G',
    crashRecoveredMsg: 'order(s) interrupted by power cut/restart — marked Print failed for Retry',
    dismiss: 'Dismiss',
    cloudTitle: 'Cloud Account',
    cloudSub: 'Sign in to accept customer uploads over 4G/5G from anywhere, even on a separate network.',
    cloudGoogle: 'Continue with Google',
    cloudOrEmail: 'or with email',
    cloudShopLabel: 'Shop name (for new account)',
    cloudEmailLabel: 'Email',
    cloudPasswordLabel: 'Password',
    cloudSignIn: 'Sign In',
    cloudCreate: 'Create Shop Account',
    cloudBranchLabel: 'Branch',
    cloudLinkLabel: 'Cloud QR link',
    cloudSyncLabel: 'Sync',
    cloudQrModeLabel: 'Customer QR Mode',
    qrModeCloudTitle: 'Cloud QR — works on 4G',
    qrModeCloudSub: 'Customers upload from mobile data anywhere',
    qrModeLanTitle: 'Offline Wi-Fi QR — no internet',
    qrModeLanSub: 'Works on shop Wi-Fi without internet',
    qrModeBadgeCloud: 'Cloud QR',
    qrModeBadgeLan: 'Offline Wi-Fi QR',
    switchQrMode: 'Switch to Offline Wi-Fi QR',
    qrModeBadgeBoth: 'Both QRs',
    qrModeBothTitle: 'Both QRs - Wi-Fi + 4G',
    qrModeBothSub: 'Big files on shop Wi-Fi, everything else from anywhere',
    cloudPillBoth: 'Cloud + Wi-Fi',
    cloudLanLinkLabel: 'Shop Wi-Fi link',
    dualQrPrint: 'Print both QRs',
    navIdCard: 'ID Card',
    idStudioTitle: 'ID & Photo Studio',
    idPrivacy: 'Files are deleted after printing. Nothing goes to the cloud.',
    idCardTitle: 'ID Card (85.6 x 54 mm)',
    idFront: 'Front side',
    idBack: 'Back side',
    idChoosePhoto: 'Choose photo',
    idZoom: 'Zoom',
    idBrightness: 'Brightness',
    idContrast: 'Contrast',
    idPrintOptions: 'Print options',
    idLayout: 'Sheet layout',
    idLayoutA4: 'A4 sheet (front + back)',
    idLayoutPhoto: '4x6 photo paper',
    idSets: 'Sets (copies)',
    idBleed: '2 mm bleed',
    idCutMarks: 'Cut guide lines',
    idMirrorBack: 'Mirror back (duplex flip)',
    idTotal: 'Total',
    idRateHint: 'Set the rate in Settings -> Shop & Rates.',
    idPrintBtn: 'Approve = Print ID',
    idNeedFront: 'Choose the front side photo first.',
    idPrinted: 'ID sheet sent to the printer.',
    idPrintFail: 'ID print failed',
    idRateLabel: 'ID card set price ₹ (0 = hidden)',
    idModeCard: 'ID Card',
    idModePhoto: 'Passport / Stamp',
    phTitle: 'Passport / Stamp photo',
    phBgClean: 'Clean background', phBgColour: 'Background colour',
    phBgWhite: 'White', phBgGrey: 'Light grey', phBgBlue: 'Light blue', phBgNone: 'Original photo',
    idPhotoHeading: 'Photo',
    phSizeLabel: 'Photo size',
    phPassport: 'Passport 35 × 45 mm',
    phStamp: 'Stamp 25 × 30 mm',
    phSheet: 'Paper',
    phSheetA4: 'A4 sheet',
    phSheetPhoto: '4×6 photo paper',
    phCount: 'Copies on sheet',
    phCapacityHint: 'Max photos on this paper',
    phPrintBtn: 'Approve = Print photos',
    phRateHint: 'Set the rate in Settings -> Shop & Rates.',
    photoRateLabel: 'Photo sheet price ₹ (0 = hidden)',
    finishBinding: 'Binding',
    finishLamination: 'Lamination',
    finishStaple: 'Stapling',
    finishPhotoPaper: 'Photo paper',
    finishingLabel: 'Finishing',
    tierAfterLabel: 'Bulk after pages',
    tierBwLabel: 'Bulk B/W ₹',
    tierColourLabel: 'Bulk Colour ₹',
    preUploadTag: 'Online',
    expiresAt: 'File expires',
    phNeedPhoto: 'Choose a photo first.',
    phPrinted: 'Photo sheet sent to the printer.',
    phPrintFail: 'Photo print failed',
    idRotateL: 'Rotate left',
    idRotateR: 'Rotate right',
    idFlipH: 'Flip horizontal',
    idFlipV: 'Flip vertical',
    idCrop: 'Crop',
    idReset: 'Reset',
    idResetDone: 'Adjustments reset.',
    idNeedImage: 'Choose a photo first.',
    cropTitle: 'Crop',
    cropApply: 'Apply crop',
    cropFull: 'Full image',
    cropHint: 'Drag the box or its handles to choose the area.',
    cropUnavailable: 'Crop tool is not available.',
    switchToCloudQr: 'Enable 4G Cloud QR',
    cloudSyncNow: 'Sync Now',
    cloudSignOut: 'Sign Out',
    cloudSigningIn: 'Signing in…',
    cloudGoogleWait: 'Complete Google sign-in in your browser…',
    cloudConfirmEmail: 'Account created! Check your email inbox to confirm, then Sign In.',
    cloudNeedFields: 'Enter email and password (min 6 characters).',
    cloudSyncing: 'Syncing…',
    cloudSynced: 'Synced',
    cloudPendingOutbox: 'pending update(s)',
    cloudUpToDate: 'Up to date',
    copies: 'Copies',
    printOpts: 'Options',
    optRange: 'Pages',
    optAllPages: 'All pages',
    optOneSide: '1-Side',
    optDuplex: '2-Side',
    optPerSheetSuffix: '/sheet',
    optA4Fit: 'A4 Fit',
    optNoFit: 'Original size',
    pageRangeLabel: 'Page range (blank = All)',
    pageRangePh: 'e.g. 1-5, 8',
    sidesLabel: 'Sides',
    sidesSingle: '1-Side (Simplex)',
    sidesDuplex: '2-Side (Duplex)',
    ppsLabel: 'Pages per sheet',
    ppsOption1: '1 per sheet',
    ppsOption2: '2 per sheet',
    ppsOption4: '4 per sheet',
    fitA4Label: 'A4 auto-fit',
    billableLabel: 'billable',
    ownerPhoneLabel: 'Owner WhatsApp / Phone (optional)',
    planStudioTitle: 'Plan & Activation Studio',
    planStatusLabel: 'License status',
    planDaysLabel: 'Days left',
    planDaysUnit: 'days left',
    planCurrentLabel: 'Active plan',
    planMachineLabel: 'Machine Code',
    planMachineHint: 'Share this Machine Code on WhatsApp (+91 7842076378) to get your activation key.',
    planMachineCopied: 'Machine code copied',
    planRefreshBtn: 'Refresh Online Status',
    planRefreshing: 'Checking license…',
    planRefreshed: 'License status updated',
    planExportCsvBtn: 'Export History CSV',
    planChooseHeading: 'Choose a PrintSmart Arena Plan',
    plan1mTitle: '1 Month',
    plan3mTitle: '3 Months',
    plan6mTitle: '6 Months',
    plan1yTitle: '1 Year',
    planLifetimeTitle: 'Lifetime Offline / Custom',
    planLifetimePrice: 'Ask on WhatsApp',
    planLifetimeNote: 'Lifetime covers offline app, Khata & LAN printing; Cloud QR /s/ stays yearly add-on.',
    planSave48: 'Save ₹48',
    planSave195: 'Save ₹195 · Popular',
    planSave589: 'Save ₹589 · Best Value',
    planPayLabel: 'Pay',
    planFeatureFull: 'All desktop features + Cloud QR /s/',
    planWhatsappPay: 'Pay & Activate on WhatsApp',
    planKeyTitle: 'Offline Activation Key',
    planKeyHint: 'Got a PSA1.* key on WhatsApp (+91 7842076378)? Paste it here to activate offline.',
    planKeyPlaceholder: 'Paste PSA1.xxxx.yyyy key here',
    planActivateKey: 'Activate Key',
    planKeyEmpty: 'Paste a PSA1.* activation key first.',
    planKeyOk: 'License activated!',
    planCloudActive: 'Cloud QR /s/ active',
    planCloudOfflineOnly: 'Offline only · Cloud QR /s/ yearly add-on',
    planLifetimeBadge: 'Lifetime',
    planTrialLabel: '30-Day Free Trial',
    planExplainStarter: 'Offline starter grace active (48h). Connect internet once to verify your 30-day trial.',
    planExplainTrial: 'Your 30-day free trial is active. Pick a plan anytime on WhatsApp.',
    planExplainLicensed: 'Your PrintSmart Arena license is active. Existing & new orders run smoothly.',
    planExplainExpired: 'Trial ended — pick a plan on WhatsApp (+91 7842076378) and paste your activation key.',
    planExplainSubExpired: 'Subscription ended — renew on WhatsApp (+91 7842076378) to resume new orders.',
    planExplainNeedsOnline: 'Connect internet once to verify trial, then click Refresh Online Status (or paste a WhatsApp key).',
    planExplainClock: 'Fix PC clock (date & time), then click Refresh Online Status.',
    planExplainRevoked: 'License revoked — contact PrintSmart support on WhatsApp (+91 7842076378).',
    planExplainDeviceLimit: 'Device limit reached — contact WhatsApp (+91 7842076378) to reset your shop device.',
    planLimitsHeading: 'Plan comparison & limits',
    planColFeature: 'Feature',
    planColTrial: '30-Day Trial',
    planColPaid: 'Paid (1m–1y)',
    planColLifetime: 'Lifetime Offline',
    planRowOrders: 'Orders & Queue',
    planRowOrdersVal: 'Unlimited',
    planRowPrinters: 'Printers & Counters',
    planRowPrintersVal: 'B/W + Colour + Fallbacks',
    planRowFiles: 'Max File Size',
    planRowFilesVal: '1 GB Wi-Fi · 100 MB Cloud',
    planRowUsers: 'Users & Locks',
    planRowUsersVal: 'Owner + Staff PINs',
    planRowAnalytics: 'Analytics & Tools',
    planRowAnalyticsVal: 'Khata · Drawer Tally · Peak Hours · Studio',
    planRowCloud: '4G Cloud QR & Owner PWA',
    planValFull: 'Included ✓',
    planValAddon: 'Yearly add-on',
    updatePillLabel: 'Update',
    updateRecommended: 'New update recommended',
    updateDownloading: 'Downloading',
    updateChecking: 'Checking…',
    updateUpToDate: 'Up to date',
    updateReadyShort: 'ready',
    updateRestartNow: 'Restart & Update Now',
    updateLater: 'Later',
    updateAvailableSub: 'Downloading update in background — printing is never interrupted.',
    updateReadySub: 'Ready to install. Restart anytime between orders.',
    updateFailed: 'Update check failed',
    helpArenaTitle: 'Arena — Online Execution Studio',
    helpArenaDesc: 'Built by Arena (arenaai.in). Cloud execution tools, shop automation, and support at print.arenaai.in.',
    receiptBtn: 'Receipt',
    receiptTitle: 'Receipt / Parchi',
    receiptPrintBtn: 'Print Parchi',
    receiptCloseBtn: 'Close',
    receiptPullHint: 'Pull to tear',
    receiptFooter: 'Files auto-delete after print · PrintSmart Arena',
    helpArenaBtn: 'Visit arenaai.in ↗',
    counterNameLabel: 'This counter name',
    bwPrinterLabelField: 'B/W printer label',
    colourPrinterLabelField: 'Colour printer label',
    assignedCounterLabel: 'Counter',
    reassignCounterOpt: 'Counter route',
    countersOnlineFmt: '{count} counter active',
    counterReassigned: 'Order moved to {counter}',
    primaryOfflineTakeover: 'Primary offline: Take over',
    primaryOfflineWarn: 'Primary counter PC is offline. Confirm takeover before printing on this counter.',
    takeoverConfirmOk: 'Takeover active — you can now claim and print on this counter.',
    pairTitle: 'Multi-Counter Pairing',
    pairGenerateCode: 'Generate 6-digit Pairing Code',
    pairCodeHint: 'Generate on Primary PC, then enter the code on Counter #2 within 10 minutes.',
    pairJoinTitle: 'Join a Primary Counter PC',
    pairPrimaryUrlPh: 'http://192.168.1.10:4180',
    pairCodePh: '6-digit code',
    pairJoinBtn: 'Pair with Primary',
    pairUnpairBtn: 'Unpair from Primary',
    pairRevokeBtn: 'Revoke',
    pairRevokedMsg: 'Counter access revoked by Primary PC.',
    pairConnectedMsg: 'Paired with Primary counter',
    pairNoDevices: 'No secondary counters paired yet.',
    statusNeedsReview: 'Needs Review',
    needsReviewBanner: 'Print claim started earlier and stopped mid-print. Check printer tray before reprinting.',
    needsReviewMarkDone: 'Mark done',
    needsReviewPrintNow: 'Print now',
    claimConflictMsg: 'Already claimed by another counter.',
    rolePrimaryLabel: 'Primary',
    roleSecondaryLabel: 'Secondary',
  },
  hi: {
    navCounter: 'Counter', navHistory: 'History', navKhata: 'Khata', navSettings: 'Settings', navHelp: 'Madad', navPlan: 'Plan',
    welcomeTitle: 'Dukaan ko digital banao', welcomeSub: 'Customer QR scan karega, file bhejega, aap Approve dabao aur print. Pehle 3 chhote steps.',
    welcomeStep1: 'Dukaan details aur rate', welcomeStep2: 'Printer chuno, test print', welcomeStep3: 'QR poster print karo',
    welcomeStart: 'Shuru karo (2 minute)', welcomeHelp: 'Pehle guide padho', welcomeNote: '30 din free trial. Uske baad chhota monthly plan.',
    bootLangTitle: 'Apni bhasha chuno', bootLangSub: 'Baad me Settings me badal sakte ho.',
    bootLangSoon: 'Gujarati, Marathi, Tamil aur Kannada jald aa rahe hain.',
    bootModeTitle: 'Dukaan ka counter, ek screen par',
    bootModeLocal: 'Local (Wi-Fi)', bootModeLocalSub: 'Bina internet chalao. Customer ka phone dukaan Wi-Fi se judega.',
    bootModeCloud: 'Cloud account', bootModeCloudSub: 'Online QR - customer kahin se bhi upload kar sakta hai.',
    bootModeSkip: 'Baad me kar sakte ho', bootContinue: 'Aage badho',
    bootCloudGoogle: 'Google', bootCloudEmail: 'Email',
    bootCloudSignIn: 'Sign In', bootCloudSignUp: 'Naya Account',
    bootCloudNeedFields: 'Email aur password (6+ character) daalo.',
    bootCloudSigningIn: 'Sign in ho raha hai…', bootCloudSignedIn: 'Cloud account jud gaya.',
    bootCloudFailed: 'Sign in nahi hua. Local se chala sakte ho.',
    bootCloudConfirm: 'Email confirm karke phir sign in karo.',
    bootDevicesTitle: 'Apne devices jodo', bootDevicesSub: 'Printer, Wi-Fi aur cloud live check ho rahe hain.',
    bootDevHub: 'Counter', bootDevBw: 'Printer (B/W)', bootDevColour: 'Printer (Colour)',
    bootDevWifi: 'Dukaan Wi-Fi', bootDevCloud: 'Internet / Cloud', bootDevUpi: 'UPI (optional)',
    bootDevNoPrinter: 'Printer on karo ya USB se jodo', bootDevPickPrinter: 'Settings me printer chuno',
    bootDevNoWifi: 'Wi-Fi same network par hona chahiye', bootDevCloudNoNet: 'Internet nahi hai',
    bootDevCloudLater: 'Baad me Settings se login karo', bootDevUpiLater: 'Settings me UPI ID daalo',
    bootDevOptional: 'Optional',
    bootDevWifiHint: 'Customer ka phone isi Wi-Fi par hona chahiye', bootDevUpiTip: 'Wizard step 1 me UPI ID daal sakte ho', bootRetry: 'Phir try karo',
    bootReadyTitle: 'Sab taiyaar hai', bootReadyStart: 'Setup shuru karo', bootReadyCounter: 'Counter kholo',
    bootSummaryPrinters: 'printer ready', bootReadyNone: 'Koi device nahi mila - phir bhi chala sakte ho',
    devicesCheck: 'Device check', devicesCheckHint: 'Printer, Wi-Fi, cloud ek screen par.',
    setupTitle: 'Dukaan Setup', shopName: 'Dukaan ka naam', rates: 'Rate (₹ per page)', look: 'Dukaan ka look', darkMode: 'Dark',
    upiId: 'UPI ID (optional)', upiHint: 'Customer phone par UPI se paisa bhej sakta hai. Paisa aaya ya nahi, soundbox par confirm karo.',
    invalidUpi: 'UPI ID galat hai (jaise name@okaxis)', invalidRates: 'Rate 0 ya usse zyada rakho.',
    printer: 'Printer chuno', selectPrinter: 'Printer', defaultPrinter: 'Default printer', printerHint: 'Approve dabate hi sahi printer par bina popup print hoga.', testPrint: 'Test Print',
    printerRouting: 'Multi-Printer Routing', printerBwLabel: 'B/W Printer', printerColourLabel: 'Colour Printer', printerFallbackLabel: 'Default / Fallback Printer',
    alertsSystem: 'Alerts & Startup', ownerWhatsappLabel: 'Owner WhatsApp alert number', ownerWhatsappHint: 'Quick WhatsApp job update aur reminder ke liye fallback.',
    updateChannelLabel: 'Update channel', channelStable: 'Stable (recommended)', channelBeta: 'Beta (naye features)',
    autoStartLabel: 'Windows ke saath apne aap khule', voiceAlertLabel: 'Naye order par awaaz me token bole',
    printerReady: 'Ready', printerBusy: 'Busy', printerOffline: 'Offline', printerError: 'Error', printerPaper: 'Paper/Ink',
    qrTitle: 'Aapka Shop QR', qrHint: 'Counter par lagao. Customer scan karke file bhejega.', copy: 'Copy', poster: 'QR Poster Print Karo',
    tabShop: 'Dukaan & Rate', tabPoster: 'QR Poster Studio', tabPrinter: 'Printer & Alerts', tabSecurity: 'Look & Lock',
    posterStudio: 'QR Poster Designer', posterTemplate: 'Template design', posterColor: 'Poster color',
    posterTitle: 'Custom heading (optional)', posterSubtitle: 'Address / phone / note (optional)',
    posterBrand: '"Powered by PrintSmart" footer dikhao', exportPng: 'PNG Save', exportPdf: 'PDF Save', livePreview: 'Live print preview',
    mktTitle: 'Marketing kit', mktPreview: 'Preview dekho', mktPrint: 'Print karo',
    mktStatusRates: 'Status Rate Card', mktStandee: 'Counter Standee', mktExamRush: 'Exam Rush Notice', mktUpiDesk: 'UPI Desk Card',
    staffTitle: 'Staff PIN aur permission', staffHint: 'Staff login sirf counter dekhega, jab tak aap aur permission na do.',
    staffPinPh: 'Staff PIN (4-8 digit)', staffSet: 'Staff PIN lagao', staffClear: 'Staff PIN hatao',
    staffKhata: 'Khata', staffReports: 'Reports aur History', staffSettings: 'Settings', staffRefunds: 'Refund',
    roleStaff: 'Staff', roleOwner: 'Owner',
    tvTitle: 'Token TV (/display)', tvBanner: 'Notice banner (optional)', tvChime: 'Naye token par chime',
    tvFont: 'Token font size', tvFontNormal: 'Normal', tvFontLarge: 'Bada',
    tvShowUpi: 'TV par UPI QR dikhao', tvCounterLabel: 'TV par counter ka naam',
    waBillLabel: 'Bill', waReorder: 'WhatsApp par dobara order karo',
    refundBtn: 'Refund', refundPrompt: 'Refund rakam (₹)', refundDone: 'Refund note ho gaya', refundBad: 'Sahi refund rakam dalo',
    shopWhatsappLabel: 'Dukaan ka WhatsApp number (customer reorder ke liye, optional)', shopWhatsappHint: 'Customer ko WhatsApp reorder button tabhi dikhega jab ye bharoge.',
    posterSaved: 'Poster save ho gaya',
    posterUpiId: 'UPI ID (apne aap QR banega)', saveUpiQr: 'UPI QR Save', upiQrReady: 'UPI QR taiyar hai', upiQrSaved: 'UPI QR save ho gaya', zoomFit: 'Fit',
    tplNeon: 'Cyber Pop', tplNeonSub: 'Neon dark glow',
    tplBrutal: 'Neo-Brutalist', tplBrutalSub: 'Bold sticker border',
    tplCampus: 'Campus Bento', tplCampusSub: 'Hostel & college',
    tplHologram: 'Aurora Frame', tplHologramSub: 'Gradient glass',
    tplStandee: 'Standee', tplStandeeSub: 'Classic frame', tplInk: 'Ink-Saver B/W', tplInkSub: 'Laser printer ke liye',
    tplBold: 'Bold Header', tplBoldSub: 'Door se dikhe', tplSplit: 'Dual Scan + Pay', tplSplitSub: 'Dono QR saath',
    tplMinimal: 'Minimal', tplMinimalSub: 'Saaf editorial',
    qrStyleLabel: 'QR style', qrStyleSquare: 'Square', qrStyleRounded: 'Rounded', qrStyleDots: 'Dots', qrStyleDiamond: 'Diamond',
    qrEyeLabel: 'QR eye style', qrEyeSharp: 'Sharp', qrEyeRounded: 'Rounded', qrEyeLeaf: 'Leaf',
    qrBadgeLabel: 'Center badge',
    posterLang: 'Bhasha', posterSize: 'Paper size', posterRates: 'Rates dikhao', posterUpi: 'UPI QR bhi lagao',
    appLock: 'App lock', appLockHint: 'Settings, History aur Khata kholne ke liye PIN ya password. Customer orders par koi asar nahi.',
    lockType: 'Lock type', pinOption: '4–8 digit PIN', passwordOption: 'Password', newSecret: 'Naya PIN / password', confirmSecret: 'Confirm',
    saveLock: 'Lock save karo', removeLock: 'Lock hatao', lockNow: 'Abhi lock karo', lockStatusOn: 'On', lockStatusOff: 'Off',
    lockedToast: 'Lock ho gaya', enterPin: 'PIN / password dalo', wrongPin: 'Galat PIN / password. Dobara try karo', mismatch: 'Dono match nahi hue',
    planTitle: 'Trial khatam ho gaya', planSub: 'PrintSmart Arena ka plan lo. Purane orders safe hain aur print ho sakte hain.',
    buyPlan: 'Plan kharido', openCounter: 'Counter kholo (baaki print karo)', planNote: 'Plan print.arenaai.in par. Naya customer upload plan tak band rahega.',
    trialExpired: 'Trial khatam — naye upload band hain', trialLeft: 'Trial din baaki',
    back: '← Peeche', next: 'Aage →', finish: 'Shuru Karo',
    pending: 'Naye Order', waitingPrint: 'Print Baaki', doneToday: 'Aaj Print Hue', collected: 'Paisa Aaya',
    settings: 'Settings', myQr: 'Mera QR', nowServing: 'ABHI KA ORDER', queue: 'Saare Order', selectMode: 'Batch', printSelected: 'Chune hue print karo', batchSelected: 'chune',
    rushMode: 'Rush', rushOnBadge: 'RUSH MODE', expressTag: 'Fast',
    displayScreen: 'Display', voiceOn: 'Voice on', voiceOff: 'Voice off',
    empty: 'Abhi koi order nahi. Customer QR scan karke file bhejega.',
    cancel: 'Cancel', ok: 'OK', approve: 'Approve = Print', reject: 'Mana Karo', printNow: 'Print karo', retry: 'Dobara print', markDone: 'Ho gaya', done: 'Ho gaya', reprint: 'Dobara Print',
    openFile: 'File dekho', editOrder: 'Page / bill badlo', editBillTitle: 'Order bill badlo', fileOpened: 'File preview ke liye khuli',
    editImage: 'Badlo', imgPreviewAlt: 'File preview', previewUnavailable: 'Preview nahi mila',
    imgEditTitle: 'Image badlo', imgEditRotate: 'Ghumaao', imgEditFlipH: 'Ulta (H)', imgEditFlipV: 'Ulta (V)',
    imgEditBrightness: 'Brightness', imgEditContrast: 'Contrast',
    imgEditHint: 'Crop, ghumaao, flip ya adjust karo. Jo image dikhegi wahi print hogi.',
    imgEditReset: 'Reset', imgEditApply: 'Changes lagao', imgEditSaved: 'Image update ho gayi', imgEditSaveFail: 'Image save nahi hui',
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
    file: 'File', bill: 'Bill', time: 'Time', customer: 'Customer', token: 'Token', type: 'Type', price: 'Price', status: 'Status', pages: 'Pages', orders: 'Orders', payment: 'Pay',
    statusPending: 'Naya', statusApproved: 'Print baaki', statusFailed: 'Print fail', statusPrinted: 'Print hua', statusDone: 'Ho gaya', statusRejected: 'Mana kiya',
    localServer: 'Local server', version: 'Version',
    today: 'Aaj', week: '7 din', month: '30 din', all: 'Sab', historyEmpty: 'Is time me koi order nahi.', exportCsv: 'CSV Save', csvSaved: 'CSV report save ho gayi',
    peakHoursTitle: 'Sabse busy ghante', peakBusiest: 'Sabse busy', peakEmpty: 'Is time me koi order nahi.',
    drawerTitle: 'Galla hisaab', drawerCash: 'Cash aaya', drawerUpi: 'UPI aaya', drawerKhataAdded: 'Khata chadha', drawerKhataCollected: 'Khata wasool', drawerReprints: 'Reprint', drawerNet: 'Net',
    payCash: 'Cash', payUpi: 'UPI', payKhata: 'Khata', autoRoute: 'Auto route', whatsappAlert: 'WhatsApp',
    keyApprove: 'Approve & Print', keyKhata: 'Khata me dalo', keyRetry: 'Retry', keyWhatsapp: 'WhatsApp',
    khataTitle: 'Khata — Udhaar Book', khataAdd: '+ Naya Customer', khataReceivable: 'Kul Baaki', khataCustomers: 'Customers', khataTotalPaid: 'Kul Jama',
    khataNewCustomer: 'Customer Jodo / Badlo', phoneLabel: 'Phone', khataNoteLabel: 'Note (optional)',
    khataEmpty: 'Abhi koi Khata customer nahi. Regular students ya departments jodein.',
    khataCollect: 'Jama ₹', khataCharge: 'Bill Jodo', khataRemind: 'WhatsApp Yaad', khataDelete: 'Hatao',
    khataBalDue: 'Baaki', khataBalClear: 'Clear', khataSelectCustomer: 'Khata me jodein', khataAmount: 'Rakam (₹)', khataNameReq: 'Customer ka naam likhein',
    khataCharged: 'Khata me jud gaya', khataSettled: 'Payment jama ho gaya', khataConfirmDel: 'Is Khata customer ko hatayein?',
    enterWaPhone: 'WhatsApp Update Bhejein', waPhonePrompt: 'Customer ka WhatsApp number (10 digit)', waMissing: 'Sahi WhatsApp number dalein',
    shopDetails: 'Dukaan details', save: 'Save karo', saved: 'Save ho gaya', lookHint: 'Theme aur dark/light sirf dikhne ke liye hai. Order par asar nahi.',
    appInfo: 'App info', checkUpdate: 'Update check karo', updateNone: 'App latest hai.', updateOffline: 'Update sirf installed app me chalta hai.',
    helpSetup: 'Setup (pehli baar)', helpSetup1: 'Settings → dukaan ka naam aur rate → Save.', helpSetup2: 'Printer chuno → Test Print. Test page print hona chahiye.', helpSetup3: 'My QR → Print QR Poster. Counter par chipkao.', helpSetup4: 'Customer usi Wi-Fi ke phone se scan kare.',
    helpDaily: 'Roz ka kaam', helpDaily1: 'Naya order sound ke saath token number ke saath aata hai.', helpDaily2: 'Paisa lo. Phir bada Approve = Print dabao.', helpDaily3: 'Print fail ho to Dobara print. File safe rehti hai.',
    helpProblems: 'Problem aaye to', helpProb1: 'Phone par page nahi khulta? Same Wi-Fi + Windows Firewall me Allow.', helpProb2: 'Printer nahi chalta? Settings → Test Print, driver reinstall karo.', helpProb3: 'Order print nahi hua? Dobara print dabao, file khul jayegi.', helpProb4: 'Sab fail? App restart karo. Orders saved rehte hain.',
    helpSupport: 'Support', helpSupportText: 'WhatsApp support Hindi/English. Remote setup help available.',
    tabCloud: 'Cloud Khata',
    cloudPillOnline: 'Cloud online',
    cloudPillOffline: 'Cloud offline · LAN',
    cloudPillLocal: 'Sirf Wi-Fi · 4G chalu karo',
    crashRecoveredMsg: 'order bijli/restart se ruk gaye the — Retry ke liye Print fail mark kiye',
    dismiss: 'Hatao',
    cloudTitle: 'Cloud Khata',
    cloudSub: '4G/5G par kahin se bhi customer uploads lene ke liye sign in karein, chahe alag network ho.',
    cloudGoogle: 'Google se shuru karein',
    cloudOrEmail: 'ya email se',
    cloudShopLabel: 'Dukaan ka naam (naye account ke liye)',
    cloudEmailLabel: 'Email',
    cloudPasswordLabel: 'Password',
    cloudSignIn: 'Sign In',
    cloudCreate: 'Naya Shop Account Banayein',
    cloudBranchLabel: 'Branch',
    cloudLinkLabel: 'Cloud QR link',
    cloudSyncLabel: 'Sync',
    cloudQrModeLabel: 'Customer QR Mode',
    qrModeCloudTitle: 'Cloud QR — 4G par chalega',
    qrModeCloudSub: 'Customer mobile data se kahin se bhi upload karega',
    qrModeLanTitle: 'Offline Wi-Fi QR — bina internet',
    qrModeLanSub: 'Dukaan ke Wi-Fi par bina internet chalega',
    qrModeBadgeCloud: 'Cloud QR',
    qrModeBadgeLan: 'Offline Wi-Fi QR',
    switchQrMode: 'Offline Wi-Fi QR chuno',
    qrModeBadgeBoth: 'दोनों QR',
    qrModeBothTitle: 'दोनों QR - Wi-Fi + 4G',
    qrModeBothSub: 'बड़ी फाइल दुकान के Wi-Fi से, बाकी कहीं से भी',
    cloudPillBoth: 'Cloud + Wi-Fi',
    cloudLanLinkLabel: 'दुकान Wi-Fi लिंक',
    dualQrPrint: 'दोनों QR प्रिंट करो',
    navIdCard: 'ID Card',
    idStudioTitle: 'ID & Photo Studio',
    idPrivacy: 'Print ke baad file auto-delete. Kuch bhi cloud par nahi jata.',
    idCardTitle: 'ID Card (85.6 x 54 mm)',
    idFront: 'Aage ka side (front)',
    idBack: 'Peeche ka side (back)',
    idChoosePhoto: 'Photo chuno',
    idZoom: 'Zoom',
    idBrightness: 'Brightness',
    idContrast: 'Contrast',
    idPrintOptions: 'Print options',
    idLayout: 'Sheet layout',
    idLayoutA4: 'A4 sheet (front + back)',
    idLayoutPhoto: '4x6 photo paper',
    idSets: 'Sets (kitni baar)',
    idBleed: '2 mm bleed',
    idCutMarks: 'Cut lines',
    idMirrorBack: 'Back mirror karo (duplex flip)',
    idTotal: 'Total',
    idRateHint: 'Rate Settings -> Shop & Rates me set karo.',
    idPrintBtn: 'Approve = Print ID',
    idNeedFront: 'Pehle front side ki photo chuno.',
    idPrinted: 'ID sheet printer par bhej di.',
    idPrintFail: 'ID print fail hua',
    idRateLabel: 'ID card set ka rate ₹ (0 = chhupa hua)',
    idModeCard: 'ID Card',
    idModePhoto: 'Passport / Stamp',
    phTitle: 'Passport / Stamp photo',
    phBgClean: 'Clean background', phBgColour: 'Background colour',
    phBgWhite: 'White', phBgGrey: 'Light grey', phBgBlue: 'Light blue', phBgNone: 'Original photo',
    idPhotoHeading: 'Photo',
    phSizeLabel: 'Photo size',
    phPassport: 'Passport 35 × 45 mm',
    phStamp: 'Stamp 25 × 30 mm',
    phSheet: 'Paper',
    phSheetA4: 'A4 sheet',
    phSheetPhoto: '4×6 photo paper',
    phCount: 'Sheet par kitni copies',
    phCapacityHint: 'Is paper par max photos',
    phPrintBtn: 'Approve = Print photos',
    phRateHint: 'Rate Settings -> Shop & Rates me set karo.',
    photoRateLabel: 'Photo sheet ka rate ₹ (0 = chhupa hua)',
    finishBinding: 'Binding',
    finishLamination: 'Lamination',
    finishStaple: 'Stapling',
    finishPhotoPaper: 'Photo paper',
    finishingLabel: 'Finishing',
    tierAfterLabel: 'Bulk ke baad pages',
    tierBwLabel: 'Bulk B/W ₹',
    tierColourLabel: 'Bulk Colour ₹',
    preUploadTag: 'Online',
    expiresAt: 'File expiry',
    phNeedPhoto: 'Pehle photo chuno.',
    phPrinted: 'Photo sheet printer par bhej di.',
    phPrintFail: 'Photo print fail hua',
    idRotateL: 'Baayein ghumaao',
    idRotateR: 'Daayein ghumaao',
    idFlipH: 'Horizontal palto',
    idFlipV: 'Vertical palto',
    idCrop: 'Crop',
    idReset: 'Reset',
    idResetDone: 'Settings reset ho gayi.',
    idNeedImage: 'Pehle photo chuno.',
    cropTitle: 'Crop',
    cropApply: 'Crop lagao',
    cropFull: 'Poori image',
    cropHint: 'Area chunne ke liye box ya uske handles kheencho.',
    cropUnavailable: 'Crop tool available nahi hai.',
    switchToCloudQr: '4G Cloud QR chalu karein',
    cloudSyncNow: 'Abhi Sync Karo',
    cloudSignOut: 'Sign Out',
    cloudSigningIn: 'Sign in ho raha hai…',
    cloudGoogleWait: 'Browser me Google sign-in poora karein…',
    cloudConfirmEmail: 'Account ban gaya! Email inbox me confirm karke Sign In karein.',
    cloudNeedFields: 'Email aur password (kam se kam 6 akshar) dalein.',
    cloudSyncing: 'Sync ho raha hai…',
    cloudSynced: 'Sync ho gaya',
    cloudPendingOutbox: 'pending update(s)',
    cloudUpToDate: 'Sab synced hai',
    copies: 'Copies',
    printOpts: 'Options',
    optRange: 'Page',
    optAllPages: 'Saare page',
    optOneSide: '1-Side',
    optDuplex: '2-Side',
    optPerSheetSuffix: '/sheet',
    optA4Fit: 'A4 Fit',
    optNoFit: 'Asli size',
    pageRangeLabel: 'Page range (khali = Sab)',
    pageRangePh: 'jaise 1-5, 8',
    sidesLabel: 'Sides',
    sidesSingle: '1-Side',
    sidesDuplex: '2-Side (Duplex)',
    ppsLabel: 'Ek sheet par page',
    ppsOption1: '1 page / sheet',
    ppsOption2: '2 page / sheet',
    ppsOption4: '4 page / sheet',
    fitA4Label: 'A4 auto-fit',
    billableLabel: 'billable',
    ownerPhoneLabel: 'Owner WhatsApp / Phone (optional)',
    planStudioTitle: 'Plan & Activation Studio',
    planStatusLabel: 'License status',
    planDaysLabel: 'Din baaki',
    planDaysUnit: 'din baaki',
    planCurrentLabel: 'Current plan',
    planMachineLabel: 'Machine Code',
    planMachineHint: 'WhatsApp (+91 7842076378) par yeh Machine Code bhejkar activation key lein.',
    planMachineCopied: 'Machine code copy ho gaya',
    planRefreshBtn: 'Refresh Online Status',
    planRefreshing: 'License check ho raha hai…',
    planRefreshed: 'License status update ho gaya',
    planExportCsvBtn: 'Export History CSV',
    planChooseHeading: 'PrintSmart Arena Plan Chunein',
    plan1mTitle: '1 Mahina',
    plan3mTitle: '3 Mahine',
    plan6mTitle: '6 Mahine',
    plan1yTitle: '1 Saal',
    planLifetimeTitle: 'Lifetime Offline / Custom',
    planLifetimePrice: 'WhatsApp par poochhein',
    planLifetimeNote: 'Lifetime me offline app, Khata aur LAN printing hamesha chalega; Cloud QR /s/ yearly add-on rahega.',
    planSave48: '₹48 bachao',
    planSave195: '₹195 bachao · Popular',
    planSave589: '₹589 bachao · Best Value',
    planPayLabel: 'Pay',
    planFeatureFull: 'Sabhi desktop features + Cloud QR /s/',
    planWhatsappPay: 'WhatsApp par Pay & Activate',
    planKeyTitle: 'Offline Activation Key',
    planKeyHint: 'WhatsApp (+91 7842076378) par mili PSA1.* key yahan paste karke turant activate karein.',
    planKeyPlaceholder: 'PSA1.xxxx.yyyy key yahan paste karein',
    planActivateKey: 'Key Activate Karo',
    planKeyEmpty: 'Pehle PSA1.* activation key paste karo.',
    planKeyOk: 'License activate ho gaya!',
    planCloudActive: 'Cloud QR /s/ chalu hai',
    planCloudOfflineOnly: 'Sirf offline · Cloud QR /s/ yearly add-on',
    planLifetimeBadge: 'Lifetime',
    planTrialLabel: '30-Din Free Trial',
    planExplainStarter: 'Offline starter chalu hai (48h). 30-din trial verify karne ke liye ek baar internet connect karo.',
    planExplainTrial: 'Aapka 30-din free trial chalu hai. Jab chahein WhatsApp par plan le sakte hain.',
    planExplainLicensed: 'Aapka PrintSmart Arena license active hai. Sabhi features bina rukawat chalenge.',
    planExplainExpired: 'Trial khatam ho gaya — WhatsApp (+91 7842076378) par plan chuno aur key paste karo.',
    planExplainSubExpired: 'Plan khatam ho gaya — naye order chalu karne ke liye WhatsApp (+91 7842076378) par renew karein.',
    planExplainNeedsOnline: 'Trial verify karne ke liye ek baar internet connect karke Refresh Online Status dabao (ya key paste karo).',
    planExplainClock: 'PC ki date aur time sahi karo, phir Refresh Online Status dabao.',
    planExplainRevoked: 'License band hai — WhatsApp (+91 7842076378) par support se sampark karein.',
    planExplainDeviceLimit: 'Device limit poori ho gayi — WhatsApp (+91 7842076378) par device reset karwayein.',
    updatePillLabel: 'Update',
    updateRecommended: 'Naya update aaya hai',
    updateDownloading: 'Download ho raha hai',
    updateChecking: 'Check ho raha hai…',
    updateUpToDate: 'Up to date hai',
    updateReadyShort: 'ready',
    updateRestartNow: 'Restart aur Update Karo',
    updateLater: 'Baad mein',
    updateAvailableSub: 'Background me download ho raha hai — aapki printing nahi rukegi.',
    updateReadySub: 'Install ke liye taiyar. Orders ke beech kabhi bhi restart karein.',
    updateFailed: 'Update check fail hua',
    helpArenaTitle: 'Arena — Online Execution Studio',
    helpArenaDesc: 'Arena (arenaai.in) dwara nirmit. Cloud execution tools, shop automation aur print.arenaai.in par support.',
    receiptBtn: 'Parchi',
    receiptTitle: 'Receipt / Parchi',
    receiptPrintBtn: 'Parchi Print karo',
    receiptCloseBtn: 'Band karo',
    receiptPullHint: 'Neeche khinch kar faado',
    receiptFooter: 'Print ke baad files auto-delete · PrintSmart Arena',
    helpArenaBtn: 'arenaai.in kholein ↗',
    planLimitsHeading: 'Plan limits aur fark',
    planColFeature: 'Suvidha',
    planColTrial: '30-Din Trial',
    planColPaid: 'Paid (1m–1y)',
    planColLifetime: 'Lifetime Offline',
    planRowOrders: 'Orders aur Queue',
    planRowOrdersVal: 'Unlimited',
    planRowPrinters: 'Printers aur Counters',
    planRowPrintersVal: 'B/W + Colour + Fallback',
    planRowFiles: 'Max File Size',
    planRowFilesVal: '1 GB Wi-Fi · 100 MB Cloud',
    planRowUsers: 'Users aur Lock',
    planRowUsersVal: 'Owner + Staff PIN',
    planRowAnalytics: 'Reports aur Tools',
    planRowAnalyticsVal: 'Khata · Tally · Peak Hours · Studio',
    planRowCloud: '4G Cloud QR aur Owner PWA',
    planValFull: 'Shamil hai ✓',
    planValAddon: 'Yearly add-on',
    counterNameLabel: 'Is counter ka naam',
    bwPrinterLabelField: 'B/W printer naam',
    colourPrinterLabelField: 'Colour printer naam',
    assignedCounterLabel: 'Counter',
    reassignCounterOpt: 'Counter route',
    countersOnlineFmt: '{count} counter active',
    counterReassigned: 'Order {counter} par bheja gaya',
    primaryOfflineTakeover: 'Primary offline: Take over',
    primaryOfflineWarn: 'Primary counter PC offline hai. Print karne se pehle takeover confirm karein.',
    takeoverConfirmOk: 'Takeover chalu ho gaya — ab is counter se print kar sakte hain.',
    pairTitle: 'Multi-Counter Pairing',
    pairGenerateCode: '6-digit Pairing Code banayein',
    pairCodeHint: 'Primary PC par code banayein, phir 10 minute me Counter #2 par daalein.',
    pairJoinTitle: 'Primary Counter PC se jodein',
    pairPrimaryUrlPh: 'http://192.168.1.10:4180',
    pairCodePh: '6-digit code',
    pairJoinBtn: 'Primary se jodein',
    pairUnpairBtn: 'Primary se hatayein',
    pairRevokeBtn: 'Hatao',
    pairRevokedMsg: 'Primary PC ne is counter ka access hata diya.',
    pairConnectedMsg: 'Primary counter se jud gaya',
    pairNoDevices: 'Abhi koi secondary counter joda nahi gaya.',
    statusNeedsReview: 'Check Karein',
    needsReviewBanner: 'Pehle print shuru hokar beech me ruk gaya tha. Dobara print se pehle printer tray check karein.',
    needsReviewMarkDone: 'Ho gaya mark karein',
    needsReviewPrintNow: 'Abhi print karein',
    claimConflictMsg: 'Yeh order doosre counter ne le liya hai.',
    rolePrimaryLabel: 'Primary',
    roleSecondaryLabel: 'Secondary',
  },
  te: {
    navCounter: 'కౌంటర్', navHistory: 'చరిత్ర', navKhata: 'ఖాతా', navSettings: 'సెట్టింగ్స్', navHelp: 'సహాయం', navPlan: 'ప్లాన్',
    welcomeTitle: 'మీ ప్రింట్ షాప్‌ను ఆన్‌లైన్‌లోకి తీసుకురండి', welcomeSub: 'కస్టమర్ QR స్కాన్ చేసి ఫైల్ పంపిస్తారు, మీరు Approve నొక్కితే ప్రింట్ వస్తుంది. ముందు 3 చిన్న దశలు.',
    welcomeStep1: 'షాప్ వివరాలు మరియు ధరలు', welcomeStep2: 'ప్రింటర్ ఎంచుకోండి, టెస్ట్ ప్రింట్', welcomeStep3: 'QR పోస్టర్ ప్రింట్ చేయండి',
    welcomeStart: 'ప్రారంభించండి (2 నిమిషాలు)', welcomeHelp: 'ముందు గైడ్ చదవండి', welcomeNote: '30 రోజుల ఉచిత ట్రయల్. ఆ తర్వాత చిన్న నెలవారీ ప్లాన్.',
    bootLangTitle: 'మీ భాషను ఎంచుకోండి', bootLangSub: 'తర్వాత సెట్టింగ్స్‌లో మార్చుకోవచ్చు.',
    bootLangSoon: 'గుజరాతీ, మరాఠీ, తమిళం, కన్నడ త్వరలో వస్తాయి.',
    bootModeTitle: 'దుకాణం కౌంటర్, ఒకే స్క్రీన్‌పై',
    bootModeLocal: 'లోకల్ (Wi-Fi)', bootModeLocalSub: 'ఇంటర్నెట్ లేకుండా వాడండి. కస్టమర్ ఫోన్ దుకాణం Wi-Fi కి కనెక్ట్ అవుతుంది.',
    bootModeCloud: 'క్లౌడ్ అకౌంట్', bootModeCloudSub: 'ఆన్‌లైన్ QR - కస్టమర్ ఎక్కడి నుండైనా అప్‌లోడ్ చేయవచ్చు.',
    bootModeSkip: 'తర్వాత చేసుకోవచ్చు', bootContinue: 'కొనసాగించు',
    bootCloudGoogle: 'Google', bootCloudEmail: 'ఈమెయిల్',
    bootCloudSignIn: 'సైన్ ఇన్', bootCloudSignUp: 'ఖాతా సృష్టించు',
    bootCloudNeedFields: 'ఈమెయిల్ మరియు పాస్‌వర్డ్ (6+ అక్షరాలు) ఇవ్వండి.',
    bootCloudSigningIn: 'సైన్ ఇన్ అవుతోంది…', bootCloudSignedIn: 'క్లౌడ్ ఖాతా కనెక్ట్ అయింది.',
    bootCloudFailed: 'సైన్ ఇన్ కాలేదు. లోకల్‌తో కొనసాగించవచ్చు.',
    bootCloudConfirm: 'ఈమెయిల్ నిర్ధారించిన తర్వాత సైన్ ఇన్ చేయండి.',
    bootDevicesTitle: 'మీ పరికరాలను కనెక్ట్ చేయండి', bootDevicesSub: 'ప్రింటర్లు, Wi-Fi, క్లౌడ్ లైవ్‌గా చెక్ అవుతున్నాయి.',
    bootDevHub: 'కౌంటర్', bootDevBw: 'ప్రింటర్ (B/W)', bootDevColour: 'ప్రింటర్ (కలర్)',
    bootDevWifi: 'షాప్ Wi-Fi', bootDevCloud: 'ఇంటర్నెట్ / క్లౌడ్', bootDevUpi: 'UPI (ఐచ్ఛికం)',
    bootDevNoPrinter: 'ప్రింటర్ ఆన్ చేయండి లేదా USB తో కనెక్ట్ చేయండి', bootDevPickPrinter: 'సెట్టింగ్స్‌లో ప్రింటర్ ఎంచుకోండి',
    bootDevNoWifi: 'Wi-Fi అదే నెట్‌వర్క్‌లో ఉండాలి', bootDevCloudNoNet: 'ఇంటర్నెట్ లేదు',
    bootDevCloudLater: 'తర్వాత సెట్టింగ్స్ నుండి లాగిన్ చేయండి', bootDevUpiLater: 'సెట్టింగ్స్‌లో UPI ID ఇవ్వండి',
    bootDevOptional: 'ఐచ్ఛికం',
    bootDevWifiHint: 'కస్టమర్ ఫోన్ అదే Wi-Fi లో ఉండాలి', bootDevUpiTip: 'విజార్డ్ స్టెప్ 1 లో UPI ID ఇవ్వవచ్చు', bootRetry: 'మళ్లీ ప్రయత్నించు',
    bootReadyTitle: 'అంతా సిద్ధంగా ఉంది', bootReadyStart: 'సెటప్ ప్రారంభించండి', bootReadyCounter: 'కౌంటర్ తెరవండి',
    bootSummaryPrinters: 'ప్రింటర్ సిద్ధం', bootReadyNone: 'పరికరం ఏదీ కనబడలేదు - అయినా వాడవచ్చు',
    devicesCheck: 'పరికరాల చెక్', devicesCheckHint: 'ప్రింటర్, Wi-Fi, క్లౌడ్ ఒకే స్క్రీన్‌పై.',
    setupTitle: 'షాప్ సెటప్', shopName: 'షాప్ పేరు', rates: 'ధరలు (₹ పేజీకి)', look: 'షాప్ లుక్', darkMode: 'డార్క్ మోడ్',
    upiId: 'UPI ID (ఐచ్ఛికం)', upiHint: 'కస్టమర్లు ఫోన్‌లో UPI ద్వారా చెల్లించవచ్చు. మీ సౌండ్‌బాక్స్‌లో చెల్లింపును నిర్ధారించండి.',
    invalidUpi: 'తప్పుడు UPI ID (ఉదా: name@okaxis)', invalidRates: 'ధరలు 0 లేదా అంతకంటే ఎక్కువ ఉండాలి.',
    printer: 'ప్రింటర్ ఎంచుకోండి', selectPrinter: 'ప్రింటర్', defaultPrinter: 'డిఫాల్ట్ ప్రింటర్', printerHint: 'పాప్‌అప్‌లు లేకుండా నేరుగా సరైన ప్రింటర్‌పై ప్రింట్ అవుతుంది.', testPrint: 'టెస్ట్ ప్రింట్',
    printerRouting: 'మల్టీ-ప్రింటర్ రూటింగ్', printerBwLabel: 'B/W ప్రింటర్', printerColourLabel: 'కలర్ ప్రింటర్', printerFallbackLabel: 'డిఫాల్ట్ / ఫాల్‌బ్యాక్ ప్రింటర్',
    alertsSystem: 'అలర్ట్‌లు & స్టార్టప్', ownerWhatsappLabel: 'ఓనర్ WhatsApp అలర్ట్ నంబర్', ownerWhatsappHint: 'త్వరిత WhatsApp అప్‌డేట్‌లు & రిమైండర్‌ల కోసం ఉపయోగించబడుతుంది.',
    updateChannelLabel: 'అప్‌డేట్ ఛానల్', channelStable: 'Stable (సిఫార్సు చేయబడింది)', channelBeta: 'Beta (కొత్త ఫీచర్లు)',
    autoStartLabel: 'Windows తో ఆటోమేటిక్‌గా ప్రారంభించు', voiceAlertLabel: 'కొత్త ఆర్డర్ వస్తే వాయిస్‌తో తెలియజేయి',
    printerReady: 'సిద్ధం', printerBusy: 'బిజీ', printerOffline: 'ఆఫ్‌లైన్', printerError: 'ఎర్రర్', printerPaper: 'పేపర్/ఇంక్',
    qrTitle: 'మీ షాప్ QR', qrHint: 'కౌంటర్‌పై అతికించండి. కస్టమర్లు స్కాన్ చేసి ఫైల్స్ పంపుతారు.', copy: 'కాపీ', poster: 'QR పోస్టర్ ప్రింట్',
    tabShop: 'షాప్ & ధరలు', tabPoster: 'QR పోస్టర్ స్టూడియో', tabPrinter: 'ప్రింటర్ & అలర్ట్స్', tabSecurity: 'రూపం & లాక్',
    posterStudio: 'QR పోస్టర్ డిజైనర్', posterTemplate: 'టెంప్లేట్ శైలి', posterColor: 'పోస్టర్ రంగు',
    posterTitle: 'కస్టమ్ హెడ్‌లైన్ (ఐచ్ఛికం)', posterSubtitle: 'కౌంటర్ నోట్ / ఫోన్ / చిరునామా (ఐచ్ఛికం)',
    posterBrand: '"Powered by PrintSmart" ఫుటర్ చూపించు', exportPng: 'PNG సేవ్', exportPdf: 'PDF సేవ్', livePreview: 'లైవ్ ప్రింట్ ప్రివ్యూ',
    mktTitle: 'మార్కెటింగ్ కిట్', mktPreview: 'ప్రివ్యూ చూడండి', mktPrint: 'ప్రింట్ చేయండి',
    mktStatusRates: 'Status Rate Card', mktStandee: 'Counter Standee', mktExamRush: 'Exam Rush Notice', mktUpiDesk: 'UPI Desk Card',
    staffTitle: 'Staff PIN & అనుమతులు', staffHint: 'Staff లాగిన్‌కు కౌంటర్ మాత్రమే కనిపిస్తుంది, మీరు ఎక్కువ అనుమతి ఇస్తే తప్ప.',
    staffPinPh: 'Staff PIN (4-8 అంకెలు)', staffSet: 'Staff PIN పెట్టండి', staffClear: 'Staff PIN తీసివేయండి',
    staffKhata: 'ఖాతా', staffReports: 'రిపోర్ట్‌లు & హిస్టరీ', staffSettings: 'సెట్టింగ్‌లు', staffRefunds: 'రిఫండ్‌లు',
    roleStaff: 'Staff', roleOwner: 'Owner',
    tvTitle: 'టోకెన్ TV (/display)', tvBanner: 'నోటీసు బ్యానర్ (ఐచ్ఛికం)', tvChime: 'కొత్త టోకెన్‌కు చైమ్',
    tvFont: 'టోకెన్ ఫాంట్ సైజు', tvFontNormal: 'సాధారణ', tvFontLarge: 'పెద్దది',
    tvShowUpi: 'TVలో UPI QR చూపించండి', tvCounterLabel: 'TVలో కౌంటర్ పేరు',
    waBillLabel: 'బిల్లు', waReorder: 'WhatsAppలో మళ్లీ ఆర్డర్ చేయండి',
    refundBtn: 'రిఫండ్', refundPrompt: 'రిఫండ్ మొత్తం (₹)', refundDone: 'రిఫండ్ నమోదైంది', refundBad: 'సరియైన రిఫండ్ మొత్తం రాయండి',
    shopWhatsappLabel: 'షాప్ WhatsApp నంబర్ (కస్టమర్ మళ్లీ ఆర్డర్ కోసం, ఐచ్ఛికం)', shopWhatsappHint: 'మీరు ఇది రాస్తేనే కస్టమర్‌కు WhatsApp రీఆర్డర్ బటన్ కనిపిస్తుంది.',
    posterSaved: 'పోస్టర్ సేవ్ అయింది',
    posterUpiId: 'UPI ID (QR గా మారుతుంది)', saveUpiQr: 'UPI QR సేవ్', upiQrReady: 'UPI QR సిద్ధం', upiQrSaved: 'UPI QR సేవ్ అయింది', zoomFit: 'Fit',
    tplNeon: 'Cyber Pop', tplNeonSub: 'నియాన్ డార్క్ గ్లో',
    tplBrutal: 'Neo-Brutalist', tplBrutalSub: 'బోల్డ్ స్టిక్కర్ ఫ్రేమ్',
    tplCampus: 'Campus Bento', tplCampusSub: 'హాస్టల్ & కాలేజ్',
    tplHologram: 'Aurora Frame', tplHologramSub: 'గ్రేడియంట్ గ్లాస్',
    tplStandee: 'స్టాండీ', tplStandeeSub: 'క్లాసిక్ ఫ్రేమ్', tplInk: 'ఇంక్-సేవర్ B/W', tplInkSub: 'లేజర్ ప్రింటర్ల కోసం',
    tplBold: 'బోల్డ్ హెడర్', tplBoldSub: 'దూరం నుండి కనిపిస్తుంది', tplSplit: 'డ్యూయల్ స్కాన్ + పే', tplSplitSub: 'రెండు QR లు పక్కపక్కనే',
    tplMinimal: 'మినిమల్', tplMinimalSub: 'శుభ్రమైన డిజైన్',
    qrStyleLabel: 'QR శైలి', qrStyleSquare: 'స్క్వేర్', qrStyleRounded: 'రౌండెడ్', qrStyleDots: 'డాట్స్', qrStyleDiamond: 'డైమండ్',
    qrEyeLabel: 'QR కార్నర్ శైలి', qrEyeSharp: 'షార్ప్', qrEyeRounded: 'రౌండెడ్', qrEyeLeaf: 'లీఫ్',
    qrBadgeLabel: 'మధ్య బ్యాడ్జ్',
    posterLang: 'భాష', posterSize: 'పేపర్ సైజు', posterRates: 'పేజీ ధరలు చూపించు', posterUpi: 'UPI పేమెంట్ QR జతచేయి',
    appLock: 'యాప్ లాక్', appLockHint: 'సెట్టింగ్స్, చరిత్ర మరియు ఖాతా తెరవడానికి PIN లేదా పాస్‌వర్డ్. కస్టమర్ ఆర్డర్లకు ఆటంకం ఉండదు.',
    lockType: 'లాక్ రకం', pinOption: '4–8 అంకెల PIN', passwordOption: 'పాస్‌వర్డ్', newSecret: 'కొత్త PIN / పాస్‌వర్డ్', confirmSecret: 'నిర్ధారించు',
    saveLock: 'లాక్ సేవ్ చేయి', removeLock: 'లాక్ తొలగించు', lockNow: 'ఇప్పుడే లాక్ చేయి', lockStatusOn: 'ఆన్', lockStatusOff: 'ఆఫ్',
    lockedToast: 'లాక్ చేయబడింది', enterPin: 'PIN / పాస్‌వర్డ్ నమోదు చేయండి', wrongPin: 'తప్పుడు PIN / పాస్‌వర్డ్. మళ్లీ ప్రయత్నించండి', mismatch: 'రెండూ సరిపోలలేదు',
    planTitle: 'ట్రయల్ ముగిసింది', planSub: 'PrintSmart Arena ప్లాన్ ఎంచుకోండి. పాత ఆర్డర్లు సురక్షితంగా ఉంటాయి మరియు ప్రింట్ చేయవచ్చు.',
    buyPlan: 'ప్లాన్ కొనండి', openCounter: 'కౌంటర్ తెరవండి (పెండింగ్ ప్రింట్)', planNote: 'ప్లాన్లు print.arenaai.in లో. యాక్టివేట్ అయ్యే వరకు కొత్త అప్‌లోడ్‌లు ఆగుతాయి.',
    trialExpired: 'ట్రయల్ ముగిసింది — కొత్త అప్‌లోడ్‌లు ఆగాయి', trialLeft: 'మిగిలిన ట్రయల్ రోజులు',
    back: '← వెనుకకు', next: 'తర్వాత →', finish: 'ప్రారంభించు',
    pending: 'కొత్త ఆర్డర్లు', waitingPrint: 'ప్రింట్ కోసం వేచి ఉన్నాయి', doneToday: 'ఈరోజు ప్రింట్ అయినవి', collected: 'వసూలు అయింది',
    settings: 'సెట్టింగ్స్', myQr: 'నా QR', nowServing: 'ప్రస్తుత ఆర్డర్', queue: 'ఆర్డర్లు', selectMode: 'బ్యాచ్', printSelected: 'ఎంచుకున్నవి ప్రింట్ చేయి', batchSelected: 'ఎంచుకున్నవి',
    rushMode: 'రష్', rushOnBadge: 'రష్ మోడ్', expressTag: 'ఫాస్ట్',
    displayScreen: 'డిస్ప్లే', voiceOn: 'వాయిస్ ఆన్', voiceOff: 'వాయిస్ ఆఫ్',
    empty: 'ఇంకా ఆర్డర్లు లేవు. కస్టమర్ QR స్కాన్ చేసి ఫైల్ పంపిస్తారు.',
    cancel: 'రద్దు', ok: 'సరే', approve: 'ఆమోదించు = ప్రింట్', reject: 'తిరస్కరించు', printNow: 'ఇప్పుడే ప్రింట్', retry: 'మళ్లీ ప్రింట్', markDone: 'పూర్తయింది', done: 'పూర్తయింది', reprint: 'రీప్రింట్',
    openFile: 'ఫైల్ తెరువు', editOrder: 'పేజీలు / బిల్ మార్చు', editBillTitle: 'ఆర్డర్ బిల్ మార్చు', fileOpened: 'ప్రివ్యూ కోసం ఫైల్ తెరవబడింది',
    editImage: 'మార్చు', imgPreviewAlt: 'ఫైల్ ప్రివ్యూ', previewUnavailable: 'ప్రివ్యూ అందుబాటులో లేదు',
    imgEditTitle: 'చిత్రం మార్చు', imgEditRotate: 'తిప్పు', imgEditFlipH: 'ఫ్లిప్ H', imgEditFlipV: 'ఫ్లిప్ V',
    imgEditBrightness: 'బ్రైట్‌నెస్', imgEditContrast: 'కాంట్రాస్ట్',
    imgEditHint: 'క్రాప్, తిప్పు, ఫ్లిప్ లేదా సర్దుబాటు చేయి. మార్చిన చిత్రమే ప్రింట్ అవుతుంది.',
    imgEditReset: 'రీసెట్', imgEditApply: 'మార్పులు వర్తించు', imgEditSaved: 'చిత్రం అప్‌డేట్ అయింది', imgEditSaveFail: 'చిత్రం సేవ్ కాలేదు',
    newOrders: 'కొత్త ఆర్డర్లు', printing: 'ప్రింట్ అవుతోంది', printOk: 'ప్రింట్ అయింది', printFail: 'ప్రింట్ విఫలమైంది',
    noPrinter: 'Windows లో ప్రింటర్ దొరకలేదు.', testOk: 'టెస్ట్ పేజీ ప్రింటర్‌కు పంపబడింది.', testFail: 'టెస్ట్ ప్రింట్ విఫలమైంది',
    confirmReject: 'ఈ ఆర్డర్‌ను తిరస్కరించాలా?', rejectBody: 'కస్టమర్ ఫైల్ ప్రింట్ కాదు. దీన్ని వెనక్కి తీసుకోలేము.', yesReject: 'అవును, తిరస్కరించు',
    copied: 'లింక్ కాపీ అయింది', offline: 'లోకల్ సర్వర్ పనిచేయడం లేదు.', updateReady: 'అప్‌డేట్ సిద్ధంగా ఉంది', install: 'అప్‌డేట్ ఇన్‌స్టాల్ చేయి',
    noOrdersSelected: 'కనీసం ఒక ఆర్డర్ ఎంచుకోండి', batchDone: 'బ్యాచ్ పూర్తయింది',
    paidHint: 'ముందు డబ్బు తీసుకోండి, తర్వాత Approve నొక్కండి.',
    serverOffline: 'సర్వర్ ఆఫ్‌లైన్', restartApp: 'యాప్ రీస్టార్ట్ చేయండి. ఇంకా పనిచేయకపోతే సపోర్ట్‌కు కాల్ చేయండి.',
    printerMissing: 'ప్రింటర్ కనుగొనబడలేదు. సెట్టింగ్స్‌లో మళ్లీ ఎంచుకోండి.',
    soundOn: 'సౌండ్ ఆన్', soundOff: 'సౌండ్ ఆఫ్',
    noOrderTitle: 'ఆర్డర్ ఎంచుకోలేదు', noOrderText: 'కొత్త ఆర్డర్లు ఇక్కడ ఆటోమేటిక్‌గా కనిపిస్తాయి.',
    file: 'ఫైల్', bill: 'బిల్', time: 'సమయం', customer: 'కస్టమర్', token: 'టోకెన్', type: 'రకం', price: 'ధర', status: 'స్థితి', pages: 'పేజీలు', orders: 'ఆర్డర్లు', payment: 'చెల్లింపు',
    statusPending: 'కొత్తది', statusApproved: 'ప్రింట్ సిద్ధం', statusFailed: 'ప్రింట్ ఫెయిల్', statusPrinted: 'ప్రింట్ అయింది', statusDone: 'పూర్తయింది', statusRejected: 'తిరస్కరించారు',
    localServer: 'లోకల్ సర్వర్', version: 'వెర్షన్',
    today: 'ఈరోజు', week: '7 రోజులు', month: '30 రోజులు', all: 'అన్నీ', historyEmpty: 'ఈ సమయంలో ఆర్డర్లు లేవు.', exportCsv: 'CSV సేవ్', csvSaved: 'CSV రిపోర్ట్ సేవ్ అయింది',
    peakHoursTitle: 'అత్యంత రద్దీ గంటలు', peakBusiest: 'అత్యంత రద్దీ', peakEmpty: 'ఈ సమయంలో ఆర్డర్లు లేవు.',
    drawerTitle: 'డ్రాయర్ లెక్క', drawerCash: 'నగదు', drawerUpi: 'UPI', drawerKhataAdded: 'ఖాతా క్రెడిట్', drawerKhataCollected: 'ఖాతా వసూలు', drawerReprints: 'రీప్రింట్లు', drawerNet: 'నికరం',
    payCash: 'క్యాష్', payUpi: 'UPI', payKhata: 'ఖాతా', autoRoute: 'ఆటో రూట్', whatsappAlert: 'WhatsApp',
    keyApprove: 'ఆమోదించు & ప్రింట్', keyKhata: 'ఖాతాలో వేయి', keyRetry: 'మళ్లీ ప్రింట్', keyWhatsapp: 'WhatsApp',
    khataTitle: 'ఖాతా — ఉధార్ పుస్తకం', khataAdd: '+ కస్టమర్ చేర్చు', khataReceivable: 'మొత్తం రావాల్సినది', khataCustomers: 'కస్టమర్లు', khataTotalPaid: 'మొత్తం వసూలు',
    khataNewCustomer: 'కస్టమర్ చేర్చు / మార్చు', phoneLabel: 'ఫోన్', khataNoteLabel: 'నోట్ (ఐచ్ఛికం)',
    khataEmpty: 'ఇంకా ఖాతా కస్టమర్లు లేరు. రెగ్యులర్ విద్యార్థులు లేదా విభాగాలను చేర్చండి.',
    khataCollect: 'వసూలు ₹', khataCharge: 'బిల్ చేర్చు', khataRemind: 'WhatsApp రిమైండర్', khataDelete: 'తొలగించు',
    khataBalDue: 'బాకీ', khataBalClear: 'క్లియర్', khataSelectCustomer: 'ఆర్డర్ ఖాతాలో వేయి', khataAmount: 'మొత్తం (₹)', khataNameReq: 'కస్టమర్ పేరు నమోదు చేయండి',
    khataCharged: 'ఖాతాలో చేర్చబడింది', khataSettled: 'చెల్లింపు నమోదు అయింది', khataConfirmDel: 'ఈ ఖాతా కస్టమర్‌ను తొలగించాలా?',
    enterWaPhone: 'WhatsApp అప్‌డేట్ పంపు', waPhonePrompt: 'కస్టమర్ WhatsApp నంబర్ (10 అంకెలు)', waMissing: 'సరైన WhatsApp నంబర్ నమోదు చేయండి',
    shopDetails: 'షాప్ వివరాలు', save: 'సేవ్ చేయి', saved: 'సేవ్ అయింది', lookHint: 'థీమ్ మరియు డార్క్/లైట్ కౌంటర్ రూపాన్ని మాత్రమే మారుస్తాయి. ఆర్డర్లకు మార్పు ఉండదు.',
    appInfo: 'యాప్ సమాచారం', checkUpdate: 'అప్‌డేట్ తనిఖీ', updateNone: 'యాప్ అప్‌టుడేట్‌గా ఉంది.', updateOffline: 'అప్‌డేట్లు ఇన్‌స్టాల్ చేసిన యాప్‌లో మాత్రమే పనిచేస్తాయి.',
    helpSetup: 'మొదటిసారి సెటప్', helpSetup1: 'సెట్టింగ్స్ → షాప్ పేరు మరియు ధరలు → సేవ్.', helpSetup2: 'ప్రింటర్ ఎంచుకోండి → టెస్ట్ ప్రింట్. టెస్ట్ పేజీ ప్రింట్ కావాలి.', helpSetup3: 'నా QR → QR పోస్టర్ ప్రింట్. కౌంటర్‌పై అతికించండి.', helpSetup4: 'కస్టమర్ అదే Wi-Fi ఫోన్ నుండి స్కాన్ చేస్తారు.',
    helpDaily: 'రోజువారీ పని', helpDaily1: 'కొత్త ఆర్డర్ శబ్దంతో పాటు టోకెన్ నంబర్‌తో వస్తుంది.', helpDaily2: 'డబ్బు తీసుకోండి. తర్వాత పెద్ద Approve = Print నొక్కండి.', helpDaily3: 'ప్రింట్ విఫలమైతే Retry print నొక్కండి. ఫైల్ సురక్షితంగా ఉంటుంది.',
    helpProblems: 'సమస్య వస్తే', helpProb1: 'ఫోన్ పేజీ తెరుచుకోకపోతే? అదే Wi-Fi + Windows Firewall లో అనుమతి ఇవ్వండి.', helpProb2: 'ప్రింటర్ పనిచేయకపోతే? సెట్టింగ్స్ → టెస్ట్ ప్రింట్, డ్రైవర్ రీఇన్‌స్టాల్ చేయండి.', helpProb3: 'ఆర్డర్ ప్రింట్ కాలేదా? Retry print నొక్కండి; ఫైల్ తెరుచుకుంటుంది.', helpProb4: 'అన్నీ విఫలమైతే? యాప్ రీస్టార్ట్ చేయండి. ఆర్డర్లు సేవ్ అయి ఉంటాయి.',
    helpSupport: 'సహాయం', helpSupportText: 'WhatsApp సపోర్ట్ హిందీ/ఇంగ్లీష్/తెలుగు. రిమోట్ సెటప్ సహాయం అందుబాటులో ఉంది.',
    tabCloud: 'క్లౌడ్ ఖాతా',
    cloudPillOnline: 'క్లౌడ్ ఆన్‌లైన్',
    cloudPillOffline: 'క్లౌడ్ ఆఫ్‌లైన్ · LAN',
    cloudPillLocal: 'Wi-Fi మాత్రమే · 4G ఆన్',
    crashRecoveredMsg: 'పవర్ కట్/రీస్టార్ట్ వల్ల ఆగిపోయిన ఆర్డర్(లు) — Retry కోసం Print failed గా గుర్తించాము',
    dismiss: 'తొలగించు',
    cloudTitle: 'క్లౌడ్ ఖాతా',
    cloudSub: 'వేరే నెట్‌వర్క్ అయినా 4G/5G ద్వారా ఎక్కడి నుండైనా కస్టమర్ అప్‌లోడ్‌లు తీసుకోవడానికి సైన్ ఇన్ చేయండి.',
    cloudGoogle: 'Google తో కొనసాగండి',
    cloudOrEmail: 'లేదా ఇమెయిల్‌తో',
    cloudShopLabel: 'షాప్ పేరు (కొత్త ఖాతాకు)',
    cloudEmailLabel: 'ఇమెయిల్',
    cloudPasswordLabel: 'పాస్‌వర్డ్',
    cloudSignIn: 'సైన్ ఇన్',
    cloudCreate: 'షాప్ ఖాతా సృష్టించండి',
    cloudBranchLabel: 'బ్రాంచ్',
    cloudLinkLabel: 'క్లౌడ్ QR లింక్',
    cloudSyncLabel: 'సింక్',
    cloudQrModeLabel: 'కస్టమర్ QR మోడ్',
    qrModeCloudTitle: 'క్లౌడ్ QR — 4G పై పనిచేస్తుంది',
    qrModeCloudSub: 'కస్టమర్లు ఎక్కడి నుండైనా మొబైల్ డేటాతో అప్‌లోడ్ చేయవచ్చు',
    qrModeLanTitle: 'ఆఫ్‌లైన్ Wi-Fi QR — ఇంటర్నెట్ అవసరం లేదు',
    qrModeLanSub: 'ఇంటర్నెట్ లేకుండా షాప్ Wi-Fi పై పనిచేస్తుంది',
    qrModeBadgeCloud: 'క్లౌడ్ QR',
    qrModeBadgeLan: 'ఆఫ్‌లైన్ Wi-Fi QR',
    switchQrMode: 'ఆఫ్‌లైన్ Wi-Fi QR కు మార్చు',
    qrModeBadgeBoth: 'రెండు QRలు',
    qrModeBothTitle: 'రెండు QRలు - Wi-Fi + 4G',
    qrModeBothSub: 'పెద్ద ఫైల్ షాప్ Wi-Fi నుండి, మిగతావి ఎక్కడి నుండైనా',
    cloudPillBoth: 'Cloud + Wi-Fi',
    cloudLanLinkLabel: 'షాప్ Wi-Fi లింక్',
    dualQrPrint: 'రెండు QRలు ప్రింట్ చేయండి',
    navIdCard: 'ID కార్డ్',
    idStudioTitle: 'ID & ఫోటో స్టూడియో',
    idPrivacy: 'ప్రింట్ తర్వాత ఫైల్ ఆటో-డిలీట్. ఏదీ క్లౌడ్‌కు పంపబడదు.',
    idCardTitle: 'ID కార్డ్ (85.6 x 54 mm)',
    idFront: 'ముందు వైపు',
    idBack: 'వెనుక వైపు',
    idChoosePhoto: 'ఫోటో ఎంచుకోండి',
    idZoom: 'జూమ్',
    idBrightness: 'బ్రైట్‌నెస్',
    idContrast: 'కాంట్రాస్ట్',
    idPrintOptions: 'ప్రింట్ ఆప్షన్లు',
    idLayout: 'షీట్ లేఅవుట్',
    idLayoutA4: 'A4 షీట్ (ముందు + వెనుక)',
    idLayoutPhoto: '4x6 ఫోటో పేపర్',
    idSets: 'సెట్లు (కాపీలు)',
    idBleed: '2 mm బ్లీడ్',
    idCutMarks: 'కట్ గైడ్ లైన్లు',
    idMirrorBack: 'వెనుక వైపు మిర్రర్ (డ్యూప్లెక్స్ ఫ్లిప్)',
    idTotal: 'మొత్తం',
    idRateHint: 'రేటు Settings -> Shop & Rates లో సెట్ చేయండి.',
    idPrintBtn: 'Approve = Print ID',
    idNeedFront: 'ముందు వైపు ఫోటో మొదట ఎంచుకోండి.',
    idPrinted: 'ID షీట్ ప్రింటర్‌కు పంపబడింది.',
    idPrintFail: 'ID ప్రింట్ విఫలమైంది',
    idRateLabel: 'ID కార్డ్ సెట్ ధర ₹ (0 = దాచబడింది)',
    idModeCard: 'ID కార్డ్',
    idModePhoto: 'పాస్‌పోర్ట్ / స్టాంప్',
    phTitle: 'పాస్‌పోర్ట్ / స్టాంప్ ఫోటో',
    phBgClean: 'నేపథ్యం శుభ్రం చేయండి', phBgColour: 'నేపథ్య రంగు',
    phBgWhite: 'తెల్ల', phBgGrey: 'లేత బూడిద', phBgBlue: 'లేత నీలం', phBgNone: 'అసలు ఫోటో',
    idPhotoHeading: 'ఫోటో',
    phSizeLabel: 'ఫోటో సైజు',
    phPassport: 'పాస్‌పోర్ట్ 35 × 45 mm',
    phStamp: 'స్టాంప్ 25 × 30 mm',
    phSheet: 'పేపర్',
    phSheetA4: 'A4 షీట్',
    phSheetPhoto: '4×6 ఫోటో పేపర్',
    phCount: 'షీట్‌పై కాపీలు',
    phCapacityHint: 'ఈ పేపర్‌పై గరిష్ఠ ఫోటోలు',
    phPrintBtn: 'Approve = Print photos',
    phRateHint: 'రేటు Settings -> Shop & Rates లో సెట్ చేయండి.',
    photoRateLabel: 'ఫోటో షీట్ ధర ₹ (0 = దాచబడింది)',
    finishBinding: 'బైండింగ్',
    finishLamination: 'లామినేషన్',
    finishStaple: 'స్టేపులింగ్',
    finishPhotoPaper: 'ఫోటో పేపర్',
    finishingLabel: 'ఫినిషింగ్',
    tierAfterLabel: 'బల్క్ తర్వాత పేజీలు',
    tierBwLabel: 'బల్క్ B/W ₹',
    tierColourLabel: 'బల్క్ కలర్ ₹',
    preUploadTag: 'ఆన్‌లైన్',
    expiresAt: 'ఫైల్ గడువు',
    phNeedPhoto: 'మొదట ఫోటో ఎంచుకోండి.',
    phPrinted: 'ఫోటో షీట్ ప్రింటర్‌కు పంపబడింది.',
    phPrintFail: 'ఫోటో ప్రింట్ విఫలమైంది',
    idRotateL: 'ఎడమవైపు తిప్పండి',
    idRotateR: 'కుడివైపు తిప్పండి',
    idFlipH: 'అడ్డంగా తిప్పండి',
    idFlipV: 'నిలువుగా తిప్పండి',
    idCrop: 'క్రాప్',
    idReset: 'రీసెట్',
    idResetDone: 'సెట్టింగ్‌లు రీసెట్ అయ్యాయి.',
    idNeedImage: 'మొదట ఫోటో ఎంచుకోండి.',
    cropTitle: 'క్రాప్',
    cropApply: 'క్రాప్ వర్తించు',
    cropFull: 'పూర్తి చిత్రం',
    cropHint: 'ప్రాంతాన్ని ఎంచుకోడానికి బాక్స్ లేదా హ్యాండిల్స్ లాగండి.',
    cropUnavailable: 'క్రాప్ సాధనం అందుబాటులో లేదు.',
    switchToCloudQr: '4G క్లౌడ్ QR ఆన్ చేయండి',
    cloudSyncNow: 'ఇప్పుడే సింక్ చేయి',
    cloudSignOut: 'సైన్ అవుట్',
    cloudSigningIn: 'సైన్ ఇన్ అవుతోంది…',
    cloudGoogleWait: 'మీ బ్రౌజర్‌లో Google సైన్-ఇన్ పూర్తి చేయండి…',
    cloudConfirmEmail: 'ఖాతా సృష్టించబడింది! ఇమెయిల్‌లో నిర్ధారించి సైన్ ఇన్ చేయండి.',
    cloudNeedFields: 'ఇమెయిల్ మరియు పాస్‌వర్డ్ (కనీసం 6 అక్షరాలు) నమోదు చేయండి.',
    cloudSyncing: 'సింక్ అవుతోంది…',
    cloudSynced: 'సింక్ అయింది',
    cloudPendingOutbox: 'పెండింగ్ అప్‌డేట్(లు)',
    cloudUpToDate: 'అప్‌టుడేట్‌గా ఉంది',
    copies: 'కాపీలు',
    printOpts: 'ఎంపికలు',
    optRange: 'పేజీలు',
    optAllPages: 'అన్ని పేజీలు',
    optOneSide: '1-సైడ్',
    optDuplex: '2-సైడ్',
    optPerSheetSuffix: '/షీట్',
    optA4Fit: 'A4 ఫిట్',
    optNoFit: 'అసలు సైజు',
    pageRangeLabel: 'పేజీ రేంజ్ (ఖాళీ = అన్నీ)',
    pageRangePh: 'ఉదా. 1-5, 8',
    sidesLabel: 'సైడ్లు',
    sidesSingle: '1-సైడ్ (సింప్లెక్స్)',
    sidesDuplex: '2-సైడ్ (డ్యూప్లెక్స్)',
    ppsLabel: 'షీట్‌కు పేజీలు',
    ppsOption1: 'షీట్‌కు 1',
    ppsOption2: 'షీట్‌కు 2',
    ppsOption4: 'షీట్‌కు 4',
    fitA4Label: 'A4 ఆటో-ఫిట్',
    billableLabel: 'బిల్లబుల్',
    ownerPhoneLabel: 'ఓనర్ WhatsApp / ఫోన్ (ఐచ్ఛికం)',
    planStudioTitle: 'ప్లాన్ & యాక్టివేషన్ స్టూడియో',
    planStatusLabel: 'లైసెన్స్ స్థితి',
    planDaysLabel: 'మిగిలిన రోజులు',
    planDaysUnit: 'రోజులు మిగిలాయి',
    planCurrentLabel: 'ప్రస్తుత ప్లాన్',
    planMachineLabel: 'మెషిన్ కోడ్',
    planMachineHint: 'యాక్టివేషన్ కీ పొందడానికి ఈ మెషిన్ కోడ్‌ను WhatsApp (+91 7842076378) లో పంపండి.',
    planMachineCopied: 'మెషిన్ కోడ్ కాపీ అయింది',
    planRefreshBtn: 'ఆన్‌లైన్ స్థితి రిఫ్రెష్',
    planRefreshing: 'లైసెన్స్ తనిఖీ అవుతోంది…',
    planRefreshed: 'లైసెన్స్ స్థితి అప్‌డేట్ అయింది',
    planExportCsvBtn: 'హిస్టరీ CSV ఎగుమతి',
    planChooseHeading: 'PrintSmart Arena ప్లాన్ ఎంచుకోండి',
    plan1mTitle: '1 నెల',
    plan3mTitle: '3 నెలలు',
    plan6mTitle: '6 నెలలు',
    plan1yTitle: '1 సంవత్సరం',
    planLifetimeTitle: 'లైఫ్‌టైమ్ ఆఫ్‌లైన్ / కస్టమ్',
    planLifetimePrice: 'WhatsApp లో అడగండి',
    planLifetimeNote: 'లైఫ్‌టైమ్‌లో ఆఫ్‌లైన్ యాప్, ఖాతా & LAN ప్రింటింగ్ కవర్ అవుతాయి; Cloud QR /s/ వార్షిక యాడ్-ఆన్.',
    planSave48: '₹48 ఆదా',
    planSave195: '₹195 ఆదా · పాపులర్',
    planSave589: '₹589 ఆదా · బెస్ట్ వాల్యూ',
    planPayLabel: 'చెల్లించండి',
    planFeatureFull: 'అన్ని డెస్క్‌టాప్ ఫీచర్లు + Cloud QR /s/',
    planWhatsappPay: 'WhatsApp లో పే & యాక్టివేట్',
    planKeyTitle: 'ఆఫ్‌లైన్ యాక్టివేషన్ కీ',
    planKeyHint: 'WhatsApp (+91 7842076378) లో వచ్చిన PSA1.* కీని ఇక్కడ పేస్ట్ చేసి యాక్టివేట్ చేయండి.',
    planKeyPlaceholder: 'PSA1.xxxx.yyyy కీని ఇక్కడ పేస్ట్ చేయండి',
    planActivateKey: 'కీ యాక్టివేట్ చేయి',
    planKeyEmpty: 'ముందు PSA1.* యాక్టివేషన్ కీ పేస్ట్ చేయండి.',
    planKeyOk: 'లైసెన్స్ యాక్టివేట్ అయింది!',
    planCloudActive: 'Cloud QR /s/ యాక్టివ్',
    planCloudOfflineOnly: 'ఆఫ్‌లైన్ మాత్రమే · Cloud QR /s/ వార్షిక యాడ్-ఆన్',
    planLifetimeBadge: 'లైఫ్‌టైమ్',
    planTrialLabel: '30-రోజుల ఉచిత ట్రయల్',
    planExplainStarter: 'ఆఫ్‌లైన్ స్టార్టర్ గ్రేస్ (48గం) యాక్టివ్. 30-రోజుల ట్రయల్ కోసం ఒకసారి ఇంటర్నెట్ కనెక్ట్ చేయండి.',
    planExplainTrial: 'మీ 30-రోజుల ఉచిత ట్రయల్ యాక్టివ్‌లో ఉంది. ఎప్పుడైనా WhatsApp లో ప్లాన్ తీసుకోండి.',
    planExplainLicensed: 'మీ PrintSmart Arena లైసెన్స్ యాక్టివ్‌లో ఉంది. అన్ని ఫీచర్లు సజావుగా పనిచేస్తాయి.',
    planExplainExpired: 'ట్రయల్ ముగిసింది — WhatsApp (+91 7842076378) లో ప్లాన్ ఎంచుకుని కీ పేస్ట్ చేయండి.',
    planExplainSubExpired: 'సబ్‌స్క్రిప్షన్ ముగిసింది — కొనసాగించడానికి WhatsApp (+91 7842076378) లో రిన్యూ చేయండి.',
    planExplainNeedsOnline: 'ట్రయల్ ధృవీకరించడానికి ఒకసారి ఇంటర్నెట్ కనెక్ట్ చేసి Refresh Online Status నొక్కండి (లేదా కీ పేస్ట్ చేయండి).',
    planExplainClock: 'PC తేదీ మరియు సమయాన్ని సరిచేసి, Refresh Online Status నొక్కండి.',
    planExplainRevoked: 'లైసెన్స్ రద్దు చేయబడింది — WhatsApp (+91 7842076378) లో సపోర్ట్‌ను సంప్రదించండి.',
    planExplainDeviceLimit: 'డివైస్ పరిమితి ముగిసింది — మీ షాప్ డివైస్ రీసెట్ కోసం WhatsApp (+91 7842076378) లో సంప్రదించండి.',
    updatePillLabel: 'అప్‌డేట్',
    updateRecommended: 'కొత్త అప్‌డేట్ సిద్ధంగా ఉంది',
    updateDownloading: 'డౌన్‌లోడ్ అవుతోంది',
    updateChecking: 'తనిఖీ చేస్తోంది…',
    updateUpToDate: 'అప్‌టుడేట్‌గా ఉంది',
    updateReadyShort: 'సిద్ధం',
    updateRestartNow: 'రీస్టార్ట్ & ఇప్పుడే అప్‌డేట్ చేయి',
    updateLater: 'తర్వాత',
    updateAvailableSub: 'బ్యాక్‌గ్రౌండ్‌లో డౌన్‌లోడ్ అవుతోంది — మీ ప్రింటింగ్ ఆగదు.',
    updateReadySub: 'ఇన్‌స్టాల్ చేయడానికి సిద్ధం. ఆర్డర్ల మధ్య ఎప్పుడైనా రీస్టార్ట్ చేయండి.',
    updateFailed: 'అప్‌డేట్ తనిఖీ విఫలమైంది',
    helpArenaTitle: 'Arena — ఆన్‌లైన్ ఎగ్జిక్యూషన్ స్టూడియో',
    helpArenaDesc: 'Arena (arenaai.in) రూపొందించినది. క్లౌడ్ ఎగ్జిక్యూషన్ టూల్స్, షాప్ ఆటోమేషన్ మరియు print.arenaai.in వద్ద సపోర్ట్.',
    receiptBtn: 'రసీదు',
    receiptTitle: 'రసీదు / పర్చీ',
    receiptPrintBtn: 'పర్చీ ప్రింట్',
    receiptCloseBtn: 'మూసివేయి',
    receiptPullHint: 'కిందకు లాగి చీల్చండి',
    receiptFooter: 'ప్రింట్ తర్వాత ఫైల్స్ ఆటో-డిలీట్ · PrintSmart Arena',
    helpArenaBtn: 'arenaai.in తెరవండి ↗',
    planLimitsHeading: 'ప్లాన్ పరిమితులు & పోలిక',
    planColFeature: 'సౌకర్యం',
    planColTrial: '30-రోజుల ట్రయల్',
    planColPaid: 'పెయిడ్ (1m–1y)',
    planColLifetime: 'లైఫ్‌టైమ్ ఆఫ్‌లైన్',
    planRowOrders: 'ఆర్డర్లు & క్యూ',
    planRowOrdersVal: 'అన్‌లిమిటెడ్',
    planRowPrinters: 'ప్రింటర్లు & కౌంటర్లు',
    planRowPrintersVal: 'B/W + కలర్ + ఫాల్‌బ్యాక్',
    planRowFiles: 'గరిష్ట ఫైల్ సైజ్',
    planRowFilesVal: '1 GB Wi-Fi · 100 MB Cloud',
    planRowUsers: 'యూజర్లు & లాక్',
    planRowUsersVal: 'ఓనర్ + స్టాఫ్ PIN',
    planRowAnalytics: 'రిపోర్ట్స్ & టూల్స్',
    planRowAnalyticsVal: 'ఖాతా · ట్యాలీ · పీక్ అవర్స్ · స్టూడియో',
    planRowCloud: '4G Cloud QR & ఓనర్ PWA',
    planValFull: 'చేర్చబడింది ✓',
    planValAddon: 'వార్షిక యాడ్-ఆన్',
    counterNameLabel: 'ఈ కౌంటర్ పేరు',
    bwPrinterLabelField: 'B/W ప్రింటర్ పేరు',
    colourPrinterLabelField: 'కలర్ ప్రింటర్ పేరు',
    assignedCounterLabel: 'కౌంటర్',
    reassignCounterOpt: 'కౌంటర్ రూట్',
    countersOnlineFmt: '{count} కౌంటర్ ఆన్‌లైన్',
    counterReassigned: 'ఆర్డర్ {counter} కు పంపబడింది',
    primaryOfflineTakeover: 'ప్రైమరీ ఆఫ్‌లైన్: టేక్ ఓవర్',
    primaryOfflineWarn: 'ప్రైమరీ కౌంటర్ PC ఆఫ్‌లైన్‌లో ఉంది. ప్రింట్ చేసే ముందు టేక్ ఓవర్ నిర్ధారించండి.',
    takeoverConfirmOk: 'టేక్ ఓవర్ యాక్టివ్ అయింది — ఇప్పుడు ఈ కౌంటర్‌లో ప్రింట్ చేయవచ్చు.',
    pairTitle: 'మల్టీ-కౌంటర్ పెయిరింగ్',
    pairGenerateCode: '6-అంకెల పెయిరింగ్ కోడ్ తయారుచేయండి',
    pairCodeHint: 'ప్రైమరీ PC లో కోడ్ రూపొందించి, 10 నిమిషాల్లో కౌంటర్ #2 లో నమోదు చేయండి.',
    pairJoinTitle: 'ప్రైమరీ కౌంటర్ PC తో జత చేయండి',
    pairPrimaryUrlPh: 'http://192.168.1.10:4180',
    pairCodePh: '6-అంకెల కోడ్',
    pairJoinBtn: 'ప్రైమరీతో జత చేయండి',
    pairUnpairBtn: 'ప్రైమరీ నుండి విడదీయండి',
    pairRevokeBtn: 'రద్దు చేయి',
    pairRevokedMsg: 'ప్రైమరీ PC ఈ కౌంటర్ యాక్సెస్‌ను రద్దు చేసింది.',
    pairConnectedMsg: 'ప్రైమరీ కౌంటర్‌తో జత అయింది',
    pairNoDevices: 'ఇంకా ఏ సెకండరీ కౌంటర్ జత కాలేదు.',
    statusNeedsReview: 'సమీక్ష అవసరం',
    needsReviewBanner: 'ముందుగా ప్రింట్ ప్రారంభమై మధ్యలో ఆగింది. మళ్లీ ప్రింట్ చేసే ముందు ప్రింటర్ ట్రే చెక్ చేయండి.',
    needsReviewMarkDone: 'పూర్తయిందిగా గుర్తించు',
    needsReviewPrintNow: 'ఇప్పుడే ప్రింట్ చేయి',
    claimConflictMsg: 'ఈ ఆర్డర్‌ను మరో కౌంటర్ ఇప్పటికే తీసుకుంది.',
    rolePrimaryLabel: 'ప్రైమరీ',
    roleSecondaryLabel: 'సెకండరీ',
  },
};
const t = (key) => (T[S.language] || T.en)[key] || T.en[key] || key;

const STATUS_KEYS = { Pending: 'statusPending', Approved: 'statusApproved', PrintFailed: 'statusFailed', needs_review: 'statusNeedsReview', Printed: 'statusPrinted', Done: 'statusDone', Rejected: 'statusRejected' };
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
    const onKey = (e) => {
      if (e.key === 'Escape') close(false);
    };
    const close = (val) => {
      document.removeEventListener('keydown', onKey);
      $('modal').classList.add('hidden');
      $('modalOk').onclick = null;
      $('modalCancel').onclick = null;
      resolve(val);
    };
    document.addEventListener('keydown', onKey);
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

function speakNewOrders(fresh) {
  if (!S.voiceAlert || !fresh || !fresh.length) return;
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return;
  try {
    const lang = S.language === 'te' ? 'te-IN' : S.language === 'hi' ? 'hi-IN' : 'en-IN';
    const first = fresh[0];
    const pages = orderTotalSheets(first);
    let msg = '';
    if (fresh.length === 1) {
      if (S.language === 'te') msg = `కొత్త ఆర్డర్ టోకెన్ ${first.tokenNo}, ${pages} పేజీలు`;
      else if (S.language === 'hi') msg = `Naya order token ${first.tokenNo}, ${pages} page`;
      else msg = `New order token ${first.tokenNo}, ${pages} pages`;
    } else {
      if (S.language === 'te') msg = `${fresh.length} కొత్త ఆర్డర్లు వచ్చాయి`;
      else if (S.language === 'hi') msg = `${fresh.length} naye order aaye hain`;
      else msg = `${fresh.length} new orders received`;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(msg);
    u.lang = lang;
    u.rate = 1.0;
    window.speechSynthesis.speak(u);
  } catch {}
}

function applyTheme() {
  const theme = THEME_META[S.theme] ? S.theme : 'violet';
  document.body.className = `${S.darkMode ? 'dark' : 'light'} theme-${theme}`;
}

function applyLang() {
  document.documentElement.lang = S.language === 'te' ? 'te' : S.language === 'hi' ? 'hi' : 'en';
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key && t(key)) el.textContent = t(key);
  });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.dataset.i18nTitle;
    if (!key || !t(key)) return;
    el.title = t(key);
    el.setAttribute('aria-label', t(key));
  });
  $('langBtn').textContent = S.language === 'en' ? 'हिंदी' : S.language === 'hi' ? 'తెలుగు' : 'English';
  $('soundBtn').textContent = soundOn ? t('soundOn') : t('soundOff');
  updateVoiceBtn();
  updateRushUi();
  $('wNext').textContent = wStep === 3 ? t('finish') : t('next');
  updateCloudPill();
  applyCrashBanner();
  updatePosterQrModeUi();
  updatePrinterChip();
  if ($('planKeyInput')) $('planKeyInput').placeholder = t('planKeyPlaceholder');
  if ($('pairPrimaryUrl')) $('pairPrimaryUrl').placeholder = t('pairPrimaryUrlPh');
  if ($('pairCodeInput')) $('pairCodeInput').placeholder = t('pairCodePh');
  if (currentView === 'settings') renderCloudTab();
  if (currentView === 'plan') renderPlanView();
  renderCounterHealth();
  renderUpdateUi();
}

function updateVoiceBtn() {
  const btn = $('voiceBtn');
  if (!btn) return;
  const on = !!S.voiceAlert;
  btn.classList.toggle('on', on);
  const speaker = on ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="pill-ic"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="pill-ic"><path d="M11 5 6 9H2v6h4l5 4V5z"/><line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/></svg>';
  btn.innerHTML = `${speaker} <span>${esc(on ? t('voiceOn') : t('voiceOff'))}</span>`;
  if ($('wVoiceAlert')) $('wVoiceAlert').checked = on;
}

function updateRushUi() {
  const on = !!S.rushMode;
  if ($('rushBtn')) $('rushBtn').classList.toggle('active', on);
  if ($('rushActivePill')) $('rushActivePill').classList.toggle('hidden', !on);
}

function isCloudSignedIn() {
  return !!(S.cloud && S.cloud.signedIn && S.cloud.branchId);
}

function activeQrMode() {
  if (!isCloudSignedIn()) return 'lan';
  const mode = S.qrMode || S.cloud?.qrMode || 'lan';
  return mode === 'cloud' ? 'cloud' : mode === 'both' ? 'both' : 'lan';
}

function activeCustomerUrl() {
  return S.qrUrl || S.cloud?.qrUrl || S.baseUrl || '';
}

function updateCloudPill() {
  const pill = $('cloudPill');
  const txt = $('cloudPillText');
  if (!pill || !txt) return;
  pill.classList.remove('online', 'offline', 'local');
  if (isCloudSignedIn()) {
    const both = activeQrMode() === 'both';
    if (S.cloud.online) {
      pill.classList.add('online');
      txt.textContent = both ? t('cloudPillBoth') : t('cloudPillOnline');
    } else {
      pill.classList.add('offline');
      txt.textContent = both ? t('cloudPillBoth') : t('cloudPillOffline');
    }
  } else {
    pill.classList.add('local');
    txt.textContent = t('cloudPillLocal');
  }
}

function applyCrashBanner() {
  const el = $('crashBanner');
  if (!el) return;
  const count = Number(S.crashRecoveredCount || 0);
  if (count > 0 && !crashBannerDismissed) {
    el.innerHTML = `<span>${count} ${esc(t('crashRecoveredMsg'))}</span><button type="button" id="dismissCrashBanner" class="banner-close">${esc(t('dismiss'))}</button>`;
    el.classList.remove('hidden');
    const btn = $('dismissCrashBanner');
    if (btn) {
      btn.onclick = () => {
        crashBannerDismissed = true;
        el.classList.add('hidden');
        el.innerHTML = '';
      };
    }
  } else {
    el.classList.add('hidden');
    el.innerHTML = '';
  }
}

function updatePosterQrModeUi() {
  const badge = $('posterQrModeBadge');
  const toggle = $('posterQrModeToggle');
  const mode = activeQrMode();
  const signedIn = isCloudSignedIn();
  if (badge) {
    badge.classList.toggle('cloud', mode === 'cloud');
    badge.classList.toggle('both', mode === 'both');
    badge.classList.toggle('lan', mode === 'lan');
    badge.textContent = mode === 'cloud' ? t('qrModeBadgeCloud') : mode === 'both' ? t('qrModeBadgeBoth') : t('qrModeBadgeLan');
  }
  if (toggle) {
    toggle.classList.remove('hidden');
    toggle.textContent = !signedIn
      ? t('switchToCloudQr')
      : mode === 'lan'
        ? t('switchToCloudQr')
        : t('switchQrMode');
  }
  const zHint = $('zQrModeHint');
  const zCloudBtn = $('zEnableCloudBtn');
  if (zHint) {
    zHint.textContent = mode === 'cloud' ? t('qrModeCloudTitle') : mode === 'both' ? `${t('qrModeBothTitle')} - ${t('qrModeBothSub')}` : `${t('qrModeLanTitle')} - ${t('qrModeCloudSub')}`;
  }
  if (zCloudBtn) {
    zCloudBtn.classList.toggle('hidden', mode !== 'lan');
    if ($('posterDualBtn')) $('posterDualBtn').classList.toggle('hidden', !(S.cloud && S.cloud.cloudUrl));
  }
}

function syncUiFromSettings() {
  soundOn = S.sound !== false;
  applyTheme();
  applyLang();
  $('shopLabel').textContent = S.shopName;
  $('railShop').textContent = S.shopName;
  $('railVersion').textContent = 'v' + (S.version || '1.0.0');
  updatePrinterChip();
  updateLinkChip();
  updateStatusbar();
  updateCloudPill();
  applyCrashBanner();
  applyTrialBanner();
  updatePosterQrModeUi();
  if (currentView === 'settings') renderCloudTab();
}

function isLicenseAllowed() {
  return !!(licenseState && licenseState.allowed);
}

function normalizeLicenseStatus(raw) {
  const src = raw && raw.license && typeof raw.license === 'object' ? raw.license : raw;
  const trialFallback = (src && src.trial) || S.trial || { active: true, daysLeft: 30 };
  if (!src || typeof src !== 'object' || (!src.state && typeof src.allowed !== 'boolean')) {
    const allowed = trialFallback.active !== false;
    return {
      state: allowed ? 'TRIAL_ACTIVE' : 'TRIAL_EXPIRED',
      allowed,
      cloudAllowed: allowed,
      daysLeft: Number(trialFallback.daysLeft ?? (allowed ? 30 : 0)),
      plan: 'trial',
      machineCode: '',
      machineHash: '',
      reason: '',
      paidUntil: null,
      trialEnds: null,
      cloudUntil: null,
    };
  }
  const state = String(src.state || (src.allowed ? 'TRIAL_ACTIVE' : 'TRIAL_EXPIRED'));
  const allowed = typeof src.allowed === 'boolean'
    ? src.allowed
    : ['TRIAL_STARTER', 'TRIAL_ACTIVE', 'LICENSED'].includes(state);
  const plan = String(src.plan || (state === 'LICENSED' ? '1y' : 'trial'));
  const cloudAllowed = typeof src.cloudAllowed === 'boolean'
    ? src.cloudAllowed
    : allowed && plan !== 'lifetime_offline';
  const machineHash = String(src.machineHash || '');
  const machineCode = String(src.machineCode || (machineHash ? machineHash.slice(0, 12).toUpperCase() : ''));
  return {
    state,
    allowed,
    cloudAllowed,
    daysLeft: Math.max(0, Number(src.daysLeft ?? trialFallback.daysLeft ?? 0) || 0),
    plan,
    machineCode,
    machineHash,
    reason: String(src.reason || ''),
    paidUntil: src.paidUntil || null,
    trialEnds: src.trialEnds || null,
    cloudUntil: src.cloudUntil || null,
  };
}

function licenseExplainText(lic = licenseState) {
  switch (lic.state) {
    case 'TRIAL_STARTER':
      return t('planExplainStarter');
    case 'TRIAL_ACTIVE':
      return t('planExplainTrial');
    case 'LICENSED':
      return t('planExplainLicensed');
    case 'SUBSCRIPTION_EXPIRED':
      return t('planExplainSubExpired');
    case 'NEEDS_ONLINE':
      return t('planExplainNeedsOnline');
    case 'CLOCK_ROLLBACK':
    case 'CLOCK_WRONG':
      return t('planExplainClock');
    case 'REVOKED':
      return t('planExplainRevoked');
    case 'DEVICE_LIMIT':
      return t('planExplainDeviceLimit');
    case 'TRIAL_EXPIRED':
    default:
      return lic.allowed ? t('planExplainTrial') : t('planExplainExpired');
  }
}

function planDisplayName(planId) {
  const id = String(planId || '').toLowerCase();
  if (id === '1m') return t('plan1mTitle');
  if (id === '3m') return t('plan3mTitle');
  if (id === '6m') return t('plan6mTitle');
  if (id === '1y') return t('plan1yTitle');
  if (id === 'lifetime_offline') return t('planLifetimeTitle');
  if (id === 'custom') return 'Custom Plan';
  return t('planTrialLabel');
}

function renderPlanView() {
  const lic = licenseState;
  const state = lic.state || (lic.allowed ? 'TRIAL_ACTIVE' : 'TRIAL_EXPIRED');
  const tone = !lic.allowed
    ? (state === 'NEEDS_ONLINE' ? 'warn' : 'bad')
    : (state === 'TRIAL_STARTER' || lic.daysLeft <= 7 ? 'warn' : 'ok');

  if ($('planHeadline')) {
    $('planHeadline').textContent = lic.allowed ? t('planStudioTitle') : t('planTitle');
  }
  if ($('planStateBadge')) {
    $('planStateBadge').textContent = state;
    $('planStateBadge').className = `plan-state-badge ${tone}`;
  }
  if ($('planCloudBadge')) {
    const cloudOk = !!lic.cloudAllowed;
    $('planCloudBadge').textContent = cloudOk ? t('planCloudActive') : t('planCloudOfflineOnly');
    $('planCloudBadge').className = `plan-cloud-pill ${cloudOk ? 'ok' : 'warn'}`;
  }
  if ($('planCurrentPlan')) {
    $('planCurrentPlan').textContent = planDisplayName(lic.plan);
  }
  if ($('planDaysLeft')) {
    $('planDaysLeft').textContent = lic.plan === 'lifetime_offline' && lic.allowed
      ? t('planLifetimeBadge')
      : `${lic.daysLeft} ${t('planDaysUnit')}`;
  }
  if ($('planMachineCode')) {
    $('planMachineCode').textContent = lic.machineCode || '—';
  }
  if ($('planCopyMachineBtn')) {
    $('planCopyMachineBtn').disabled = !lic.machineCode;
  }
  if ($('planStateExplain')) {
    const explain = licenseExplainText(lic);
    const detail = !lic.allowed && lic.reason && !explain.toLowerCase().includes(lic.reason.toLowerCase())
      ? ` (${lic.reason})`
      : '';
    $('planStateExplain').textContent = explain + detail;
    $('planStateExplain').className = `plan-explain ${tone}`;
  }
  if ($('openCounter')) {
    $('openCounter').disabled = !lic.allowed;
    $('openCounter').classList.toggle('hidden', !lic.allowed);
  }
  document.querySelectorAll('[data-plan-card]').forEach((card) => {
    const isCurrent = lic.state === 'LICENSED' && card.dataset.planCard === lic.plan;
    card.classList.toggle('active-plan', isCurrent);
  });
}

function setPlanKeyMsg(text, kind = 'info') {
  const el = $('planKeyMsg');
  if (!el) return;
  if (!text) {
    el.className = 'cloud-msg hidden';
    el.textContent = '';
    return;
  }
  el.className = `cloud-msg ${kind}`;
  el.textContent = text;
}

async function openPlanWhatsapp(planId = '1y') {
  const tier = PLAN_CATALOG_UI[planId] || PLAN_CATALOG_UI['1y'];
  const planTitle = t(tier.titleKey);
  const priceText = tier.price;
  const email = (S.cloud && S.cloud.email) || '-';
  const phone = S.phone || S.ownerWhatsapp || '-';
  const machineCode = licenseState.machineCode || '-';
  const lines = [
    'Hi PrintSmart Arena Team, I want to pay & activate my shop plan:',
    `Shop Name: ${S.shopName || 'My Print Shop'}`,
    `Plan: ${planTitle} (${tier.id})`,
    `Price: ${priceText}`,
    `Email: ${email}`,
    `Phone: ${phone}`,
    `Machine Code: ${machineCode}`,
  ];
  const text = lines.join('\n');
  if (api && typeof api.openWhatsapp === 'function') {
    const r = await api.openWhatsapp(OWNER_WHATSAPP, text);
    if (r && r.ok === false) toast(r.reason || 'WhatsApp error', 'bad');
    return;
  }
  const url = `https://wa.me/917842076378?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener');
}

function applyLicenseState(raw, { autoRedirect = true } = {}) {
  licenseState = normalizeLicenseStatus(raw);
  S.trial = {
    ...(S.trial || {}),
    active: licenseState.allowed,
    daysLeft: licenseState.daysLeft,
    expired: !licenseState.allowed,
  };
  applyTrialBanner();
  renderPlanView();
  if (autoRedirect && !licenseState.allowed && S.setupDone && $('wizard')?.classList.contains('hidden')) {
    if (currentView !== 'plan') {
      setView('plan', true);
    }
  }
}

async function refreshLicenseStatus({ autoRedirect = false } = {}) {
  if (!api || !api.license || typeof api.license.status !== 'function') {
    applyLicenseState(S.license || { trial: S.trial }, { autoRedirect });
    return licenseState;
  }
  try {
    const raw = await api.license.status();
    applyLicenseState(raw, { autoRedirect });
  } catch {}
  return licenseState;
}

async function refreshSettingsState() {
  if (!api) return;
  Object.assign(S, await api.getSettings());
  lastKnownQrUrl = activeCustomerUrl();
  if (S.license) licenseState = normalizeLicenseStatus(S.license);
  syncUiFromSettings();
  await refreshLicenseStatus({ autoRedirect: false });
}

async function loadSettings() {
  if (api) Object.assign(S, await api.getSettings());
  else banner('Open this inside the desktop app.', 'info');
  lastKnownQrUrl = activeCustomerUrl();
  if (S.license) licenseState = normalizeLicenseStatus(S.license);
  else licenseState = normalizeLicenseStatus({ trial: S.trial });
  await refreshLicenseStatus({ autoRedirect: false });
  await refreshCounterHealth();
  syncUiFromSettings();
  if (!S.setupDone) setView('welcome');
  else if (!isLicenseAllowed()) setView('plan', true);
  else setView('counter');
}

function applyTrialBanner() {
  const lic = licenseState || normalizeLicenseStatus({ trial: S.trial });
  const navPlan = $('navPlan');
  const navPlanBadge = $('navPlanBadge');
  if (navPlan) {
    navPlan.classList.remove('hidden');
  }
  if (navPlanBadge) {
    navPlanBadge.classList.remove('warn', 'bad', 'ok', 'hidden');
    if (!lic.allowed) {
      navPlanBadge.textContent = '!';
      navPlanBadge.classList.add('bad');
    } else if (lic.state === 'LICENSED') {
      navPlanBadge.textContent = lic.plan === 'lifetime_offline' ? '∞' : 'PRO';
      navPlanBadge.classList.add('ok');
    } else if (lic.daysLeft <= 10 || lic.state === 'TRIAL_STARTER') {
      navPlanBadge.textContent = `${lic.daysLeft}d`;
      navPlanBadge.classList.add('warn');
    } else {
      navPlanBadge.classList.add('hidden');
    }
  }
  if ($('openCounter')) {
    $('openCounter').disabled = !lic.allowed;
    $('openCounter').classList.toggle('hidden', !lic.allowed);
  }
  if (offlineBanner) return;
  if (!lic.allowed) {
    banner(`${esc(licenseExplainText(lic))} <button id="goPlan" class="pill">${esc(t('navPlan'))}</button>`, 'warn');
    const b = $('goPlan');
    if (b) b.onclick = () => setView('plan', true);
  } else if (lic.state !== 'LICENSED' && lic.daysLeft <= 7) {
    banner(`${esc(t('trialLeft'))}: ${lic.daysLeft} <button id="goPlan" class="pill">${esc(t('navPlan'))}</button>`, 'info');
    const b = $('goPlan');
    if (b) b.onclick = () => setView('plan', true);
  } else {
    hideBanner();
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

function getPrinterStatusInfo(printerName) {
  const statuses = Array.isArray(S.printerStatuses) && S.printerStatuses.length ? S.printerStatuses : printersList;
  if (!statuses.length) {
    return { name: printerName || '', state: 'ready', tone: 'ok', label: t('printerReady') };
  }
  const match = printerName
    ? statuses.find((p) => p.name === printerName)
    : statuses.find((p) => p.isDefault) || statuses[0];
  if (!match) {
    return printerName
      ? { name: printerName, state: 'offline', tone: 'bad', label: t('printerOffline') }
      : { name: '', state: 'ready', tone: 'ok', label: t('printerReady') };
  }
  const tone = match.tone || (match.state === 'offline' || match.state === 'error' ? 'bad' : match.state === 'busy' || match.state === 'paper' ? 'warn' : 'ok');
  const label = match.label || (match.state === 'busy' ? t('printerBusy') : match.state === 'offline' ? t('printerOffline') : match.state === 'error' ? t('printerError') : match.state === 'paper' ? t('printerPaper') : t('printerReady'));
  return { ...match, tone, label };
}

function updatePrinterChip() {
  const chip = $('printerChip');
  const dot = $('printerDot');
  const nameEl = $('printerName');
  const stateEl = $('printerState');
  if (!nameEl) return;
  const info = getPrinterStatusInfo(S.printer);
  nameEl.textContent = S.printer ? S.printer.slice(0, 28) : t('defaultPrinter');
  if (dot) dot.className = `dot-printer ${info.tone || 'ok'}`;
  if (stateEl) stateEl.textContent = info.label ? `· ${info.label}` : '';
  if (chip) {
    chip.classList.toggle('warn', info.tone === 'warn');
    chip.classList.toggle('bad', info.tone === 'bad');
  }
}

function updateLinkChip() {
  const url = activeCustomerUrl();
  $('linkText').textContent = url ? url.replace(/^https?:\/\//, '') : t('serverOffline');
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
function hideBanner() {
  const el = $('banner');
  el.classList.add('hidden');
  el.innerHTML = '';
}

// ---------------- views ----------------

function setSettingsTab(tab) {
  settingsTab = tab || 'shop';
  document.querySelectorAll('#settingsTabs .filter').forEach((b) => b.classList.toggle('active', b.dataset.stab === settingsTab));
  document.querySelectorAll('.stab-pane').forEach((p) => p.classList.toggle('hidden', p.dataset.stabPane !== settingsTab));
  if (settingsTab === 'poster') {
    requestAnimationFrame(() => applyPosterZoom());
  }
}

async function setView(view, force = false, subTab = null) {
  if (view === 'counter' && !isLicenseAllowed()) {
    toast(licenseExplainText(licenseState), 'bad');
    view = 'plan';
    force = true;
  }
  if (!force && (view === 'settings' || view === 'history' || view === 'khata') && S.pin && S.pin.enabled && !unlocked) {
    const ok = await askUnlock();
    if (!ok) return;
  }
  currentView = view;
  if (view === 'settings' && subTab) settingsTab = subTab;
  document.querySelectorAll('.view').forEach((el) => el.classList.toggle('hidden', el.id !== 'view-' + view));
  document.querySelectorAll('.nav-item').forEach((el) => el.classList.toggle('active', el.dataset.view === view));
  if (view === 'history') renderHistory();
  if (view === 'khata') loadKhata();
  if (view === 'idcard') renderIdStudio();
  if (view === 'settings') refreshSettingsPage();
  if (view === 'counter') renderCounter();
  if (view === 'plan') {
    renderPlanView();
    refreshLicenseStatus({ autoRedirect: false });
  }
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
    const onKey = (e) => {
      if (e.key === 'Escape') close(null);
    };
    const close = (val) => {
      document.removeEventListener('keydown', onKey);
      $('modal').classList.add('hidden');
      $('modalOk').onclick = null;
      $('modalCancel').onclick = null;
      resolve(val);
    };
    document.addEventListener('keydown', onKey);
    $('modalOk').onclick = () => close($('askSecretInput').value);
    $('modalCancel').onclick = () => close(null);
    $('askSecretInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') $('modalOk').click();
    });
  });
}

function refreshLockUi() {
  const on = !!(S.pin && S.pin.enabled);
  $('lockStatus').textContent = on ? `${t('lockStatusOn')} (${S.pin.type === 'password' ? 'Password' : 'PIN'})` : t('lockStatusOff');
  $('removePin').disabled = !on;
  $('lockNow').classList.toggle('hidden', !on);
  const staffEl = $('staffStatus');
  if (staffEl) staffEl.textContent = (S.pin && S.pin.staffEnabled) ? t('lockStatusOn') : t('lockStatusOff');
}

async function askUnlock() {
  let wrong = false;
  for (;;) {
    const secret = await askSecret(wrong ? t('wrongPin') : t('enterPin'));
    if (secret === null) return false;
    const okRes = await api.pin.unlock(secret);
    const ok = okRes === true || (okRes && okRes.ok === true);
    if (ok) {
      unlocked = true;
      currentRole = (okRes && okRes.role) || 'owner';
      const p = (okRes && okRes.permissions) || {};
      staffPermissions = { khata: !!p.khata, reports: !!p.reports, settings: !!p.settings, refunds: !!p.refunds };
      applyRoleGating();
      return true;
    }
    wrong = true;
  }
}

function syncVibeChipsActive() {
  const titleVal = ($('posterTitle')?.value || '').trim().toLowerCase();
  document.querySelectorAll('#vibeChips .vibe-chip').forEach((chip) => {
    chip.classList.toggle('active', !!titleVal && chip.dataset.vibe.toLowerCase() === titleVal);
  });
}

async function refreshSettingsPage() {
  setSettingsTab(settingsTab);
  $('wShopName').value = S.shopName;
  $('wBw').value = S.bw;
  $('wColour').value = S.colour;
  if ($('wIdRate')) $('wIdRate').value = Number(S.idRate) || '';
  if ($('wPhotoRate')) $('wPhotoRate').value = Number(S.photoRate) || '';
  for (const [id, val] of [['wFinishBinding', S.finishBinding], ['wFinishLamination', S.finishLamination], ['wFinishStaple', S.finishStaple], ['wFinishPhotoPaper', S.finishPhotoPaper], ['wTierAfter', S.tierAfter], ['wTierBwRate', S.tierBwRate], ['wTierColourRate', S.tierColourRate]]) {
    if ($(id)) $(id).value = Number(val) || '';
  }
  $('wUpiId').value = S.upiId || '';
  $('posterUpiId').value = S.upiId || '';
  $('wDark').checked = !!S.darkMode;
  $('pinType').value = (S.pin && S.pin.type) || 'pin';
  $('posterLang').value = S.posterLang || 'hi';
  $('posterSize').value = S.posterSize || 'A4';
  $('posterTemplate').value = S.posterTemplate || 'standee';
  $('posterColor').value = S.posterColor || '#4F46E5';
  $('posterTitle').value = S.posterTitle || '';
  $('posterSubtitle').value = S.posterSubtitle || '';
  $('posterRates').checked = S.posterShowRates !== false;
  $('posterUpi').checked = S.posterShowUpi !== false;
  $('posterBrand').checked = S.posterShowBrand !== false;
  if ($('posterQrBadge')) $('posterQrBadge').value = S.qrBadge || '';
  document.querySelectorAll('#qrStyleGroup .seg-pill').forEach((b) => b.classList.toggle('active', b.dataset.qrstyle === (S.qrStyle || 'rounded')));
  document.querySelectorAll('#qrEyeGroup .seg-pill').forEach((b) => b.classList.toggle('active', b.dataset.qreye === (S.qrEye || 'rounded')));
  document.querySelectorAll('#tplGrid .tpl-btn').forEach((b) => b.classList.toggle('active', b.dataset.tpl === (S.posterTemplate || 'standee')));
  document.querySelectorAll('#posterColors .cdot').forEach((d) => d.classList.toggle('active', d.dataset.pcolor.toUpperCase() === (S.posterColor || '#4F46E5').toUpperCase()));
  syncVibeChipsActive();

  if ($('wOwnerWhatsapp')) $('wOwnerWhatsapp').value = S.ownerWhatsapp || '';
  if ($('wPhone')) $('wPhone').value = S.phone || S.ownerWhatsapp || '';
  if ($('wShopWhatsapp')) $('wShopWhatsapp').value = S.shopWhatsapp || '';
  if ($('wDisplayBanner')) $('wDisplayBanner').value = S.displayBanner || '';
  if ($('wDisplayChime')) $('wDisplayChime').checked = S.displayChime !== false;
  if ($('wDisplayFontScale')) $('wDisplayFontScale').value = S.displayFontScale === 'large' ? 'large' : 'normal';
  if ($('wDisplayShowUpi')) $('wDisplayShowUpi').checked = !!S.displayShowUpi;
  if ($('wDisplayCounterLabel')) $('wDisplayCounterLabel').value = S.displayCounterLabel || 'Main Counter';
  if ($('wCounterName')) $('wCounterName').value = S.counterName || 'Counter 1';
  if ($('wBwPrinterLabel')) $('wBwPrinterLabel').value = S.bwPrinterLabel || '';
  if ($('wColourPrinterLabel')) $('wColourPrinterLabel').value = S.colourPrinterLabel || '';
  {
    const sp = S.staffPermissions || {};
    if ($('permKhata')) $('permKhata').checked = !!sp.khata;
    if ($('permReports')) $('permReports').checked = !!sp.reports;
    if ($('permSettings')) $('permSettings').checked = !!sp.settings;
    if ($('permRefunds')) $('permRefunds').checked = !!sp.refunds;
  }
  if ($('wUpdateChannel')) $('wUpdateChannel').value = S.updateChannel === 'beta' ? 'beta' : 'latest';
  if ($('wAutoStart')) $('wAutoStart').checked = !!S.autoStart;
  if ($('wVoiceAlert')) $('wVoiceAlert').checked = !!S.voiceAlert;

  $('appInfoLine').textContent = `PrintSmart Arena v${S.version || '1.0.1'}`;
  refreshLockUi();
  renderSwatches();
  refreshUpiMiniQr(S.upiId || '');
  renderCloudTab();
  updatePosterQrModeUi();
  await loadPrinters();
  await loadCounters();
  await refreshCounterHealth();
  await loadQr();
}

// ---------------- orders ----------------

function orderTotalSheets(o) {
  if (!o) return 0;
  if (Array.isArray(o.items) && o.items.length) {
    return o.items.reduce((sum, it) => sum + Math.max(1, Number(it.copies || 1)) * Math.max(1, Number(it.billablePages || it.pages || 1)), 0);
  }
  return Math.max(1, Number(o.copies || 1)) * Math.max(1, Number(o.billablePages || o.pages || 1));
}

function isExpressJob(o) {
  if (!o) return false;
  return ['Pending', 'Approved', 'PrintFailed'].includes(o.status) && orderTotalSheets(o) <= 10;
}

function sortedQueueOrders() {
  if (!S.rushMode) return orders;
  const activeStatuses = new Set(['Pending', 'Approved', 'PrintFailed', 'needs_review']);
  return [...orders].sort((a, b) => {
    const aActive = activeStatuses.has(a.status) ? 0 : 1;
    const bActive = activeStatuses.has(b.status) ? 0 : 1;
    if (aActive !== bActive) return aActive - bActive;
    if (aActive === 0) {
      const diff = orderTotalSheets(a) - orderTotalSheets(b);
      if (diff !== 0) return diff;
    }
    return new Date(a.created) - new Date(b.created);
  });
}

function pendingOrders() {
  const list = orders.filter((o) => o.status === 'Pending');
  if (S.rushMode) {
    return list.sort((a, b) => orderTotalSheets(a) - orderTotalSheets(b) || new Date(a.created) - new Date(b.created));
  }
  return list.sort((a, b) => new Date(a.created) - new Date(b.created));
}
function waitingOrders() {
  const list = orders.filter((o) => o.status === 'Approved' || o.status === 'PrintFailed' || o.status === 'needs_review');
  if (S.rushMode) {
    return list.sort((a, b) => orderTotalSheets(a) - orderTotalSheets(b) || new Date(a.created) - new Date(b.created));
  }
  return list;
}
function activeOrder() {
  if (activeId) {
    const found = orders.find((o) => o.id === activeId);
    if (found) return found;
  }
  return pendingOrders()[0] || waitingOrders()[0] || sortedQueueOrders()[0] || null;
}

async function refreshOrders() {
  if (!api) return;
  try {
    const list = await api.orders.list();
    if (offlineBanner) {
      offlineBanner = false;
      applyTrialBanner();
    }
    const json = JSON.stringify(list);
    if (json === lastOrdersJson) return;
    lastOrdersJson = json;
    orders = list;
    const pending = pendingOrders();
    const fresh = pending.filter((o) => !seenPending.has(o.id));
    if (fresh.length && !firstLoad) {
      beep();
      speakNewOrders(fresh);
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
    offlineBanner = true;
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

function itemPrintOptionsList(target, includeDefaultFit = true) {
  if (!target) return [];
  const opts = [];
  if (target.pageRange) opts.push(`${t('optRange')} ${esc(target.pageRange)}`);
  if (target.duplex) opts.push(t('optDuplex'));
  const pps = Number(target.pagesPerSheet || 1);
  if (pps > 1) opts.push(`${pps}${t('optPerSheetSuffix')}`);
  if (target.fitA4 === false) opts.push(t('optNoFit'));
  else if (includeDefaultFit && (target.pageRange || target.duplex || pps > 1)) opts.push(t('optA4Fit'));
  return opts;
}

function hasCustomPrintOptions(target) {
  if (!target) return false;
  return !!(target.pageRange || target.duplex || Number(target.pagesPerSheet || 1) > 1 || target.fitA4 === false);
}

function queuePrintSummary(o) {
  const items = Array.isArray(o.items) && o.items.length ? o.items : [o];
  const anyDuplex = items.some((it) => !!it.duplex);
  const maxPps = items.reduce((m, it) => Math.max(m, Number(it.pagesPerSheet || 1)), 1);
  const anyRange = items.length === 1 && items[0].pageRange ? items[0].pageRange : items.some((it) => !!it.pageRange) ? 'custom' : '';
  const parts = [];
  if (anyRange && anyRange !== 'custom') parts.push(`${t('optRange')} ${esc(anyRange)}`);
  if (anyDuplex) parts.push(t('optDuplex'));
  if (maxPps > 1) parts.push(`${maxPps}${t('optPerSheetSuffix')}`);
  return parts.length ? ` · ${parts.join(' · ')}` : '';
}

function renderQueue() {
  $('empty').classList.toggle('hidden', orders.length > 0);
  const active = activeOrder();
  const displayOrders = sortedQueueOrders();
  $('orders').innerHTML = displayOrders
    .slice(0, 200)
    .map(
      (o) => `<div class="qrow ${o.status} ${active && o.id === active.id ? 'active' : ''}" data-open="${o.id}">
        ${batchMode && o.status === 'Pending' ? `<input type="checkbox" class="check" data-check="${o.id}" ${selected.has(o.id) ? 'checked' : ''} ${batchRunning ? 'disabled' : ''}>` : ''}
        <span class="qtoken">${tokenNo(o.tokenNo)}</span>
        <span class="qmain"><b>${esc(o.customer)}${S.rushMode && isExpressJob(o) ? `<span class="express-tag"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg> ${esc(t('expressTag'))}</span>` : ''}${o.source === 'cloud' ? `<span class="express-tag online-tag"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" x2="12.01" y1="20" y2="20"/></svg> ${esc(t('preUploadTag'))}</span>` : ''}</b><small>${esc(o.file)} · ${Array.isArray(o.items) && o.items.length > 1 ? `${o.items.length} files` : `${o.copies}×${o.pages}`} · ${esc(o.colour)}${o.assignedCounterName ? ` · ${esc(o.assignedCounterName)}` : ''}${queuePrintSummary(o)}</small></span>
        <span class="qprice">₹${esc(o.price)}</span>
        <span class="status ${o.status}"><i></i>${statusLabel(o.status)}</span>
      </div>`
    )
    .join('');
}

function orderUsesColour(o) {
  if (!o) return false;
  if (Array.isArray(o.items) && o.items.length) {
    return o.items.some((it) => String(it.colour || '').toLowerCase() === 'colour');
  }
  return String(o.colour || '').toLowerCase() === 'colour';
}

function autoRoutePrinterForOrder(o) {
  const isCol = orderUsesColour(o);
  const chosen = isCol ? (S.printerColour || S.printer || '') : (S.printerBw || S.printer || '');
  return {
    type: isCol ? 'Colour' : 'B/W',
    printerName: chosen,
    label: chosen ? chosen.slice(0, 24) : t('defaultPrinter'),
  };
}

function activePaymentModeForOrder(o) {
  return jobPaymentOverrides[o.id]?.paymentMethod || o.paymentMethod || 'counter';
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
  if (o.status === 'needs_review') {
    return `<p class="needs-review-banner">${esc(t('needsReviewBanner'))}</p>
            <button class="btn-approve" data-action="print-review" data-id="${o.id}">${esc(t('needsReviewPrintNow'))}</button>
            <button class="btn-quiet safe" data-action="done" data-id="${o.id}">${esc(t('needsReviewMarkDone'))}</button>
            <button class="btn-quiet" data-action="reject" data-id="${o.id}">${esc(t('reject'))}</button>`;
  }
  if (o.status === 'Printed') {
    return `<button class="btn-quiet safe" data-action="done" data-id="${o.id}">${t('done')}</button>${
      !o.fileDeleted ? `<button class="btn-quiet safe" data-action="reprint" data-id="${o.id}">${t('reprint')}</button>` : ''
    }`;
  }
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
  const multi = Array.isArray(o.items) && o.items.length > 1;
  const singleTarget = Array.isArray(o.items) && o.items.length === 1 ? o.items[0] : o;
  const rawPages = Number(singleTarget.pages || o.pages || 1);
  const billPages = Number(singleTarget.billablePages || o.billablePages || rawPages);
  const totalPages = multi ? o.pages : (o.copies || 1) * billPages;
  const canOpenFile = ['Pending', 'Approved', 'PrintFailed', 'Printed', 'needs_review'].includes(o.status) && !o.fileDeleted;
  const canEditBill = ['Pending', 'Approved', 'PrintFailed'].includes(o.status) && !o.fileDeleted;
  const singlePageDetail = !multi && billPages !== rawPages
    ? `${o.copies} × ${billPages} ${t('billableLabel')} (${singleTarget.selectedPages || rawPages}/${rawPages}p)`
    : `${o.copies} × ${rawPages} = ${totalPages} pages`;
  const billLine = multi
    ? `${o.items.length} files · ${totalPages} pages · ${esc(o.colour)}`
    : `${singlePageDetail} · ${esc(o.colour)} · ₹${esc(o.rate)}/page`;
  const singleOpts = !multi ? itemPrintOptionsList(singleTarget, true) : [];
  const singleOptsHtml = !multi && hasCustomPrintOptions(singleTarget)
    ? `<div><dt>${t('printOpts')}</dt><dd class="detail-opts-row">${singleOpts.map((lbl) => `<span class="opt-pill accent">${lbl}</span>`).join('')}</dd></div>`
    : '';
  const itemsHtml = multi
    ? `<div class="detail-items">${o.items
        .map(
          (it, idx) => {
            const itOpts = itemPrintOptionsList(it, true);
            const itBill = Number(it.billablePages || it.pages || 1);
            const itPageTxt = itBill !== Number(it.pages || 1) ? `${it.copies}×${itBill} (${it.selectedPages || it.pages}p)` : `${it.copies}×${it.pages}`;
            return `<div class="detail-item">
            <div class="detail-item-info">
              <b>${idx + 1}. ${esc(it.file)}</b>
              <small>${itPageTxt} · ${esc(it.colour)} · ₹${esc(it.price)}${itOpts.length ? ` · ${itOpts.join(' · ')}` : ''}${it.printed ? ' · Printed' : ''}</small>
            </div>
            ${orderImagePreviewHtml(o, idx)}
            ${
              canOpenFile
                ? `<div class="detail-item-btns">
              <button type="button" class="btn-md ghost" data-action="open-file" data-id="${o.id}" data-item="${idx}">${t('openFile')}</button>
              ${canEditBill ? `<button type="button" class="btn-md ghost" data-action="edit-bill" data-id="${o.id}" data-item="${idx}">Edit</button>` : ''}
            </div>`
                : ''
            }
          </div>`;
          }
        )
        .join('')}</div>`
    : canOpenFile
      ? `${orderImagePreviewHtml(o, 0)}
        <div class="detail-tools">
          <button type="button" class="btn-md ghost" data-action="open-file" data-id="${o.id}" data-item="0">${t('openFile')}</button>
          ${canEditBill ? `<button type="button" class="btn-md ghost" data-action="edit-bill" data-id="${o.id}" data-item="0">${t('editOrder')}</button>` : ''}
        </div>`
      : '';

  const route = autoRoutePrinterForOrder(o);
  const overrideVal = jobPrinterOverrides[o.id] ?? o.printerTarget ?? '';
  const payMode = activePaymentModeForOrder(o);
  const khataCustName = jobPaymentOverrides[o.id]?.khataCustomerName || o.khataCustomerName || '';
  const printerOptsHtml = [
    `<option value="">${esc(t('autoRoute'))} (${esc(route.label)})</option>`,
    ...printersList.map((p) => `<option value="${esc(p.name)}"${overrideVal === p.name ? ' selected' : ''}>${esc(p.displayName || p.name)}</option>`),
  ].join('');

  const counterOptsHtml = (countersList.length ? countersList : [{ counterId: 'counter-1', counterName: S.counterName || 'Counter 1' }])
    .map((c) => `<option value="${esc(c.counterId)}"${o.assignedCounterId === c.counterId ? ' selected' : ''}>${esc(c.counterName)}${c.bwReady || c.colourReady ? '' : ' (busy)'}</option>`)
    .join('');

  const proBarHtml = `
    <div class="job-pro-bar">
      <div class="job-pro-row">
        <span class="route-badge">${esc(route.type)} → ${esc(overrideVal || route.label)}</span>
        <select id="jobPrinterOverride" class="route-select" data-order="${o.id}" title="Override printer for this job">
          ${printerOptsHtml}
        </select>
        ${['Pending', 'Approved', 'PrintFailed'].includes(o.status) ? `<select id="jobCounterAssign" class="route-select" data-order="${o.id}" title="${esc(t('reassignCounterOpt'))}">${counterOptsHtml}</select>` : ''}
      </div>
      <div class="job-pro-row">
        <div class="seg-pills" data-pay-order="${o.id}">
          <button type="button" class="seg-pill ${payMode === 'counter' ? 'active' : ''}" data-action="set-pay" data-id="${o.id}" data-pay="counter">${esc(t('payCash'))}</button>
          <button type="button" class="seg-pill ${payMode === 'upi' ? 'active' : ''}" data-action="set-pay" data-id="${o.id}" data-pay="upi">${esc(t('payUpi'))}</button>
          <button type="button" class="seg-pill ${payMode === 'khata' ? 'active' : ''}" data-action="set-pay" data-id="${o.id}" data-pay="khata">${esc(t('payKhata'))}${khataCustName ? ` (${esc(khataCustName)})` : ''}</button>
        </div>
        <button type="button" class="btn-md ghost" data-action="receipt" data-id="${o.id}">${esc(t('receiptBtn'))}</button>
        <button type="button" class="btn-wa" data-action="whatsapp" data-id="${o.id}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="wa-icon"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg> ${esc(t('whatsappAlert'))}</button>
      </div>
    </div>`;

  const shortcutBarHtml = `
    <div id="shortcutBar" class="shortcut-bar ${S.rushMode ? 'rush' : ''}">
      <span class="shortcut-item"><kbd>Enter</kbd> ${esc(t('keyApprove'))}</span>
      <span class="shortcut-item"><kbd>K</kbd> ${esc(t('keyKhata'))}</span>
      <span class="shortcut-item"><kbd>R</kbd> ${esc(t('keyRetry'))}</span>
      <span class="shortcut-item"><kbd>W</kbd> ${esc(t('keyWhatsapp'))}</span>
    </div>`;

  $('heroOrder').innerHTML = `
    <div class="detail-top">
      <div class="detail-price">₹${esc(o.price)}</div>
      <span class="status ${o.status}"><i></i>${statusLabel(o.status)}</span>
    </div>
    <div class="detail-name">${esc(o.customer)}${o.phone ? `<span class="detail-phone">${esc(o.phone)}</span>` : ''}</div>
    <dl class="detail-meta">
      <div><dt>${t('file')}</dt><dd>${esc(o.file)}</dd></div>
      <div><dt>${t('bill')}</dt><dd>${billLine}</dd></div>
      ${singleOptsHtml}
      <div><dt>${t('time')}</dt><dd>${new Date(o.created).toLocaleTimeString()}</dd></div>
      ${o.assignedCounterName ? `<div><dt>${t('assignedCounterLabel')}</dt><dd>${esc(o.assignedCounterName)}${o.assignedPrinterLabel ? ` · ${esc(o.assignedPrinterLabel)}` : ''}</dd></div>` : ''}
      ${o.source === 'cloud' && !['Done', 'Printed', 'Rejected'].includes(o.status) ? `<div><dt>${t('expiresAt')}</dt><dd>${new Date(new Date(o.created).getTime() + 24 * 3600 * 1000).toLocaleString()}</dd></div>` : ''}
      ${Array.isArray(o.finishing) && o.finishing.length ? `<div><dt>${t('finishingLabel')}</dt><dd>${o.finishing.map((f) => `${esc(t('finish' + f.id.charAt(0).toUpperCase() + f.id.slice(1)) || f.id)} ₹${esc(f.price)}`).join(' · ')}</dd></div>` : ''}
    </dl>
    ${itemsHtml}
    ${proBarHtml}
    <div class="detail-actions">${detailActions(o)}</div>
    ${shortcutBarHtml}
    ${o.status === 'Pending' ? `<p class="detail-hint">${t('paidHint')}</p>` : ''}`;
  hydrateOrderPreviews();
}

function renderBatchBar() {
  $('batchBar').classList.toggle('hidden', !batchMode);
  if (!batchRunning) $('batchInfo').textContent = `${selected.size} ${t('batchSelected')}`;
  $('batchPrint').disabled = !selected.size || batchRunning;
  $('batchCancel').disabled = batchRunning;
}

function renderCounter() {
  renderStats();
  renderQueue();
  renderDetail();
  renderBatchBar();
}

function computeLocalHistoryReport(list) {
  const paid = list.filter((o) => o.status === 'Printed' || o.status === 'Done');
  const orderPages = (o) => (Array.isArray(o.items) && o.items.length > 1 ? o.pages || 0 : (o.copies || 1) * (o.pages || 1));
  let bwPages = 0;
  let colourPages = 0;
  const byMethod = { counter: 0, upi: 0, khata: 0 };
  for (const o of list) {
    if (o.status === 'Rejected') continue;
    const items = Array.isArray(o.items) && o.items.length ? o.items : [o];
    for (const it of items) {
      const p = Math.max(1, Number(it.copies || 1)) * Math.max(1, Number(it.billablePages || it.pages || 1));
      if (String(it.colour || '').toLowerCase() === 'colour') colourPages += p;
      else bwPages += p;
    }
  }
  const payments = { cash: 0, upi: 0, khataAdded: 0, khataCollected: 0, refunds: 0, net: 0 };
  for (const o of paid) {
    const m = o.paymentMethod === 'upi' ? 'upi' : o.paymentMethod === 'khata' ? 'khata' : 'counter';
    byMethod[m] += Number(o.price || 0);
    if (m === 'upi') payments.upi += Number(o.price || 0);
    else if (m === 'khata') payments.khataAdded += Number(o.price || 0);
    else payments.cash += Number(o.price || 0);
  }
  // Offline fallback: Khata settlements live in the server's Khata book, so
  // khataCollected stays 0 here; refunds/reprints are not recorded on orders yet.
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  payments.cash = r2(payments.cash);
  payments.upi = r2(payments.upi);
  payments.khataAdded = r2(payments.khataAdded);
  payments.net = r2(payments.cash + payments.upi + payments.khataCollected - payments.refunds);
  return {
    orders: list.length,
    pages: list.reduce((a, o) => a + orderPages(o), 0),
    bwPages,
    colourPages,
    revenue: paid.reduce((a, o) => a + (o.price || 0), 0),
    byMethod,
    payments,
  };
}

function computePeakHours(list) {
  const buckets = Array.from({ length: 24 }, (_, hour) => ({ hour, orders: 0, income: 0 }));
  for (const o of list) {
    if (o.status === 'Rejected') continue;
    const ts = Date.parse(o.created || '');
    if (!Number.isFinite(ts)) continue;
    const bucket = buckets[new Date(ts).getHours()];
    bucket.orders += 1;
    bucket.income = Math.round((bucket.income + (Number(o.price) || 0)) * 100) / 100;
  }
  return buckets;
}

function hourLabel(hour) {
  const fmt = (h) => {
    const hh = ((h % 24) + 24) % 24;
    return `${hh % 12 === 0 ? 12 : hh % 12} ${hh >= 12 ? 'PM' : 'AM'}`;
  };
  return `${fmt(hour)} – ${fmt(hour + 1)}`;
}

function renderPeakHours(peak, busiestHour) {
  const listEl = $('peakHoursList');
  const emptyEl = $('peakHoursEmpty');
  if (!listEl || !emptyEl) return;
  const active = peak.filter((b) => b.orders > 0);
  let busiest = Number.isInteger(busiestHour) ? busiestHour : null;
  if (busiest === null && active.length) {
    busiest = active.reduce((a, b) => (b.orders > a.orders || (b.orders === a.orders && b.income > a.income) ? b : a), active[0]).hour;
  }
  if ($('peakBusiest')) $('peakBusiest').textContent = busiest === null ? '' : `${t('peakBusiest')}: ${hourLabel(busiest)}`;
  emptyEl.classList.toggle('hidden', active.length > 0);
  const top = active.sort((a, b) => b.orders - a.orders || b.income - a.income || a.hour - b.hour).slice(0, 5);
  const max = top.length ? Math.max(...top.map((b) => b.orders)) : 1;
  listEl.innerHTML = top
    .map(
      (b) => `<div class="peak-row">
        <span class="peak-hour">${hourLabel(b.hour)}</span>
        <span class="peak-bar"><i style="width:${Math.max(6, Math.round((b.orders / max) * 100))}%"></i></span>
        <span class="peak-count">${b.orders} ${esc(t('orders'))}</span>
        <span class="peak-income">₹${esc(b.income)}</span>
      </div>`
    )
    .join('');
}

function renderDrawerTally(pay) {
  const p = pay || {};
  const money = (n) => '₹' + Math.round((Number(n) || 0) * 100) / 100;
  const cells = {
    drawerCash: p.cash,
    drawerUpi: p.upi,
    drawerKhataAdded: p.khataAdded,
    drawerKhataCollected: p.khataCollected,
    drawerReprints: p.refunds,
    drawerNet: p.net,
  };
  for (const [id, val] of Object.entries(cells)) {
    const el = $(id);
    if (el) el.textContent = money(val);
  }
  if ($('drawerRange')) $('drawerRange').textContent = t(historyFilter);
}

async function renderHistory() {
  const now = Date.now();
  const cutoff =
    historyFilter === 'today'
      ? new Date(new Date().setHours(0, 0, 0, 0)).getTime()
      : historyFilter === 'week'
        ? now - 7 * 24 * 60 * 60 * 1000
        : historyFilter === 'month'
          ? now - 30 * 24 * 60 * 60 * 1000
          : 0;
  const list = orders.filter((o) => (Date.parse(o.created) || 0) >= cutoff);
  const orderPages = (o) => (Array.isArray(o.items) && o.items.length > 1 ? o.pages || 0 : (o.copies || 1) * (o.pages || 1));
  let rep = computeLocalHistoryReport(list);
  if (api && api.reports && typeof api.reports.get === 'function') {
    try {
      const r = await api.reports.get(historyFilter);
      if (r && typeof r === 'object' && typeof r.orders === 'number') rep = r;
    } catch {}
  }

  $('hCount').textContent = rep.orders ?? list.length;
  $('hPages').textContent = rep.pages ?? 0;
  if ($('hPageSplit')) $('hPageSplit').textContent = `B/W ${rep.bwPages || 0} · Colour ${rep.colourPages || 0}`;
  $('hMoney').textContent = '₹' + (rep.revenue || 0);
  if ($('hPaySplit')) {
    const bm = rep.byMethod || { counter: 0, upi: 0, khata: 0 };
    $('hPaySplit').textContent = `${t('payCash')} ₹${bm.counter || 0} · ${t('payUpi')} ₹${bm.upi || 0} · ${t('payKhata')} ₹${bm.khata || 0}`;
  }
  renderPeakHours(Array.isArray(rep.peakHours) && rep.peakHours.length === 24 ? rep.peakHours : computePeakHours(list), rep.busiestHour);
  renderDrawerTally(rep.payments);
  $('historyEmpty').classList.toggle('hidden', list.length > 0);
  $('historyBody').innerHTML = list
    .map((o) => {
      const pm = o.paymentMethod === 'upi' ? 'upi' : o.paymentMethod === 'khata' ? 'khata' : 'counter';
      const pmLabel = pm === 'upi' ? t('payUpi') : pm === 'khata' ? t('payKhata') : t('payCash');
      return `<tr>
        <td class="num">${tokenNo(o.tokenNo)}</td>
        <td>${esc(o.customer)}</td>
        <td class="file-cell" title="${esc(o.file)}">${esc(o.file)}</td>
        <td class="num">${orderPages(o)}</td>
        <td>${esc(o.colour)}</td>
        <td><span class="pay-tag ${pm}">${esc(pmLabel)}</span></td>
        <td class="num money">₹${esc(o.price)}</td>
        <td><span class="status ${o.status}"><i></i>${statusLabel(o.status)}</span></td>
        <td class="num time">${new Date(o.created).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
        <td class="hist-actions">
          <button type="button" class="btn-md ghost" data-hist-receipt="${o.id}">${esc(t('receiptBtn'))}</button>
          <button type="button" class="btn-md ghost" data-hist-wa="${o.id}" ${o.status === 'Rejected' ? 'disabled' : ''}>WhatsApp</button>
          <button type="button" class="btn-md ghost" data-hist-reorder="${o.id}" ${o.status === 'Rejected' ? 'disabled' : ''}>${esc(t('waReorder'))}</button>
          <button type="button" class="btn-md ghost" data-hist-refund="${o.id}" ${canStaff('refunds') && o.status !== 'Rejected' ? '' : 'disabled'}>${esc(t('refundBtn'))}${Number(o.refundAmount) > 0 ? ` (₹${o.refundAmount})` : ''}</button>
        </td>
      </tr>`;
    })
    .join('');
}

function render() {
  if (currentView === 'counter') renderCounter();
  else if (currentView === 'history') renderHistory();
  else if (currentView === 'khata') renderKhata();
}

// ---------------- khata ----------------

async function loadKhata() {
  if (!api || !api.khata || typeof api.khata.list !== 'function') {
    renderKhata();
    return;
  }
  try {
    const res = await api.khata.list(khataQuery);
    khataCustomers = Array.isArray(res) ? res : (Array.isArray(res?.customers) ? res.customers : []);
    renderKhata();
  } catch (err) {
    toast(err.message || 'Error', 'bad');
  }
}

function renderKhata() {
  const listEl = $('khataList');
  const emptyEl = $('khataEmpty');
  if (!listEl || !emptyEl) return;

  const q = (khataQuery || '').trim().toLowerCase();
  const filtered = q
    ? khataCustomers.filter((c) => `${c.name || ''} ${c.phone || ''} ${c.note || ''}`.toLowerCase().includes(q))
    : khataCustomers;

  const totalDue = khataCustomers.reduce((s, c) => s + Math.max(0, Number(c.balance || 0)), 0);
  const totalPaid = khataCustomers.reduce((s, c) => s + Math.max(0, Number(c.totalPaid || 0)), 0);
  if ($('khataTotalReceivable')) $('khataTotalReceivable').textContent = `₹${totalDue}`;
  if ($('khataCustomerCount')) $('khataCustomerCount').textContent = khataCustomers.length;
  if ($('khataTotalPaid')) $('khataTotalPaid').textContent = `₹${totalPaid}`;
  if ($('navKhataCount')) {
    const dueCount = khataCustomers.filter((c) => Number(c.balance || 0) > 0).length;
    $('navKhataCount').textContent = dueCount;
    $('navKhataCount').classList.toggle('hidden', dueCount === 0);
  }

  emptyEl.classList.toggle('hidden', filtered.length > 0);
  listEl.innerHTML = filtered
    .map((c) => {
      const bal = Number(c.balance || 0);
      const when = c.updatedAt ? new Date(c.updatedAt).toLocaleString([], { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
      return `<div class="khata-card" data-khata-id="${esc(c.id)}">
        <div class="khata-info">
          <div class="khata-title-row">
            <b>${esc(c.name)}</b>
            ${c.phone ? `<span class="khata-phone">${esc(c.phone)}</span>` : ''}
            <span class="opt-pill">${bal > 0 ? esc(t('khataBalDue')) : esc(t('khataBalClear'))}</span>
          </div>
          <div class="khata-meta">${c.note ? `${esc(c.note)} · ` : ''}${esc(when)}</div>
        </div>
        <div class="khata-right">
          <div class="khata-bal ${bal <= 0 ? 'clear' : ''}">₹${esc(bal)}</div>
          <div class="khata-actions">
            <button type="button" class="btn-md primary" data-kaction="settle" data-id="${esc(c.id)}">${esc(t('khataCollect'))}</button>
            <button type="button" class="btn-md ghost" data-kaction="charge" data-id="${esc(c.id)}">${esc(t('khataCharge'))}</button>
            <button type="button" class="btn-wa" data-kaction="remind" data-id="${esc(c.id)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="wa-icon"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg> ${esc(t('khataRemind'))}</button>
            <button type="button" class="btn-md ghost" data-kaction="remove" data-id="${esc(c.id)}" title="${esc(t('khataDelete'))}"><svg class="pill-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
          </div>
        </div>
      </div>`;
    })
    .join('');
}

function askKhataAmountModal(title, defaultAmt, showMethod) {
  return new Promise((resolve) => {
    $('modalTitle').textContent = title;
    $('modalBody').innerHTML = `<div class="modal-form">
      <label>${esc(t('khataAmount'))}<input id="khAmtInput" type="number" min="1" step="any" value="${esc(defaultAmt || '')}"></label>
      ${showMethod ? `<label>${esc(t('payment'))}<select id="khMethodInput"><option value="cash">${esc(t('payCash'))}</option><option value="upi">${esc(t('payUpi'))}</option></select></label>` : ''}
      <label>${esc(t('khataNoteLabel'))}<input id="khNoteInput" type="text" maxlength="80" placeholder="Counter settlement"></label>
    </div>`;
    $('modalOk').textContent = t('ok');
    $('modal').classList.remove('hidden');
    setTimeout(() => $('khAmtInput')?.focus(), 40);
    const onKey = (e) => {
      if (e.key === 'Escape') close(null);
    };
    const close = (val) => {
      document.removeEventListener('keydown', onKey);
      $('modal').classList.add('hidden');
      $('modalOk').onclick = null;
      $('modalCancel').onclick = null;
      resolve(val);
    };
    document.addEventListener('keydown', onKey);
    $('modalOk').onclick = () => {
      const amount = Number($('khAmtInput')?.value || 0);
      if (!Number.isFinite(amount) || amount <= 0) return;
      close({
        amount,
        method: $('khMethodInput')?.value || 'cash',
        note: ($('khNoteInput')?.value || '').trim(),
      });
    };
    $('modalCancel').onclick = () => close(null);
  });
}

async function openOrderKhataModal(o) {
  if (!o) return;
  if (api && api.khata && typeof api.khata.list === 'function' && !khataCustomers.length) {
    try {
      const res = await api.khata.list('');
      khataCustomers = Array.isArray(res) ? res : (Array.isArray(res?.customers) ? res.customers : []);
    } catch {}
  }
  return new Promise((resolve) => {
    $('modalTitle').textContent = `${t('khataSelectCustomer')} (${tokenNo(o.tokenNo)} · ₹${o.price})`;
    const opts = khataCustomers
      .map((c) => `<option value="${esc(c.id)}"${o.khataCustomerId === c.id ? ' selected' : ''}>${esc(c.name)}${c.phone ? ` (${esc(c.phone)})` : ''} — ₹${c.balance || 0}</option>`)
      .join('');
    $('modalBody').innerHTML = `<div class="modal-form">
      <label>${esc(t('khataCustomers'))}<select id="okCustSel"><option value="__new__">${esc(t('khataAdd'))}</option>${opts}</select></label>
      <div id="okNewFields">
        <label>${esc(t('customer'))}<input id="okNewName" type="text" maxlength="60" value="${esc(o.customer || '')}"></label>
        <label>${esc(t('phoneLabel'))}<input id="okNewPhone" type="text" maxlength="20" value="${esc(o.phone || '')}"></label>
      </div>
    </div>`;
    const selEl = $('okCustSel');
    const newBox = $('okNewFields');
    if (khataCustomers.length) {
      selEl.value = o.khataCustomerId || khataCustomers[0].id;
      newBox.classList.add('hidden');
    }
    selEl.addEventListener('change', () => {
      newBox.classList.toggle('hidden', selEl.value !== '__new__');
    });
    $('modalOk').textContent = t('save');
    $('modal').classList.remove('hidden');
    const onKey = (e) => {
      if (e.key === 'Escape') close(false);
    };
    const close = async (save) => {
      document.removeEventListener('keydown', onKey);
      const choice = selEl.value;
      const newName = ($('okNewName')?.value || '').trim();
      const newPhone = ($('okNewPhone')?.value || '').trim();
      $('modal').classList.add('hidden');
      $('modalOk').onclick = null;
      $('modalCancel').onclick = null;
      if (!save) return resolve(false);
      try {
        let custId = choice;
        let custName = '';
        if (choice === '__new__') {
          if (!newName) {
            toast(t('khataNameReq'), 'bad');
            return resolve(false);
          }
          if (api && api.khata && api.khata.upsert) {
            const created = await api.khata.upsert({ name: newName, phone: newPhone, note: 'Counter' });
            custId = created?.id || created?.customer?.id || '';
            custName = created?.name || created?.customer?.name || newName;
          }
        } else {
          const found = khataCustomers.find((c) => c.id === choice);
          custName = found?.name || '';
        }
        await setOrderPayment(o.id, 'khata', custId, custName);
        await loadKhata();
        toast(t('khataCharged'), 'good');
        resolve(true);
      } catch (err) {
        toast(err.message || 'Error', 'bad');
        resolve(false);
      }
    };
    document.addEventListener('keydown', onKey);
    $('modalOk').onclick = () => close(true);
    $('modalCancel').onclick = () => close(false);
  });
}

async function setOrderPayment(id, paymentMethod, khataCustomerId = '', khataCustomerName = '') {
  jobPaymentOverrides[id] = { paymentMethod, khataCustomerId, khataCustomerName };
  if (api && api.orders) {
    try {
      if (typeof api.orders.setPayment === 'function') {
        await api.orders.setPayment(id, { paymentMethod, khataCustomerId, khataCustomerName });
      } else if (typeof api.orders.payment === 'function') {
        await api.orders.payment(id, { paymentMethod, khataCustomerId, khataCustomerName });
      } else if (typeof api.orders.act === 'function') {
        await api.orders.act(id, 'payment', { paymentMethod, khataCustomerId, khataCustomerName });
      }
    } catch {
      // Fallback: will also be passed on printOrder(id, opts), or recorded directly if already Printed/Done
      if (paymentMethod === 'khata' && khataCustomerId && api.khata?.charge) {
        const ord = orders.find((x) => x.id === id);
        if (ord && ord.khataCustomerId !== khataCustomerId) {
          await api.khata.charge(khataCustomerId, { amount: ord.price || 0, orderId: ord.id, tokenNo: ord.tokenNo, note: ord.file });
        }
      }
    }
  }
  await refreshOrders();
  renderDetail();
}

async function openWhatsappWithPrompt(defaultPhone, text) {
  if (!api || typeof api.openWhatsapp !== 'function') {
    return toast('WhatsApp integration unavailable', 'bad');
  }
  const cleanDigits = (v) => String(v || '').replace(/\D+/g, '');
  let phone = cleanDigits(defaultPhone);
  if (phone.length < 10) {
    phone = await new Promise((resolve) => {
      $('modalTitle').textContent = t('enterWaPhone');
      $('modalBody').innerHTML = `<div class="modal-form"><label>${esc(t('waPhonePrompt'))}<input id="waPhoneInput" type="tel" maxlength="20" value="${esc(S.ownerWhatsapp || '')}" placeholder="9876543210"></label></div>`;
      $('modalOk').textContent = t('ok');
      $('modal').classList.remove('hidden');
      setTimeout(() => $('waPhoneInput')?.focus(), 40);
      const onKey = (e) => {
        if (e.key === 'Escape') close('');
      };
      const close = (val) => {
        document.removeEventListener('keydown', onKey);
        $('modal').classList.add('hidden');
        $('modalOk').onclick = null;
        $('modalCancel').onclick = null;
        resolve(cleanDigits(val));
      };
      document.addEventListener('keydown', onKey);
      $('modalOk').onclick = () => close($('waPhoneInput')?.value || '');
      $('modalCancel').onclick = () => close('');
    });
  }
  if (!phone || phone.length < 10) {
    if (phone !== '') toast(t('waMissing'), 'bad');
    return;
  }
  const r = await api.openWhatsapp(phone, text);
  if (r && r.ok === false) toast(r.reason || 'WhatsApp error', 'bad');
}

function buildWhatsAppBill(o) {
  const lines = [`${S.shopName} — ${t('waBillLabel')}`, `Token ${tokenNo(o.tokenNo)} · ${statusLabel(o.status)}`];
  const items = Array.isArray(o.items) && o.items.length ? o.items : null;
  if (items) {
    for (const it of items) {
      lines.push(`• ${it.file || ''} — ${it.copies || 1}×${it.pages || 1} · ${it.colour || ''} · ₹${it.price || 0}`);
    }
  } else if (o.file) {
    lines.push(`• ${o.file}`);
  }
  const finPrice = Number(o.finishingPrice) || 0;
  if (finPrice > 0 || (Array.isArray(o.finishing) && o.finishing.length)) {
    const names = (Array.isArray(o.finishing) ? o.finishing : [])
      .map((f) => (typeof f === 'string' ? f : f && f.id) || '')
      .filter(Boolean)
      .map((id) => t('finish' + id[0].toUpperCase() + id.slice(1)) || id)
      .join(', ');
    lines.push(`• ${t('finishingLabel')}${names ? ' (' + names + ')' : ''} · ₹${finPrice}`);
  }
  lines.push(`${t('totalLabel')}: ₹${o.price || 0}`);
  const pmKey = o.paymentMethod === 'upi' ? 'payUpi' : o.paymentMethod === 'khata' ? 'payKhata' : 'payCash';
  lines.push(`${t('payment')}: ${t(pmKey)}`);
  if (Number(o.refundAmount) > 0) lines.push(`${t('refundBtn')}: ₹${o.refundAmount}`);
  return lines.join('\n');
}

let desktopReceiptInstance = null;

function openReceiptModal(o) {
  const modal = $('receiptModal');
  const mountEl = $('receiptPrinterMount');
  if (!modal || !mountEl || !window.PrintSmartReceipt || !o) return;
  if (desktopReceiptInstance) {
    desktopReceiptInstance.destroy();
    desktopReceiptInstance = null;
  }
  const itemsRaw = Array.isArray(o.items) && o.items.length ? o.items : [o];
  const items = itemsRaw.map((it) => ({
    name: `${it.file || o.file || 'Print'} (${it.colour || o.colour || 'B/W'})`,
    quantity: Number(it.copies) || 1,
    price: (Number(it.price) || 0) / Math.max(1, Number(it.copies) || 1),
    lineTotal: Number(it.price) || 0,
  }));
  const finishing = Array.isArray(o.finishing)
    ? o.finishing.map((f) => ({
        id: f.id,
        label: t('finish' + f.id.charAt(0).toUpperCase() + f.id.slice(1)) || f.id,
        price: Number(f.price) || 0,
      }))
    : [];
  const payLabel = o.paymentMethod === 'upi' ? t('payUpi') : o.paymentMethod === 'khata' ? t('payKhata') : t('payCash');
  modal.classList.remove('hidden');
  desktopReceiptInstance = window.PrintSmartReceipt.mount(mountEl, {
    store: S.shopName || 'PrintSmart Arena',
    address: o.customer || 'Walk-in',
    counter: o.assignedCounterName || S.counterName || 'Counter 1',
    date: o.created ? new Date(o.created).toLocaleString() : '',
    orderNumber: String(o.tokenNo || 0).padStart(3, '0'),
    paymentMethod: payLabel,
    items,
    finishing,
    refundAmount: Number(o.refundAmount) || 0,
    totalOverride: Number(o.price) || 0,
    currency: '₹',
    autoPrint: true,
    labels: {
      pullToTear: t('receiptPullHint'),
      footerNote: t('receiptFooter'),
    },
  });
}

function closeReceiptModal() {
  const modal = $('receiptModal');
  if (modal) modal.classList.add('hidden');
  if (desktopReceiptInstance) {
    desktopReceiptInstance.destroy();
    desktopReceiptInstance = null;
  }
}

$('receiptModalClose')?.addEventListener('click', closeReceiptModal);
$('receiptModalDone')?.addEventListener('click', closeReceiptModal);
$('receiptModal')?.addEventListener('click', (e) => { if (e.target === $('receiptModal')) closeReceiptModal(); });
$('receiptPrintBtn')?.addEventListener('click', () => {
  document.body.classList.add('psr-printing-now');
  window.print();
  setTimeout(() => document.body.classList.remove('psr-printing-now'), 500);
});

async function openWhatsappForOrder(o) {
  if (!o) return;
  await openWhatsappWithPrompt(o.phone || '', buildWhatsAppBill(o));
}

async function openWhatsappReorder(o) {
  if (!o) return;
  const text = `${t('waReorder')}\n${buildWhatsAppBill(o)}`;
  await openWhatsappWithPrompt(o.phone || '', text);
}

// ---------------- actions ----------------

async function act(id, action, extra) {
  try {
    await api.orders.act(id, action, extra);
    await refreshOrders();
    return true;
  } catch (err) {
    toast(err.message || 'Error', 'bad');
    return false;
  }
}

function buildPrintOpts(id) {
  const o = orders.find((x) => x.id === id);
  const override = jobPrinterOverrides[id];
  const auto = o ? autoRoutePrinterForOrder(o).printerName : '';
  const pay = o ? jobPaymentOverrides[id] : null;
  const opts = {};
  if (override || auto) opts.printerName = override || auto;
  if (pay?.paymentMethod) opts.paymentMethod = pay.paymentMethod;
  if (pay?.khataCustomerId) opts.khataCustomerId = pay.khataCustomerId;
  return opts;
}

async function approveAndPrint(id) {
  if (batchRunning) return;
  batchRunning = true;
  try {
    toast(t('printing') + '…');
    const result = await api.printOrder(id, { ...buildPrintOpts(id), approveFirst: true });
    await refreshOrders();
    if (result.ok) toast(t('printOk'), 'good');
    else if (result.conflict) {
      toast(result.reason || t('claimConflictMsg'), 'bad');
    } else if (result.primaryOffline) {
      toast(result.reason || t('primaryOfflineWarn'), 'bad');
      refreshCounterHealth();
    } else if (result.needsPrinter) {
      toast(t('printerMissing'), 'bad');
      setView('settings', false, 'printer');
    } else toast(`${t('printFail')}: ${result.reason || ''}${result.fallbackOpened ? ' (file opened — press Ctrl+P)' : ''}`, 'bad');
  } catch (err) {
    toast(err.message || 'Error', 'bad');
  } finally {
    batchRunning = false;
  }
}

async function printExisting(id, extraOpts = {}) {
  if (batchRunning) return;
  batchRunning = true;
  try {
    toast(t('printing') + '…');
    const result = await api.printOrder(id, { ...buildPrintOpts(id), ...(extraOpts && typeof extraOpts === 'object' ? extraOpts : {}) });
    await refreshOrders();
    if (result.ok) toast(t('printOk'), 'good');
    else if (result.conflict) {
      toast(result.reason || t('claimConflictMsg'), 'bad');
    } else if (result.primaryOffline) {
      toast(result.reason || t('primaryOfflineWarn'), 'bad');
      refreshCounterHealth();
    } else if (result.needsPrinter) {
      toast(t('printerMissing'), 'bad');
      setView('settings', false, 'printer');
    } else toast(`${t('printFail')}: ${result.reason || ''}`, 'bad');
  } finally {
    batchRunning = false;
  }
}

async function reprintOrder(id) {
  if (batchRunning) return;
  batchRunning = true;
  try {
    toast(t('printing') + '…');
    const result = await api.printReprint(id, buildPrintOpts(id));
    await refreshOrders();
    if (result.ok) toast(t('printOk'), 'good');
    else if (result.needsPrinter) {
      toast(t('printerMissing'), 'bad');
      setView('settings', false, 'printer');
    } else toast(`${t('printFail')}: ${result.reason || ''}`, 'bad');
  } catch (err) {
    toast(err.message || 'Error', 'bad');
  } finally {
    batchRunning = false;
  }
}

async function rejectOrder(id) {
  const yes = await modal(t('confirmReject'), t('rejectBody'), t('yesReject'));
  if (yes) act(id, 'reject');
}

async function openOrderFile(id, itemIndex = 0) {
  const r = await api.orders.open(id, itemIndex);
  if (r.ok) toast(t('fileOpened'), 'good');
  else toast(r.reason || 'Error', 'bad');
}

function editOrderBill(id, itemIndex = 0) {
  const o = orders.find((x) => x.id === id);
  if (!o) return Promise.resolve();
  const target = Array.isArray(o.items) && o.items[itemIndex] ? o.items[itemIndex] : o;
  const ppsVal = [1, 2, 4].includes(Number(target.pagesPerSheet)) ? Number(target.pagesPerSheet) : 1;
  return new Promise((resolve) => {
    $('modalTitle').textContent = `${t('editBillTitle')} (${tokenNo(o.tokenNo)})${target.file && o.items?.length > 1 ? ` — ${target.file}` : ''}`;
    $('modalBody').innerHTML = `<div class="modal-form modal-form-grid">
      <label>${t('pages')}<input id="edPages" type="number" min="1" max="2000" value="${target.pages || 1}"></label>
      <label>${t('copies')}<input id="edCopies" type="number" min="1" max="500" value="${target.copies || 1}"></label>
      <label class="span-2">${t('type')}<select id="edColour"><option value="bw"${target.colour !== 'Colour' ? ' selected' : ''}>B/W (₹${S.bw}/p)</option><option value="colour"${target.colour === 'Colour' ? ' selected' : ''}>Colour (₹${S.colour}/p)</option></select></label>
      <label class="span-2">${t('pageRangeLabel')}<input id="edPageRange" type="text" maxlength="80" placeholder="${esc(t('pageRangePh'))}" value="${esc(target.pageRange || '')}"></label>
      <label>${t('sidesLabel')}<select id="edDuplex"><option value="false"${!target.duplex ? ' selected' : ''}>${t('sidesSingle')}</option><option value="true"${target.duplex ? ' selected' : ''}>${t('sidesDuplex')}</option></select></label>
      <label>${t('ppsLabel')}<select id="edPps"><option value="1"${ppsVal === 1 ? ' selected' : ''}>${t('ppsOption1')}</option><option value="2"${ppsVal === 2 ? ' selected' : ''}>${t('ppsOption2')}</option><option value="4"${ppsVal === 4 ? ' selected' : ''}>${t('ppsOption4')}</option></select></label>
      <label class="modal-check span-2"><input id="edFitA4" type="checkbox"${target.fitA4 !== false ? ' checked' : ''}><span>${t('fitA4Label')}</span></label>
    </div>`;
    $('modalOk').textContent = t('save');
    $('modal').classList.remove('hidden');
    const onKey = (e) => {
      if (e.key === 'Escape') close(false);
    };
    const close = async (save) => {
      document.removeEventListener('keydown', onKey);
      const pages = Math.max(1, Math.min(2000, parseInt($('edPages')?.value, 10) || 1));
      const copies = Math.max(1, Math.min(500, parseInt($('edCopies')?.value, 10) || 1));
      const colour = $('edColour')?.value || 'bw';
      const pageRange = ($('edPageRange')?.value || '').trim();
      const duplex = $('edDuplex')?.value === 'true';
      const pagesPerSheet = [1, 2, 4].includes(parseInt($('edPps')?.value, 10)) ? parseInt($('edPps').value, 10) : 1;
      const fitA4 = !!$('edFitA4')?.checked;
      $('modal').classList.add('hidden');
      $('modalOk').onclick = null;
      $('modalCancel').onclick = null;
      if (save) {
        try {
          await api.orders.adjust(id, { itemIndex, pages, copies, colour, pageRange, duplex, pagesPerSheet, fitA4 });
          await refreshOrders();
          toast(t('saved'), 'good');
        } catch (err) {
          toast(err.message || 'Error', 'bad');
        }
      }
      resolve();
    };
    document.addEventListener('keydown', onKey);
    $('modalOk').onclick = () => close(true);
    $('modalCancel').onclick = () => close(false);
    setTimeout(() => $('edPages')?.focus(), 50);
  });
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
        const r = await api.printOrder(id, { ...buildPrintOpts(id), approveFirst: true });
        if (r.ok) okCount += 1;
        else {
          failCount += 1;
          if (r.conflict) toast(r.reason || t('claimConflictMsg'), 'bad');
          else if (r.primaryOffline) {
            toast(r.reason || t('primaryOfflineWarn'), 'bad');
            refreshCounterHealth();
          }
        }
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

// ---------------- wizard & printers ----------------

function updatePrinterSlotPills() {
  const slots = [
    { selId: 'wPrinter', pillId: 'wPrinterStatus', val: S.printer },
    { selId: 'wPrinterBw', pillId: 'wPrinterBwStatus', val: S.printerBw || S.printer },
    { selId: 'wPrinterColour', pillId: 'wPrinterColourStatus', val: S.printerColour || S.printer },
  ];
  for (const s of slots) {
    const pill = $(s.pillId);
    if (!pill) continue;
    const info = getPrinterStatusInfo(s.val);
    pill.textContent = info.label || t('printerReady');
    pill.className = `printer-status-pill ${info.tone || 'ok'}`;
  }
}

async function loadCounters() {
  if (!api || !api.counters) return;
  try {
    countersList = await api.counters.list();
    if ($('countersRosterPill')) {
      $('countersRosterPill').textContent = t('countersOnlineFmt').replace('{count}', String(countersList.length || 1));
    }
  } catch {}
}

async function loadPrinters() {
  if (!api) return;
  printersList = await api.listPrinters();
  const selects = [
    { el: $('wPrinter'), val: S.printer, fallbackLabel: 'Windows default printer' },
    { el: $('wPrinterBw'), val: S.printerBw, fallbackLabel: 'Use default / fallback printer' },
    { el: $('wPrinterColour'), val: S.printerColour, fallbackLabel: 'Use default / fallback printer' },
    { el: $('zPrinter'), val: S.printer, fallbackLabel: 'Windows default printer' },
  ];
  for (const { el, val, fallbackLabel } of selects) {
    if (!el) continue;
    el.innerHTML = `<option value="">${esc(fallbackLabel)}</option>`;
    printersList.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.name;
      opt.textContent = (p.displayName || p.name) + (p.isDefault ? ' (default)' : '');
      if (p.name === val) opt.selected = true;
      el.appendChild(opt);
    });
    if (!printersList.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = t('noPrinter');
      el.appendChild(opt);
    }
  }
  updatePrinterSlotPills();
  updatePrinterChip();
}

function renderSwatches() {
  const html = Object.entries(THEME_META)
    .map(
      ([theme, meta]) =>
        `<button type="button" class="swatch ${S.theme === theme ? 'selected' : ''}" data-theme="${theme}" title="${meta.label}" style="background:${meta.color}"></button>`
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
  if ($('zPhone')) $('zPhone').value = S.phone || S.ownerWhatsapp || '';
  $('zDark').checked = !!S.darkMode;
  $('zTestResult').textContent = '';
  renderSwatches();
  await loadPrinters();
  await loadCounters();
  await refreshCounterHealth();
  await loadQr();
  setStep(1);
}

function closeWizard(force = false) {
  if (!force && wizardFrom === 'setup') return;
  $('wizard').classList.add('hidden');
}

function computeFitScale() {
  const vp = $('posterViewport');
  const w = posterNaturalSize.width || 794;
  const h = posterNaturalSize.height || 1123;
  if (!vp || vp.clientWidth <= 0 || vp.clientHeight <= 0) {
    return Math.min(540 / w, 490 / h, 1);
  }
  const pad = 28;
  const availW = Math.max(160, vp.clientWidth - pad);
  const availH = Math.max(160, vp.clientHeight - pad);
  return Math.max(0.2, Math.min(availW / w, availH / h, 1.5));
}

function applyPosterZoom() {
  const vp = $('posterViewport');
  const wrap = $('posterScaleWrap');
  const frame = $('posterFrame');
  const label = $('posterZoomLabel');
  const outBtn = $('posterZoomOut');
  const inBtn = $('posterZoomIn');
  const fitBtn = $('posterZoomFit');
  if (!vp || !wrap || !frame) return;

  const w = posterNaturalSize.width || 794;
  const h = posterNaturalSize.height || 1123;
  const scale = posterZoomMode === 'fit' ? computeFitScale() : posterZoom;

  frame.style.width = `${w}px`;
  frame.style.height = `${h}px`;
  frame.style.transform = `scale(${scale})`;
  wrap.style.width = `${Math.round(w * scale)}px`;
  wrap.style.height = `${Math.round(h * scale)}px`;

  if (label) {
    label.textContent = posterZoomMode === 'fit' ? t('zoomFit') : `${Math.round(scale * 100)}%`;
    label.title = `${Math.round(scale * 100)}%`;
  }
  if (fitBtn) fitBtn.classList.toggle('active', posterZoomMode === 'fit');
  if (outBtn) outBtn.disabled = posterZoomMode === 'manual' ? posterZoom <= POSTER_ZOOM_STEPS[0] : scale <= POSTER_ZOOM_STEPS[0];
  if (inBtn) inBtn.disabled = posterZoomMode === 'manual' && posterZoom >= POSTER_ZOOM_STEPS[POSTER_ZOOM_STEPS.length - 1];

  requestAnimationFrame(() => {
    const pannable = vp.scrollWidth > vp.clientWidth + 2 || vp.scrollHeight > vp.clientHeight + 2;
    vp.classList.toggle('pannable', pannable);
  });
}

function stepPosterZoom(dir) {
  if (posterZoomMode === 'fit') {
    const current = computeFitScale();
    if (dir > 0) {
      const next = POSTER_ZOOM_STEPS.find((s) => s > current + 0.02);
      posterZoom = next !== undefined ? next : POSTER_ZOOM_STEPS[POSTER_ZOOM_STEPS.length - 1];
    } else {
      const prev = [...POSTER_ZOOM_STEPS].reverse().find((s) => s < current - 0.02);
      posterZoom = prev !== undefined ? prev : POSTER_ZOOM_STEPS[0];
    }
    posterZoomMode = 'manual';
  } else {
    const curIdx = POSTER_ZOOM_STEPS.reduce(
      (best, s, i) => (Math.abs(s - posterZoom) < Math.abs(POSTER_ZOOM_STEPS[best] - posterZoom) ? i : best),
      0
    );
    const nextIdx = Math.max(0, Math.min(POSTER_ZOOM_STEPS.length - 1, curIdx + dir));
    posterZoom = POSTER_ZOOM_STEPS[nextIdx];
  }
  applyPosterZoom();
}

async function refreshUpiMiniQr(rawVal) {
  const input = $('posterUpiId');
  const msg = $('posterUpiMsg');
  const img = $('upiMiniQr');
  const ph = $('upiMiniPlaceholder');
  const wrap = $('upiThumbWrap');
  const btn = $('saveUpiQrBtn');
  if (!input || !msg || !img || !ph || !wrap || !btn) return;

  const val = String(rawVal || '').trim();
  const clearMini = (text, isBad) => {
    img.classList.add('hidden');
    img.removeAttribute('src');
    ph.classList.remove('hidden');
    wrap.classList.remove('ready');
    btn.disabled = true;
    msg.textContent = text || '';
    msg.className = 'upi-msg' + (isBad ? ' bad' : '');
    input.classList.toggle('invalid', !!isBad);
  };

  if (!val) {
    upiQrSeq += 1;
    clearMini('', false);
    return;
  }
  if (!UPI_STRICT_RE.test(val)) {
    upiQrSeq += 1;
    clearMini(t('invalidUpi'), true);
    return;
  }

  input.classList.remove('invalid');
  msg.textContent = '…';
  msg.className = 'upi-msg';
  const seq = ++upiQrSeq;
  if (!api || !api.poster || !api.poster.upiQr) return;
  try {
    const r = await api.poster.upiQr({ upiId: val, shopName: S.shopName });
    if (seq !== upiQrSeq) return;
    if (r && r.ok && r.dataUrl) {
      img.src = r.dataUrl;
      img.classList.remove('hidden');
      ph.classList.add('hidden');
      wrap.classList.add('ready');
      btn.disabled = false;
      msg.textContent = t('upiQrReady');
      msg.className = 'upi-msg good';
    } else {
      clearMini((r && r.reason) || t('invalidUpi'), true);
    }
  } catch (err) {
    if (seq !== upiQrSeq) return;
    clearMini(err.message || t('invalidUpi'), true);
  }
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
    const p = posterDual ? await api.poster.dualPreview() : await api.poster.preview();
    if (p && p.ok) {
      if ($('zQr')) $('zQr').src = p.dataUrl || '';
      if ($('wQr')) $('wQr').src = p.dataUrl || '';
      if (p.width && p.height) {
        posterNaturalSize = { width: p.width, height: p.height };
      }
      const frame = $('posterFrame');
      const stage = $('posterStage');
      const wQr = $('wQr');
      if (frame && p.html) {
        if (lastPosterHtml !== p.html) {
          lastPosterHtml = p.html;
          frame.srcdoc = p.html;
        }
        if (stage) stage.classList.remove('hidden');
        if (wQr) wQr.classList.add('hidden');
      } else {
        if (stage) stage.classList.add('hidden');
        if (wQr) wQr.classList.remove('hidden');
      }
      applyPosterZoom();
    }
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
  const r = posterDual ? await api.poster.dualPrint() : await api.poster.print();
  if (!r.ok) toast(`${t('printFail')}: ${r.reason || ''}`, 'bad');
}

// ---------------- ID & Photo Studio ----------------
const idState = {
  front: { img: null, rot: 0, zoom: 1, bright: 1, contrast: 1, flipX: false, flipY: false, crop: null },
  back: { img: null, rot: 0, zoom: 1, bright: 1, contrast: 1, flipX: false, flipY: false, crop: null },
};

// Crop is kept non-destructively as a source rectangle {x, y, w, h} in original-image
// pixels; the canvas draw below applies it before rotate / flip / filters.
function sourceRect(st) {
  const c = st.crop;
  if (!c || !st.img) return { x: 0, y: 0, w: st.img ? st.img.width : 1, h: st.img ? st.img.height : 1 };
  const x = Math.max(0, Math.min(st.img.width - 1, c.x));
  const y = Math.max(0, Math.min(st.img.height - 1, c.y));
  return {
    x,
    y,
    w: Math.max(1, Math.min(st.img.width - x, c.w)),
    h: Math.max(1, Math.min(st.img.height - y, c.h)),
  };
}

function drawIdSide(side) {
  const st = idState[side];
  const canvas = $(side === 'front' ? 'idFrontCanvas' : 'idBackCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.filter = 'none';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  if (st.img) {
    const src = sourceRect(st);
    const rad = (st.rot * Math.PI) / 180;
    const rotated = Math.abs(st.rot % 180) === 90;
    const effW = rotated ? src.h : src.w;
    const effH = rotated ? src.w : src.h;
    const cover = Math.max(W / effW, H / effH) * st.zoom;
    const dw = src.w * cover;
    const dh = src.h * cover;
    ctx.translate(W / 2, H / 2);
    ctx.rotate(rad);
    ctx.scale(st.flipX ? -1 : 1, st.flipY ? -1 : 1);
    ctx.filter = `brightness(${st.bright}) contrast(${st.contrast})`;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(st.img, src.x, src.y, src.w, src.h, -dw / 2, -dh / 2, dw, dh);
  } else {
    ctx.fillStyle = '#9CA3AF';
    ctx.font = '600 36px "Segoe UI", "Nirmala UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(side === 'front' ? t('idFront') : t('idBack'), W / 2, H / 2);
  }
  ctx.restore();
}

function loadImageFile(file, onLoad) {
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => onLoad(img);
    img.onerror = () => toast('Image load failed', 'bad');
    img.src = String(reader.result || '');
  };
  reader.onerror = () => toast('Image load failed', 'bad');
  reader.readAsDataURL(file);
}

function resetIdInputs(side) {
  const cap = side === 'front' ? 'Front' : 'Back';
  for (const [id, val] of [[`id${cap}Zoom`, 1], [`id${cap}Bright`, 1], [`id${cap}Contrast`, 1]]) {
    if ($(id)) $(id).value = val;
  }
}

function resetIdSide(side, quiet) {
  const st = idState[side];
  if (!st) return;
  st.rot = 0;
  st.zoom = 1;
  st.bright = 1;
  st.contrast = 1;
  st.flipX = false;
  st.flipY = false;
  st.crop = null;
  resetIdInputs(side);
  drawIdSide(side);
  if (!quiet && st.img) toast(t('idResetDone'), 'good');
}

function bindIdSide(side) {
  const cap = side === 'front' ? 'Front' : 'Back';
  const fileEl = $(`id${cap}File`);
  if (fileEl) {
    fileEl.addEventListener('change', () => {
      const file = fileEl.files && fileEl.files[0];
      if (!file) return;
      loadImageFile(file, (img) => {
        idState[side].img = img;
        resetIdSide(side, true);
        fileEl.value = '';
      });
    });
  }
  const bind = (id, key) => {
    const el = $(id);
    if (el) el.addEventListener('input', () => { idState[side][key] = Number(el.value) || 1; drawIdSide(side); });
  };
  bind(`id${cap}Zoom`, 'zoom');
  bind(`id${cap}Bright`, 'bright');
  bind(`id${cap}Contrast`, 'contrast');
}

document.querySelectorAll('[data-idrot]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const parts = String(btn.dataset.idrot).split(':');
    const side = parts[0];
    const deg = Number(parts[1]) || 0;
    if (!idState[side]) return;
    idState[side].rot = (idState[side].rot + deg + 360) % 360;
    drawIdSide(side);
  });
});
document.querySelectorAll('[data-idflip]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const [side, axis] = String(btn.dataset.idflip).split(':');
    if (!idState[side]) return;
    if (axis === 'y') idState[side].flipY = !idState[side].flipY;
    else idState[side].flipX = !idState[side].flipX;
    drawIdSide(side);
  });
});
document.querySelectorAll('[data-idreset]').forEach((btn) => {
  btn.addEventListener('click', () => resetIdSide(btn.dataset.idreset));
});
document.querySelectorAll('[data-idcrop]').forEach((btn) => {
  btn.addEventListener('click', () => openCrop('id', btn.dataset.idcrop));
});
bindIdSide('front');
bindIdSide('back');

function renderIdStudio() {
  drawIdSide('front');
  drawIdSide('back');
  updateIdPrice();
  drawPhotoCanvas();
  updatePhotoCapacity();
}

function updateIdPrice() {
  const sets = Math.max(1, Math.min(4, Number(($('idSets') || {}).value) || 1));
  const rate = Number(S.idRate || 0);
  if ($('idPrice')) {
    $('idPrice').textContent = rate > 0 ? `₹${(rate * sets).toFixed(rate % 1 ? 2 : 0)} (${sets} × ₹${rate})` : '—';
  }
}
if ($('idSets')) $('idSets').addEventListener('input', updateIdPrice);

if ($('idPrintBtn')) {
  $('idPrintBtn').addEventListener('click', async () => {
    if (!idState.front.img) return toast(t('idNeedFront'), 'bad');
    $('idPrintBtn').disabled = true;
    try {
      const front = $('idFrontCanvas').toDataURL('image/png');
      const back = idState.back.img ? $('idBackCanvas').toDataURL('image/png') : '';
      const r = await api.id.print({
        front,
        back,
        layout: $('idLayout') ? $('idLayout').value : 'a4',
        sets: $('idSets') ? Number($('idSets').value) : 1,
        bleed: $('idBleed') ? $('idBleed').checked : false,
        cutMarks: $('idCutMarks') ? $('idCutMarks').checked : true,
        mirrorBack: $('idMirrorBack') ? $('idMirrorBack').checked : false,
      });
      if (r && r.ok) {
        toast(t('idPrinted'), 'good');
        // Privacy: drop the images from memory right after printing.
        idState.front.img = null;
        idState.back.img = null;
        drawIdSide('front');
        drawIdSide('back');
        if ($('idMsg')) $('idMsg').textContent = '';
      } else {
        toast(`${t('idPrintFail')}: ${(r && r.reason) || ''}`, 'bad');
      }
    } finally {
      $('idPrintBtn').disabled = false;
    }
  });
}

// ---------------- Passport / Stamp photo sheet ----------------
const photoState = { img: null, rot: 0, zoom: 1, bright: 1, contrast: 1, flipX: false, flipY: false, crop: null, count: 4, bgClean: false, bgColour: '#FFFFFF', _cleanCache: null };

// Manual background cleaner (free, offline, no API): sample the photo's corner
// colour, then feather background-like pixels (close to that colour) to
// transparent so the chosen solid colour shows through. Cached per source image.
function cleanedPhotoSource() {
  if (!photoState.bgClean || !photoState.img) return null;
  const img = photoState.img;
  const cache = photoState._cleanCache;
  if (cache && cache.src === img) return cache.canvas;
  try {
    const MAX_EDGE = 900;
    const scale = Math.min(1, MAX_EDGE / Math.max(img.width || 1, img.height || 1));
    const w = Math.max(1, Math.round((img.width || 1) * scale));
    const h = Math.max(1, Math.round((img.height || 1) * scale));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const cx = c.getContext('2d');
    cx.drawImage(img, 0, 0, w, h);
    const data = cx.getImageData(0, 0, w, h);
    const px = data.data;
    const sample = (x0, y0) => {
      let r = 0, g = 0, b = 0, n = 0;
      for (let y = y0; y < Math.min(h, y0 + 8); y++) {
        for (let x = x0; x < Math.min(w, x0 + 8); x++) {
          const i = (y * w + x) * 4;
          r += px[i]; g += px[i + 1]; b += px[i + 2]; n++;
        }
      }
      return n ? [r / n, g / n, b / n] : [255, 255, 255];
    };
    const corners = [sample(0, 0), sample(Math.max(0, w - 8), 0), sample(0, Math.max(0, h - 8)), sample(Math.max(0, w - 8), Math.max(0, h - 8))];
    const ref = [0, 1, 2].map((k) => corners.reduce((s, cc) => s + cc[k], 0) / 4);
    for (let i = 0; i < px.length; i += 4) {
      const dr = px[i] - ref[0], dg = px[i + 1] - ref[1], db = px[i + 2] - ref[2];
      const dist = Math.sqrt(0.3 * dr * dr + 0.59 * dg * dg + 0.11 * db * db);
      if (dist < 26) px[i + 3] = 0;
      else if (dist < 64) px[i + 3] = Math.round(px[i + 3] * ((dist - 26) / 38));
    }
    cx.putImageData(data, 0, 0);
    photoState._cleanCache = { src: img, canvas: c };
    return c;
  } catch {
    return null;
  }
}

// Keep in sync with photoGridCapacity() in electron/idcard.js.
const PHOTO_CAPACITY = {
  passport: { a4: 25, photo4x6: 6 },
  stamp: { a4: 56, photo4x6: 12 },
};

function photoCanvasDims() {
  const size = ($('phSize') || {}).value === 'stamp' ? 'stamp' : 'passport';
  return size === 'stamp' ? { w: 295, h: 354 } : { w: 413, h: 531 };
}

function drawPhotoCanvas() {
  const canvas = $('phCanvas');
  if (!canvas) return;
  const dim = photoCanvasDims();
  if (canvas.width !== dim.w || canvas.height !== dim.h) {
    canvas.width = dim.w;
    canvas.height = dim.h;
  }
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.filter = 'none';
  ctx.fillStyle = photoState.bgClean ? (photoState.bgColour || '#FFFFFF') : '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  if (photoState.img) {
    const drawSrc = cleanedPhotoSource() || photoState.img;
    const srcOrig = sourceRect(photoState);
    const src = drawSrc === photoState.img
      ? srcOrig
      : { x: srcOrig.x * (drawSrc.width / photoState.img.width), y: srcOrig.y * (drawSrc.height / photoState.img.height), w: srcOrig.w * (drawSrc.width / photoState.img.width), h: srcOrig.h * (drawSrc.height / photoState.img.height) };
    const rad = (photoState.rot * Math.PI) / 180;
    const rotated = Math.abs(photoState.rot % 180) === 90;
    const effW = rotated ? src.h : src.w;
    const effH = rotated ? src.w : src.h;
    const cover = Math.max(W / effW, H / effH) * photoState.zoom;
    const dw = src.w * cover;
    const dh = src.h * cover;
    ctx.translate(W / 2, H / 2);
    ctx.rotate(rad);
    ctx.scale(photoState.flipX ? -1 : 1, photoState.flipY ? -1 : 1);
    ctx.filter = `brightness(${photoState.bright}) contrast(${photoState.contrast})`;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(drawSrc, src.x, src.y, src.w, src.h, -dw / 2, -dh / 2, dw, dh);
  } else {
    ctx.fillStyle = '#9CA3AF';
    ctx.font = '600 22px "Segoe UI", "Nirmala UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t('idPhotoHeading'), W / 2, H / 2);
  }
  ctx.restore();
}

function photoCapacity() {
  const size = ($('phSize') || {}).value === 'stamp' ? 'stamp' : 'passport';
  const sheet = ($('phSheet') || {}).value === 'photo4x6' ? 'photo4x6' : 'a4';
  return (PHOTO_CAPACITY[size] || PHOTO_CAPACITY.passport)[sheet] || 4;
}

function updatePhotoCapacity() {
  const cap = photoCapacity();
  const row = $('phCountRow');
  if (row) {
    row.querySelectorAll('[data-phcount]').forEach((b) => {
      const n = Number(b.dataset.phcount) || 0;
      b.disabled = n > cap;
    });
    if (photoState.count > cap) {
      const allowed = [...row.querySelectorAll('[data-phcount]')]
        .map((b) => Number(b.dataset.phcount))
        .filter((n) => n <= cap);
      photoState.count = allowed.length ? Math.max(...allowed) : 4;
    }
    row.querySelectorAll('[data-phcount]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.phcount) === photoState.count);
    });
  }
  if ($('phCapacityHint')) $('phCapacityHint').textContent = `${t('phCapacityHint')}: ${cap}`;
  updatePhotoPrice();
}

function updatePhotoPrice() {
  const rate = Number(S.photoRate || 0);
  if ($('phPrice')) $('phPrice').textContent = rate > 0 ? `₹${rate}` : '—';
}

if ($('phBgClean')) $('phBgClean').addEventListener('change', () => { photoState.bgClean = !!$('phBgClean').checked; drawPhotoCanvas(); });
if ($('phBgColour')) $('phBgColour').addEventListener('change', () => {
  const v = $('phBgColour').value;
  if (v === 'none') { photoState.bgClean = false; if ($('phBgClean')) $('phBgClean').checked = false; }
  else { photoState.bgColour = v; photoState.bgClean = true; if ($('phBgClean')) $('phBgClean').checked = true; }
  drawPhotoCanvas();
});

function resetPhoto(quiet) {
  photoState.rot = 0;
  photoState.zoom = 1;
  photoState.bright = 1;
  photoState.contrast = 1;
  photoState.flipX = false;
  photoState.flipY = false;
  photoState.crop = null;
  photoState.bgClean = false;
  photoState.bgColour = '#FFFFFF';
  photoState._cleanCache = null;
  if ($('phBgClean')) $('phBgClean').checked = false;
  if ($('phBgColour')) $('phBgColour').value = '#FFFFFF';
  for (const id of ['idPhotoZoom', 'idPhotoBright', 'idPhotoContrast']) if ($(id)) $(id).value = 1;
  drawPhotoCanvas();
  if (!quiet && photoState.img) toast(t('idResetDone'), 'good');
}

if ($('idPhotoFile')) {
  $('idPhotoFile').addEventListener('change', () => {
    const file = $('idPhotoFile').files && $('idPhotoFile').files[0];
    if (!file) return;
    loadImageFile(file, (img) => {
      photoState.img = img;
      resetPhoto(true);
      $('idPhotoFile').value = '';
    });
  });
}
document.querySelectorAll('[data-phrot]').forEach((btn) => {
  btn.addEventListener('click', () => {
    photoState.rot = (photoState.rot + Number(btn.dataset.phrot) + 360) % 360;
    drawPhotoCanvas();
  });
});
document.querySelectorAll('[data-phflip]').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (btn.dataset.phflip === 'y') photoState.flipY = !photoState.flipY;
    else photoState.flipX = !photoState.flipX;
    drawPhotoCanvas();
  });
});
document.querySelectorAll('[data-phreset]').forEach((btn) => {
  btn.addEventListener('click', () => resetPhoto());
});
document.querySelectorAll('[data-phcrop]').forEach((btn) => {
  btn.addEventListener('click', () => openCrop('photo'));
});
for (const [id, key] of [['idPhotoZoom', 'zoom'], ['idPhotoBright', 'bright'], ['idPhotoContrast', 'contrast']]) {
  if ($(id)) $(id).addEventListener('input', () => { photoState[key] = Number($(id).value) || 1; drawPhotoCanvas(); });
}
if ($('phSize')) $('phSize').addEventListener('change', () => { drawPhotoCanvas(); updatePhotoCapacity(); });
if ($('phSheet')) $('phSheet').addEventListener('change', updatePhotoCapacity);
if ($('phCountRow')) {
  $('phCountRow').addEventListener('click', (e) => {
    const b = e.target.closest('[data-phcount]');
    if (!b || b.disabled) return;
    photoState.count = Number(b.dataset.phcount) || 4;
    updatePhotoCapacity();
  });
}
if ($('phPrintBtn')) {
  $('phPrintBtn').addEventListener('click', async () => {
    if (!photoState.img) return toast(t('phNeedPhoto'), 'bad');
    $('phPrintBtn').disabled = true;
    try {
      const r = await api.photo.print({
        photo: $('phCanvas').toDataURL('image/png'),
        size: ($('phSize') || {}).value === 'stamp' ? 'stamp' : 'passport',
        sheet: ($('phSheet') || {}).value === 'photo4x6' ? 'photo4x6' : 'a4',
        count: photoState.count,
        cutMarks: $('phCutMarks') ? $('phCutMarks').checked : true,
      });
      if (r && r.ok) {
        toast(t('phPrinted'), 'good');
        photoState.img = null;
        drawPhotoCanvas();
      } else {
        toast(`${t('phPrintFail')}: ${(r && r.reason) || ''}`, 'bad');
      }
    } finally {
      $('phPrintBtn').disabled = false;
    }
  });
}
document.querySelectorAll('[data-idmode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.idmode;
    document.querySelectorAll('[data-idmode]').forEach((b) => b.classList.toggle('active', b === btn));
    if ($('idCardPanel')) $('idCardPanel').classList.toggle('hidden', mode !== 'card');
    if ($('idPhotoPanel')) $('idPhotoPanel').classList.toggle('hidden', mode !== 'photo');
    if (mode === 'photo') {
      drawPhotoCanvas();
      updatePhotoCapacity();
    }
  });
});

// ---------------- Crop editor (Cropper.js 1.6.2, MIT, vendored offline) ----------------
const CROP_MAX_EDGE = 1600;
let cropState = null; // { kind: 'id' | 'photo', side?, cropper, meta }

function cropTargetState() {
  if (!cropState) return null;
  return cropState.kind === 'id' ? idState[cropState.side] : photoState;
}

// Render the current rotated / flipped / filtered view at natural-ish size; the
// selection made on it is mapped back to original-image pixels on Apply.
function buildCropView(st) {
  const img = st.img;
  const rotated = Math.abs(st.rot % 180) === 90;
  const effW = rotated ? img.height : img.width;
  const effH = rotated ? img.width : img.height;
  const fit = Math.min(1, CROP_MAX_EDGE / Math.max(effW, effH));
  const scale = fit * st.zoom;
  const vw = Math.max(1, Math.round(effW * scale));
  const vh = Math.max(1, Math.round(effH * scale));
  const canvas = document.createElement('canvas');
  canvas.width = vw;
  canvas.height = vh;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, vw, vh);
  ctx.translate(vw / 2, vh / 2);
  ctx.rotate((st.rot * Math.PI) / 180);
  ctx.scale(st.flipX ? -1 : 1, st.flipY ? -1 : 1);
  ctx.filter = `brightness(${st.bright}) contrast(${st.contrast})`;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (-img.width * scale) / 2, (-img.height * scale) / 2, img.width * scale, img.height * scale);
  return { canvas, meta: { scale, vw, vh, rot: st.rot, flipX: st.flipX, flipY: st.flipY } };
}

function cropMapCorners(rect, meta, img, inverse) {
  const cx = meta.vw / 2;
  const cy = meta.vh / 2;
  const rad = (meta.rot * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const fx = meta.flipX ? -1 : 1;
  const fy = meta.flipY ? -1 : 1;
  const sx = img.width / 2;
  const sy = img.height / 2;
  const pts = [
    [rect.x, rect.y],
    [rect.x + rect.width, rect.y],
    [rect.x, rect.y + rect.height],
    [rect.x + rect.width, rect.y + rect.height],
  ].map(([ax, ay]) => {
    if (inverse) {
      // view -> source: undo rotation first, then flip, then translate back.
      const ux = (ax - cx) / meta.scale;
      const uy = (ay - cy) / meta.scale;
      const rx = ux * cos + uy * sin;
      const ry = -ux * sin + uy * cos;
      return { x: sx + rx * fx, y: sy + ry * fy };
    }
    // source -> view: scale, flip, rotation around the image centre.
    const x = (ax - sx) * meta.scale * fx;
    const y = (ay - sy) * meta.scale * fy;
    return { x: cx + x * cos - y * sin, y: cy + x * sin + y * cos };
  });
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

function cropViewToSource(rect, meta, img) {
  const m = cropMapCorners(rect, meta, img, true);
  const x = Math.max(0, Math.min(img.width - 1, m.minX));
  const y = Math.max(0, Math.min(img.height - 1, m.minY));
  return {
    x,
    y,
    w: Math.max(1, Math.min(img.width, m.maxX) - x),
    h: Math.max(1, Math.min(img.height, m.maxY) - y),
  };
}

function cropSourceToView(rect, meta, img) {
  const m = cropMapCorners({ x: rect.x, y: rect.y, width: rect.w, height: rect.h }, meta, img, false);
  const x = Math.max(0, Math.min(meta.vw - 1, m.minX));
  const y = Math.max(0, Math.min(meta.vh - 1, m.minY));
  return {
    x,
    y,
    width: Math.max(1, Math.min(meta.vw, m.maxX) - x),
    height: Math.max(1, Math.min(meta.vh, m.maxY) - y),
  };
}

function closeCrop() {
  const cs = cropState;
  cropState = null;
  if (cs && cs.cropper) {
    try { cs.cropper.destroy(); } catch {}
  }
  const imgEl = $('cropImg');
  if (imgEl) {
    imgEl.onload = null;
    imgEl.onerror = null;
    imgEl.removeAttribute('src');
  }
  if ($('cropModal')) $('cropModal').classList.add('hidden');
}

function openCrop(kind, side) {
  const st = kind === 'id' ? idState[side] : photoState;
  if (!st || !st.img) return toast(t('idNeedImage'), 'bad');
  if (typeof window.Cropper !== 'function') return toast(t('cropUnavailable'), 'bad');
  const modal = $('cropModal');
  const imgEl = $('cropImg');
  if (!modal || !imgEl) return;
  if (cropState) closeCrop();
  const view = buildCropView(st);
  cropState = { kind, side, cropper: null, meta: view.meta };
  modal.classList.remove('hidden');
  imgEl.onload = () => {
    if (!cropState) return;
    const cropper = new window.Cropper(imgEl, {
      viewMode: 1,
      dragMode: 'move',
      autoCropArea: 1,
      background: false,
      checkOrientation: false,
      responsive: true,
      guides: true,
      center: true,
      highlight: false,
      toggleDragModeOnDblclick: false,
      rotatable: false,
      scalable: false,
    });
    cropState.cropper = cropper;
    const cur = st.crop || { x: 0, y: 0, w: st.img.width, h: st.img.height };
    cropper.setData(cropSourceToView(cur, cropState.meta, st.img));
  };
  imgEl.onerror = () => closeCrop();
  imgEl.src = view.canvas.toDataURL('image/jpeg', 0.92);
}

function applyCrop() {
  if (!cropState || !cropState.cropper) return;
  const st = cropTargetState();
  if (!st || !st.img) return closeCrop();
  const img = st.img;
  const data = cropState.cropper.getData(true);
  const rect = cropViewToSource(data, cropState.meta, img);
  const isFull = rect.x <= 1 && rect.y <= 1 && rect.w >= img.width - 1 && rect.h >= img.height - 1;
  st.crop = isFull ? null : { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.max(1, Math.round(rect.w)), h: Math.max(1, Math.round(rect.h)) };
  // The crop preview includes zoom, so the new source rect already carries it.
  st.zoom = 1;
  if (cropState.kind === 'id') {
    const cap = cropState.side === 'front' ? 'Front' : 'Back';
    if ($(`id${cap}Zoom`)) $(`id${cap}Zoom`).value = 1;
    drawIdSide(cropState.side);
  } else {
    if ($('idPhotoZoom')) $('idPhotoZoom').value = 1;
    drawPhotoCanvas();
  }
  closeCrop();
}

if ($('cropApplyBtn')) $('cropApplyBtn').addEventListener('click', applyCrop);
if ($('cropCancelBtn')) $('cropCancelBtn').addEventListener('click', closeCrop);
if ($('cropCloseBtn')) $('cropCloseBtn').addEventListener('click', closeCrop);
if ($('cropFullBtn')) {
  $('cropFullBtn').addEventListener('click', () => {
    if (!cropState || !cropState.cropper) return;
    const st = cropTargetState();
    if (!st || !st.img) return;
    cropState.cropper.setData(cropSourceToView({ x: 0, y: 0, w: st.img.width, h: st.img.height }, cropState.meta, st.img));
  });
}
if ($('cropModal')) {
  $('cropModal').addEventListener('click', (e) => {
    if (e.target === $('cropModal')) closeCrop();
  });
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && cropState) closeCrop();
});

// ---------------- Order image preview + editor ----------------
// The owner sees the actual uploaded image on the active job and can crop /
// rotate / flip / brighten it before Approve = Print. The edited file replaces
// the stored upload, so the edited version is what the printer receives.
const orderPreviewCache = new Map();
const ORDER_PREVIEW_CACHE_MAX = 24;
function cacheOrderPreview(key, pending) {
  orderPreviewCache.set(key, pending);
  while (orderPreviewCache.size > ORDER_PREVIEW_CACHE_MAX) {
    orderPreviewCache.delete(orderPreviewCache.keys().next().value);
  }
}
let imgEditState = null; // { id, itemIndex, cropper, flipX, flipY }

function orderItemImageLike(o, idx) {
  const it = o && Array.isArray(o.items) && o.items[idx] ? o.items[idx] : o;
  const mime = String((it && it.mime) || (o && o.mime) || '').toLowerCase();
  return mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'].includes(mime);
}

function orderImagePreviewHtml(o, idx) {
  if (!o || o.fileDeleted || !orderItemImageLike(o, idx)) return '';
  const canEdit = o.status === 'Pending';
  return `<div class="order-preview" data-preview-id="${o.id}" data-preview-item="${idx}">
    <div class="order-preview-frame"><img class="order-thumb" alt="${esc(t('imgPreviewAlt'))}" data-thumb-id="${o.id}" data-thumb-item="${idx}"></div>
    ${canEdit ? `<button type="button" class="btn-md ghost order-edit-btn" data-action="edit-image" data-id="${o.id}" data-item="${idx}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg> ${esc(t('editImage'))}</button>` : ''}
  </div>`;
}

async function hydrateOrderPreviews() {
  if (!api || !api.orders || typeof api.orders.previewImage !== 'function') return;
  const nodes = Array.from(document.querySelectorAll('#heroOrder .order-preview[data-preview-id]'));
  for (const node of nodes) {
    const id = node.dataset.previewId;
    const idx = parseInt(node.dataset.previewItem, 10) || 0;
    const key = `${id}:${idx}`;
    const img = node.querySelector('img.order-thumb');
    if (!img) continue;
    let pending = orderPreviewCache.get(key);
    if (!pending) {
      pending = api.orders.previewImage(id, idx).catch((err) => ({ ok: false, reason: err?.message || '' }));
      cacheOrderPreview(key, pending);
    }
    const res = await pending;
    if (!img.isConnected) continue;
    if (res && res.ok && res.dataUrl) {
      img.src = res.dataUrl;
      node.classList.add('has-preview');
      node.classList.remove('preview-failed');
    } else {
      orderPreviewCache.delete(key);
      node.classList.add('preview-failed');
      const frame = node.querySelector('.order-preview-frame');
      if (frame) frame.textContent = t('previewUnavailable');
    }
  }
}

function applyImageEditFilter() {
  const imgEl = $('imgEditImg');
  if (!imgEl) return;
  const b = parseInt($('imgEditBright')?.value, 10) || 100;
  const c = parseInt($('imgEditContrast')?.value, 10) || 100;
  imgEl.style.filter = `brightness(${b}%) contrast(${c}%)`;
}

function closeImageEditor() {
  const st = imgEditState;
  imgEditState = null;
  if (st && st.cropper) {
    try { st.cropper.destroy(); } catch {}
  }
  const imgEl = $('imgEditImg');
  if (imgEl) {
    imgEl.onload = null;
    imgEl.onerror = null;
    imgEl.removeAttribute('src');
    imgEl.style.filter = '';
  }
  if ($('imgEditModal')) $('imgEditModal').classList.add('hidden');
}

async function openImageEditor(id, itemIndex = 0) {
  if (!api || !api.orders || typeof api.orders.previewImage !== 'function') return toast(t('previewUnavailable'), 'bad');
  if (typeof window.Cropper !== 'function') return toast(t('cropUnavailable'), 'bad');
  const modal = $('imgEditModal');
  const imgEl = $('imgEditImg');
  if (!modal || !imgEl) return;
  const key = `${id}:${itemIndex}`;
  let res = orderPreviewCache.has(key) ? await orderPreviewCache.get(key) : null;
  if (!res) {
    res = await api.orders.previewImage(id, itemIndex).catch((err) => ({ ok: false, reason: err?.message || '' }));
    cacheOrderPreview(key, Promise.resolve(res));
  }
  if (!res || !res.ok || !res.dataUrl) return toast((res && res.reason) || t('previewUnavailable'), 'bad');
  if (imgEditState) closeImageEditor();
  if ($('imgEditBright')) $('imgEditBright').value = 100;
  if ($('imgEditContrast')) $('imgEditContrast').value = 100;
  imgEditState = { id, itemIndex, cropper: null, flipX: 1, flipY: 1 };
  modal.classList.remove('hidden');
  imgEl.onload = () => {
    if (!imgEditState) return;
    const cropper = new window.Cropper(imgEl, {
      viewMode: 1,
      dragMode: 'move',
      autoCropArea: 1,
      background: false,
      checkOrientation: false,
      responsive: true,
      guides: true,
      center: true,
      highlight: false,
      toggleDragModeOnDblclick: false,
      rotatable: true,
      scalable: true,
      zoomable: true,
      mouseWheelZoom: true,
    });
    imgEditState.cropper = cropper;
  };
  imgEl.onerror = () => closeImageEditor();
  imgEl.src = res.dataUrl;
}

async function applyImageEdit() {
  const st = imgEditState;
  if (!st || !st.cropper) return;
  const bright = parseInt($('imgEditBright')?.value, 10) || 100;
  const contrast = parseInt($('imgEditContrast')?.value, 10) || 100;
  let dataUrl = '';
  try {
    const cropped = st.cropper.getCroppedCanvas({ maxWidth: 4096, maxHeight: 4096, imageSmoothingQuality: 'high' });
    if (!cropped || !cropped.width || !cropped.height) throw new Error('empty crop');
    const out = document.createElement('canvas');
    out.width = cropped.width;
    out.height = cropped.height;
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.filter = `brightness(${bright}%) contrast(${contrast}%)`;
    ctx.drawImage(cropped, 0, 0);
    dataUrl = out.toDataURL('image/png');
  } catch {
    return toast(t('imgEditSaveFail'), 'bad');
  }
  const btn = $('imgEditApply');
  if (btn) btn.disabled = true;
  try {
    const res = await api.orders.saveEditedImage(st.id, st.itemIndex, dataUrl);
    if (!res || !res.ok) {
      toast((res && res.reason) || t('imgEditSaveFail'), 'bad');
      return;
    }
    const editedId = st.id;
    closeImageEditor();
    for (const k of [...orderPreviewCache.keys()]) if (k.startsWith(editedId + ':')) orderPreviewCache.delete(k);
    await refreshOrders();
    renderDetail();
    toast(t('imgEditSaved'), 'good');
  } catch (err) {
    toast(err.message || t('imgEditSaveFail'), 'bad');
  } finally {
    if (btn) btn.disabled = false;
  }
}

if ($('imgEditApply')) $('imgEditApply').addEventListener('click', applyImageEdit);
if ($('imgEditCancel')) $('imgEditCancel').addEventListener('click', closeImageEditor);
if ($('imgEditCloseBtn')) $('imgEditCloseBtn').addEventListener('click', closeImageEditor);
if ($('imgEditRotate')) {
  $('imgEditRotate').addEventListener('click', () => imgEditState?.cropper?.rotate(90));
}
if ($('imgEditFlipX')) {
  $('imgEditFlipX').addEventListener('click', () => {
    if (!imgEditState?.cropper) return;
    imgEditState.flipX *= -1;
    imgEditState.cropper.scaleX(imgEditState.flipX);
  });
}
if ($('imgEditFlipY')) {
  $('imgEditFlipY').addEventListener('click', () => {
    if (!imgEditState?.cropper) return;
    imgEditState.flipY *= -1;
    imgEditState.cropper.scaleY(imgEditState.flipY);
  });
}
if ($('imgEditReset')) {
  $('imgEditReset').addEventListener('click', () => {
    if (!imgEditState?.cropper) return;
    imgEditState.cropper.reset();
    imgEditState.flipX = 1;
    imgEditState.flipY = 1;
    if ($('imgEditBright')) $('imgEditBright').value = 100;
    if ($('imgEditContrast')) $('imgEditContrast').value = 100;
    applyImageEditFilter();
  });
}
if ($('imgEditBright')) $('imgEditBright').addEventListener('input', applyImageEditFilter);
if ($('imgEditContrast')) $('imgEditContrast').addEventListener('input', applyImageEditFilter);
if ($('imgEditModal')) {
  $('imgEditModal').addEventListener('click', (e) => {
    if (e.target === $('imgEditModal')) closeImageEditor();
  });
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && imgEditState) closeImageEditor();
});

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
    if ($('wizard').classList.contains('hidden') && currentView === 'settings') {
      saveSettings({ theme: S.theme }).catch(() => {});
    }
    return;
  }
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const { action, id, item, pay } = btn.dataset;
  const itemIdx = parseInt(item, 10) || 0;
  btn.disabled = true;
  try {
    if (action === 'approve-print') await approveAndPrint(id);
    else if (action === 'print') await printExisting(id);
    else if (action === 'print-review') await printExisting(id, { allowNeedsReview: true });
    else if (action === 'reprint') await reprintOrder(id);
    else if (action === 'reject') await rejectOrder(id);
    else if (action === 'done') await act(id, 'done');
    else if (action === 'open-file') await openOrderFile(id, itemIdx);
    else if (action === 'edit-image') await openImageEditor(id, itemIdx);
    else if (action === 'edit-bill') await editOrderBill(id, itemIdx);
    else if (action === 'receipt') {
      const ord = orders.find((x) => x.id === id);
      if (ord) openReceiptModal(ord);
    } else if (action === 'whatsapp') {
      const ord = orders.find((x) => x.id === id);
      await openWhatsappForOrder(ord);
    } else if (action === 'set-pay') {
      const ord = orders.find((x) => x.id === id);
      if (pay === 'khata') await openOrderKhataModal(ord);
      else await setOrderPayment(id, pay || 'counter');
    }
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

document.addEventListener('change', async (e) => {
  if (e.target && e.target.id === 'jobCounterAssign') {
    const oid = e.target.dataset.order;
    const cid = e.target.value;
    if (oid && cid && api && api.orders && api.orders.assign) {
      try {
        const updated = await api.orders.assign(oid, cid);
        await refreshOrders();
        toast(t('counterReassigned').replace('{counter}', updated?.assignedCounterName || cid), 'good');
      } catch (err) {
        toast(err.message || 'Error', 'bad');
      }
    }
    return;
  }
  if (e.target && e.target.id === 'jobPrinterOverride') {
    const oid = e.target.dataset.order;
    if (oid) {
      jobPrinterOverrides[oid] = e.target.value;
      renderDetail();
    }
    return;
  }
  const check = e.target.closest('input[data-check]');
  if (!check) return;
  if (check.checked) selected.add(check.dataset.check);
  else selected.delete(check.dataset.check);
  renderBatchBar();
});

document.addEventListener('keydown', (e) => {
  if (currentView !== 'counter') return;
  if (!$('wizard').classList.contains('hidden')) return;
  if (!$('modal').classList.contains('hidden')) return;
  if ($('imgEditModal') && !$('imgEditModal').classList.contains('hidden')) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
  const o = activeOrder();
  if (!o) return;
  const k = e.key.toLowerCase();
  if (e.key === 'Enter') {
    if (tag === 'BUTTON') return;
    e.preventDefault();
    if (o.status === 'Pending') approveAndPrint(o.id);
    else if (o.status === 'Approved' || o.status === 'PrintFailed') printExisting(o.id);
  } else if (k === 'k') {
    e.preventDefault();
    openOrderKhataModal(o);
  } else if (k === 'r') {
    e.preventDefault();
    if (o.status === 'PrintFailed') printExisting(o.id);
    else if (o.status === 'Printed' && !o.fileDeleted) reprintOrder(o.id);
  } else if (k === 'w') {
    e.preventDefault();
    openWhatsappForOrder(o);
  }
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

if ($('exportCsvBtn')) {
  $('exportCsvBtn').addEventListener('click', async () => {
    if (!api || !api.reports || typeof api.reports.exportCsv !== 'function') {
      return toast('CSV export unavailable', 'bad');
    }
    try {
      const r = await api.reports.exportCsv(historyFilter);
      if (r && r.ok) toast(t('csvSaved'), 'good');
      else if (r && !r.canceled) toast(r.reason || 'Export failed', 'bad');
    } catch (err) {
      toast(err.message || 'Export failed', 'bad');
    }
  });
}

if ($('rushBtn')) {
  $('rushBtn').addEventListener('click', async () => {
    S.rushMode = !S.rushMode;
    updateRushUi();
    renderCounter();
    saveSettings({ rushMode: S.rushMode }).catch(() => {});
  });
}

if ($('displayBtn')) {
  $('displayBtn').addEventListener('click', async () => {
    if (!api || !api.display || typeof api.display.open !== 'function') {
      return toast('Display screen unavailable', 'bad');
    }
    try {
      const r = await api.display.open();
      if (r && r.ok === false) toast(r.reason || 'Could not open display', 'bad');
    } catch (err) {
      toast(err.message || 'Error', 'bad');
    }
  });
}

if ($('voiceBtn')) {
  $('voiceBtn').addEventListener('click', async () => {
    S.voiceAlert = !S.voiceAlert;
    updateVoiceBtn();
    await saveSettings({ voiceAlert: S.voiceAlert });
    if (S.voiceAlert) {
      speakNewOrders([{ tokenNo: 1, pages: 2 }]);
    }
  });
}

// Khata events
if ($('khataSearch')) {
  $('khataSearch').addEventListener('input', () => {
    khataQuery = $('khataSearch').value;
    renderKhata();
  });
}
if ($('khataAddBtn')) {
  $('khataAddBtn').addEventListener('click', () => {
    $('khataAddCard').classList.toggle('hidden');
    if (!$('khataAddCard').classList.contains('hidden')) $('khataName')?.focus();
  });
}
if ($('khataCancelAddBtn')) {
  $('khataCancelAddBtn').addEventListener('click', () => {
    $('khataAddCard').classList.add('hidden');
  });
}
if ($('khataSaveBtn')) {
  $('khataSaveBtn').addEventListener('click', async () => {
    const name = ($('khataName')?.value || '').trim();
    const phone = ($('khataPhone')?.value || '').trim();
    const note = ($('khataNote')?.value || '').trim();
    if (!name) return toast(t('khataNameReq'), 'bad');
    if (!api || !api.khata || !api.khata.upsert) return;
    try {
      await api.khata.upsert({ name, phone, note });
      $('khataName').value = '';
      $('khataPhone').value = '';
      $('khataNote').value = '';
      $('khataAddCard').classList.add('hidden');
      await loadKhata();
      toast(t('saved'), 'good');
    } catch (err) {
      toast(err.message || 'Error', 'bad');
    }
  });
}
if ($('khataList')) {
  $('khataList').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-kaction]');
    if (!btn) return;
    const { kaction, id } = btn.dataset;
    const cust = khataCustomers.find((c) => c.id === id);
    if (!cust) return;
    if (kaction === 'settle') {
      const res = await askKhataAmountModal(`${t('khataCollect')} — ${cust.name}`, cust.balance > 0 ? cust.balance : '', true);
      if (!res || !api?.khata?.settle) return;
      try {
        await api.khata.settle(id, res);
        await loadKhata();
        toast(t('khataSettled'), 'good');
      } catch (err) {
        toast(err.message || 'Error', 'bad');
      }
    } else if (kaction === 'charge') {
      const res = await askKhataAmountModal(`${t('khataCharge')} — ${cust.name}`, '', false);
      if (!res || !api?.khata?.charge) return;
      try {
        await api.khata.charge(id, res);
        await loadKhata();
        toast(t('khataCharged'), 'good');
      } catch (err) {
        toast(err.message || 'Error', 'bad');
      }
    } else if (kaction === 'remind') {
      const msg = `${S.shopName} Khata Reminder: Hi ${cust.name}, your pending print balance is ₹${cust.balance || 0}. Please pay at the counter or via UPI${S.upiId ? ` (${S.upiId})` : ''}. Thank you!`;
      await openWhatsappWithPrompt(cust.phone || '', msg);
    } else if (kaction === 'remove') {
      const yes = await modal(t('khataConfirmDel'), `${cust.name} (₹${cust.balance || 0})`, t('khataDelete'));
      if (!yes || !api?.khata?.remove) return;
      try {
        await api.khata.remove(id);
        await loadKhata();
        toast(t('saved'), 'good');
      } catch (err) {
        toast(err.message || 'Error', 'bad');
      }
    }
  });
}

$('settingsBtn').addEventListener('click', () => setView('settings', false, 'shop'));
$('qrBtn').addEventListener('click', () => setView('settings', false, 'poster'));
$('printerChip').addEventListener('click', () => setView('settings', false, 'printer'));
$('cloudPill').addEventListener('click', () => setView('settings', false, 'cloud'));
$('settingsTabs').addEventListener('click', (e) => {
  const b = e.target.closest('.filter[data-stab]');
  if (b) setSettingsTab(b.dataset.stab);
});
$('linkChip').addEventListener('click', async () => {
  const url = activeCustomerUrl();
  try {
    await navigator.clipboard.writeText(url);
    toast(t('copied'), 'good');
  } catch {
    toast(url);
  }
});
$('langBtn').addEventListener('click', async () => {
  S.language = S.language === 'en' ? 'hi' : S.language === 'hi' ? 'te' : 'en';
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
  const bw = Number($('wBw').value);
  const colour = Number($('wColour').value);
  const idRate = Number($('wIdRate') ? $('wIdRate').value : 0) || 0;
  const photoRate = Number($('wPhotoRate') ? $('wPhotoRate').value : 0) || 0;
  const finishBinding = Number($('wFinishBinding') ? $('wFinishBinding').value : 0) || 0;
  const finishLamination = Number($('wFinishLamination') ? $('wFinishLamination').value : 0) || 0;
  const finishStaple = Number($('wFinishStaple') ? $('wFinishStaple').value : 0) || 0;
  const finishPhotoPaper = Number($('wFinishPhotoPaper') ? $('wFinishPhotoPaper').value : 0) || 0;
  const tierAfter = Number($('wTierAfter') ? $('wTierAfter').value : 0) || 0;
  const tierBwRate = Number($('wTierBwRate') ? $('wTierBwRate').value : 0) || 0;
  const tierColourRate = Number($('wTierColourRate') ? $('wTierColourRate').value : 0) || 0;
  const upiId = $('wUpiId').value.trim();
  if (!Number.isFinite(bw) || bw < 0 || !Number.isFinite(colour) || colour < 0) {
    return toast(t('invalidRates'), 'bad');
  }
  if (!Number.isFinite(idRate) || idRate < 0) {
    return toast(t('invalidRates'), 'bad');
  }
  if (!Number.isFinite(photoRate) || photoRate < 0) {
    return toast(t('invalidRates'), 'bad');
  }
  for (const n of [finishBinding, finishLamination, finishStaple, finishPhotoPaper]) {
    if (!Number.isFinite(n) || n < 0) return toast(t('invalidRates'), 'bad');
  }
  for (const n of [tierAfter, tierBwRate, tierColourRate]) {
    if (!Number.isFinite(n) || n < 0) return toast(t('invalidRates'), 'bad');
  }
  if (!isValidUpi(upiId)) {
    return toast(t('invalidUpi'), 'bad');
  }
  try {
    await saveSettings({
      shopName: $('wShopName').value.trim() || S.shopName,
      bw,
      colour,
      idRate,
      photoRate,
      finishBinding,
      finishLamination,
      finishStaple,
      finishPhotoPaper,
      tierAfter,
      tierBwRate,
      tierColourRate,
      upiId,
      shopWhatsapp: ($('wShopWhatsapp')?.value || '').trim(),
      phone: ($('wPhone')?.value || '').trim(),
      theme: S.theme,
      darkMode: $('wDark').checked,
    });
    $('posterUpiId').value = S.upiId || '';
    refreshUpiMiniQr(S.upiId || '');
    await loadQr();
    $('saveShopMsg').textContent = t('saved');
    setTimeout(() => ($('saveShopMsg').textContent = ''), 2500);
  } catch (err) {
    toast(err.message || 'Error', 'bad');
  }
});
$('wDark').addEventListener('change', () => {
  saveSettings({ darkMode: $('wDark').checked }).catch(() => {});
});
$('testPrint').addEventListener('click', async () => {
  $('testResult').textContent = '…';
  const r = await api.printTest($('wPrinter')?.value || '');
  $('testResult').textContent = r.ok ? t('testOk') : `${t('testFail')}: ${r.reason || ''}`;
});
if ($('testPrintBw')) {
  $('testPrintBw').addEventListener('click', async () => {
    $('testResultBw').textContent = '…';
    const r = await api.printTest($('wPrinterBw')?.value || $('wPrinter')?.value || '');
    $('testResultBw').textContent = r.ok ? t('testOk') : `${t('testFail')}: ${r.reason || ''}`;
  });
}
if ($('testPrintColour')) {
  $('testPrintColour').addEventListener('click', async () => {
    $('testResultColour').textContent = '…';
    const r = await api.printTest($('wPrinterColour')?.value || $('wPrinter')?.value || '');
    $('testResultColour').textContent = r.ok ? t('testOk') : `${t('testFail')}: ${r.reason || ''}`;
  });
}
$('wPrinter').addEventListener('change', async () => {
  await saveSettings({ printer: $('wPrinter').value });
  updatePrinterSlotPills();
});
if ($('wPrinterBw')) {
  $('wPrinterBw').addEventListener('change', async () => {
    await saveSettings({ printerBw: $('wPrinterBw').value });
    updatePrinterSlotPills();
  });
}
if ($('wPrinterColour')) {
  $('wPrinterColour').addEventListener('change', async () => {
    await saveSettings({ printerColour: $('wPrinterColour').value });
    updatePrinterSlotPills();
  });
}
if ($('saveAlertsBtn')) {
  $('saveAlertsBtn').addEventListener('click', async () => {
    try {
      await saveSettings({
        ownerWhatsapp: ($('wOwnerWhatsapp')?.value || '').trim(),
        updateChannel: $('wUpdateChannel')?.value === 'beta' ? 'beta' : 'latest',
        autoStart: !!$('wAutoStart')?.checked,
        voiceAlert: !!$('wVoiceAlert')?.checked,
        counterName: ($('wCounterName')?.value || '').trim() || 'Counter 1',
        bwPrinterLabel: ($('wBwPrinterLabel')?.value || '').trim(),
        colourPrinterLabel: ($('wColourPrinterLabel')?.value || '').trim(),
      });
      await loadCounters();
      if ($('saveAlertsMsg')) {
        $('saveAlertsMsg').textContent = t('saved');
        setTimeout(() => ($('saveAlertsMsg').textContent = ''), 2500);
      }
    } catch (err) {
      toast(err.message || 'Error', 'bad');
    }
  });
}
if ($('wAutoStart')) {
  $('wAutoStart').addEventListener('change', () => saveSettings({ autoStart: !!$('wAutoStart').checked }).catch(() => {}));
}
if ($('wUpdateChannel')) {
  $('wUpdateChannel').addEventListener('change', () => saveSettings({ updateChannel: $('wUpdateChannel').value === 'beta' ? 'beta' : 'latest' }).catch(() => {}));
}
if ($('wVoiceAlert')) {
  $('wVoiceAlert').addEventListener('change', () => saveSettings({ voiceAlert: !!$('wVoiceAlert').checked }).catch(() => {}));
}
for (const cid of ['wCounterName', 'wBwPrinterLabel', 'wColourPrinterLabel']) {
  if ($(cid)) {
    $(cid).addEventListener('change', async () => {
      await saveSettings({
        counterName: ($('wCounterName')?.value || '').trim() || 'Counter 1',
        bwPrinterLabel: ($('wBwPrinterLabel')?.value || '').trim(),
        colourPrinterLabel: ($('wColourPrinterLabel')?.value || '').trim(),
      }).catch(() => {});
      await loadCounters();
    });
  }
}

$('copyLink').addEventListener('click', () => copyLink('settings'));
if ($('historyBody')) {
  $('historyBody').addEventListener('click', async (e) => {
    const rcBtn = e.target.closest('[data-hist-receipt]');
    const waBtn = e.target.closest('[data-hist-wa]');
    const roBtn = e.target.closest('[data-hist-reorder]');
    const rfBtn = e.target.closest('[data-hist-refund]');
    const btn = rcBtn || waBtn || roBtn || rfBtn;
    if (!btn || btn.disabled) return;
    const id = btn.dataset.histReceipt || btn.dataset.histWa || btn.dataset.histReorder || btn.dataset.histRefund;
    const o = orders.find((x) => x.id === id);
    if (!o) return;
    if (rcBtn) return openReceiptModal(o);
    if (waBtn) return openWhatsappForOrder(o);
    if (roBtn) return openWhatsappReorder(o);
    if (rfBtn) {
      if (!canStaff('refunds')) return toast(t('refundBad'), 'bad');
      const amtRaw = await askSecret(t('refundPrompt'));
      if (amtRaw === null) return;
      const amt = Number(String(amtRaw).replace(/[^0-9.]/g, ''));
      if (!(amt > 0)) return toast(t('refundBad'), 'bad');
      try {
        await api.orders.refund(o.id, amt);
        toast(t('refundDone'), 'good');
        await refreshOrders();
        renderHistory();
      } catch (err) {
        toast((err && err.message) || 'Error', 'bad');
      }
    }
  });
}
$('posterBtn').addEventListener('click', printPoster);
$('posterPngBtn').addEventListener('click', async () => {
  const r = await api.poster.exportPng();
  if (r && r.ok) toast(t('posterSaved'), 'good');
  else if (r && !r.canceled) toast(r.reason || 'Error', 'bad');
});
$('posterPdfBtn').addEventListener('click', async () => {
  const r = await api.poster.exportPdf();
  if (r && r.ok) toast(t('posterSaved'), 'good');
  else if (r && !r.canceled) toast(r.reason || 'Error', 'bad');
});
function marketingPayload() {
  return { template: $('marketingTemplate') ? $('marketingTemplate').value : 'status-rates' };
}
if ($('marketingPreviewBtn')) {
  $('marketingPreviewBtn').addEventListener('click', async () => {
    const r = await api.poster.marketingPreview(marketingPayload());
    if (r && r.ok && r.dataUrl) {
      $('marketingPreviewImg').src = r.dataUrl;
      $('marketingPreviewWrap').classList.remove('hidden');
    } else {
      toast((r && r.reason) || 'Error', 'bad');
    }
  });
  $('marketingTemplate').addEventListener('change', () => {
    $('marketingPreviewWrap').classList.add('hidden');
    $('marketingPreviewImg').removeAttribute('src');
  });
  $('marketingPngBtn').addEventListener('click', async () => {
    const r = await api.poster.marketingExportPng(marketingPayload());
    if (r && r.ok) toast(t('posterSaved'), 'good');
    else if (r && !r.canceled) toast((r && r.reason) || 'Error', 'bad');
  });
  $('marketingPrintBtn').addEventListener('click', async () => {
    const r = await api.poster.marketingPrint(marketingPayload());
    if (!r || !r.ok) toast(`${t('printFail')}: ${(r && r.reason) || ''}`, 'bad');
    else toast(t('posterSaved'), 'good');
  });
}
$('posterUpiId').addEventListener('input', () => {
  const val = $('posterUpiId').value.trim();
  $('wUpiId').value = val;
  clearTimeout(posterUpiSaveTimer);
  if (!val) {
    refreshUpiMiniQr('');
    posterUpiSaveTimer = setTimeout(async () => {
      if (S.upiId) {
        await saveSettings({ upiId: '' });
        await loadQr();
      }
    }, 400);
    return;
  }
  if (!UPI_STRICT_RE.test(val)) {
    refreshUpiMiniQr(val);
    return;
  }
  refreshUpiMiniQr(val);
  posterUpiSaveTimer = setTimeout(async () => {
    await saveSettings({ upiId: val });
    await loadQr();
  }, 400);
});
$('saveUpiQrBtn').addEventListener('click', async () => {
  const val = $('posterUpiId').value.trim();
  if (!UPI_STRICT_RE.test(val)) return toast(t('invalidUpi'), 'bad');
  const btn = $('saveUpiQrBtn');
  btn.disabled = true;
  try {
    const r = await api.poster.exportUpiPng({ upiId: val, shopName: S.shopName });
    if (r && r.ok) toast(t('upiQrSaved'), 'good');
    else if (r && !r.canceled) toast(r.reason || 'Error', 'bad');
  } finally {
    btn.disabled = !UPI_STRICT_RE.test($('posterUpiId').value.trim());
  }
});
$('posterZoomOut').addEventListener('click', () => stepPosterZoom(-1));
$('posterZoomIn').addEventListener('click', () => stepPosterZoom(1));
$('posterZoomFit').addEventListener('click', () => {
  posterZoomMode = 'fit';
  applyPosterZoom();
});
(() => {
  const vp = $('posterViewport');
  if (!vp) return;
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      if (posterZoomMode === 'fit' && currentView === 'settings' && settingsTab === 'poster') {
        applyPosterZoom();
      }
    });
    ro.observe(vp);
  }
  let panning = false;
  let startX = 0;
  let startY = 0;
  let startScrollLeft = 0;
  let startScrollTop = 0;
  vp.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !vp.classList.contains('pannable')) return;
    panning = true;
    startX = e.clientX;
    startY = e.clientY;
    startScrollLeft = vp.scrollLeft;
    startScrollTop = vp.scrollTop;
    vp.classList.add('panning');
    e.preventDefault();
  });
  window.addEventListener('mousemove', (e) => {
    if (!panning) return;
    vp.scrollLeft = startScrollLeft - (e.clientX - startX);
    vp.scrollTop = startScrollTop - (e.clientY - startY);
  });
  window.addEventListener('mouseup', () => {
    if (!panning) return;
    panning = false;
    vp.classList.remove('panning');
  });
})();
$('tplGrid').addEventListener('click', async (e) => {
  const b = e.target.closest('.tpl-btn[data-tpl]');
  if (!b) return;
  const tpl = b.dataset.tpl;
  $('posterTemplate').value = tpl;
  document.querySelectorAll('#tplGrid .tpl-btn').forEach((x) => x.classList.toggle('active', x === b));
  await saveSettings({ posterTemplate: tpl });
  await loadQr();
});
if ($('qrStyleGroup')) {
  $('qrStyleGroup').addEventListener('click', async (e) => {
    const b = e.target.closest('.seg-pill[data-qrstyle]');
    if (!b) return;
    const qrStyle = b.dataset.qrstyle;
    document.querySelectorAll('#qrStyleGroup .seg-pill').forEach((x) => x.classList.toggle('active', x === b));
    await saveSettings({ qrStyle });
    await loadQr();
  });
}
if ($('qrEyeGroup')) {
  $('qrEyeGroup').addEventListener('click', async (e) => {
    const b = e.target.closest('.seg-pill[data-qreye]');
    if (!b) return;
    const qrEye = b.dataset.qreye;
    document.querySelectorAll('#qrEyeGroup .seg-pill').forEach((x) => x.classList.toggle('active', x === b));
    await saveSettings({ qrEye });
    await loadQr();
  });
}
if ($('vibeChips')) {
  $('vibeChips').addEventListener('click', async (e) => {
    const b = e.target.closest('.vibe-chip[data-vibe]');
    if (!b) return;
    const vibe = b.dataset.vibe;
    $('posterTitle').value = vibe;
    syncVibeChipsActive();
    await saveSettings({ posterTitle: vibe });
    await loadQr();
  });
}
if ($('posterQrBadge')) {
  let badgeTimer = null;
  $('posterQrBadge').addEventListener('input', () => {
    clearTimeout(badgeTimer);
    const val = $('posterQrBadge').value.trim().slice(0, 6);
    badgeTimer = setTimeout(async () => {
      await saveSettings({ qrBadge: val });
      await loadQr();
    }, 300);
  });
}
$('posterColors').addEventListener('click', async (e) => {
  const d = e.target.closest('.cdot[data-pcolor]');
  if (!d) return;
  const c = d.dataset.pcolor;
  $('posterColor').value = c;
  document.querySelectorAll('#posterColors .cdot').forEach((x) => x.classList.toggle('active', x === d));
  await saveSettings({ posterColor: c });
  await loadQr();
});
let posterTextTimer = null;
for (const [id, key] of Object.entries({ posterTitle: 'posterTitle', posterSubtitle: 'posterSubtitle' })) {
  $(id).addEventListener('input', () => {
    if (id === 'posterTitle') syncVibeChipsActive();
    clearTimeout(posterTextTimer);
    posterTextTimer = setTimeout(async () => {
      await saveSettings({ [key]: $(id).value });
      await loadQr();
    }, 300);
  });
}
for (const [id, key] of Object.entries({ posterLang: 'posterLang', posterSize: 'posterSize', posterColor: 'posterColor', posterRates: 'posterShowRates', posterUpi: 'posterShowUpi', posterBrand: 'posterShowBrand' })) {
  $(id).addEventListener('change', async () => {
    const el = $(id);
    if (id === 'posterColor') {
      document.querySelectorAll('#posterColors .cdot').forEach((x) => x.classList.toggle('active', x.dataset.pcolor.toUpperCase() === el.value.toUpperCase()));
    }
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
    currentRole = 'owner';
    applyRoleGating();
    S.pin = { enabled: true, type: $('pinType').value, staffEnabled: !!(S.pin && S.pin.staffEnabled) };
    $('pinSecret').value = '';
    $('pinConfirm').value = '';
    refreshLockUi();
    pinMsg(t('saved'), false);
  } else pinMsg(r.reason || 'Error', true);
});
$('removePin').addEventListener('click', async () => {
  if (!S.pin || !S.pin.enabled) return;
  const current = await askSecret(t('enterPin'));
  if (current === null) return;
  const r = await api.pin.clear(current);
  if (r.ok) {
    S.pin = { enabled: false, type: 'pin', staffEnabled: !!(S.pin && S.pin.staffEnabled) };
    refreshLockUi();
    pinMsg(t('saved'), false);
  } else pinMsg(r.reason || 'Error', true);
});
$('lockNow').addEventListener('click', async () => {
  await api.pin.lock();
  unlocked = false;
  currentRole = 'owner';
  staffPermissions = { khata: false, reports: false, settings: false, refunds: false };
  applyRoleGating();
  toast(t('lockedToast'), 'good');
  setView('counter', true);
});
function staffMsg(text, bad) {
  const el = $('staffMsg');
  if (el) el.textContent = text || '';
  if (el && bad !== undefined) el.className = 'hint' + (bad ? ' err-text' : '');
}
if ($('setStaffPinBtn')) {
  $('setStaffPinBtn').addEventListener('click', async () => {
    const secret = $('staffPinSecret').value.trim();
    if (secret) {
      const r = await api.pin.setStaff(secret);
      if (!r || !r.ok) return staffMsg((r && r.reason) || 'Error', true);
      $('staffPinSecret').value = '';
      if (S.pin) S.pin.staffEnabled = true;
    }
    await saveSettings({
      staffPermissions: {
        khata: !!$('permKhata').checked,
        reports: !!$('permReports').checked,
        settings: !!$('permSettings').checked,
        refunds: !!$('permRefunds').checked,
      },
    });
    refreshLockUi();
    staffMsg(t('saved'), false);
  });
  $('clearStaffPinBtn').addEventListener('click', async () => {
    const r = await api.pin.clearStaff();
    if (r && r.ok) {
      if (S.pin) S.pin.staffEnabled = false;
      refreshLockUi();
      staffMsg(t('saved'), false);
    } else staffMsg((r && r.reason) || 'Error', true);
  });
}
if ($('saveDisplayBtn')) {
  $('saveDisplayBtn').addEventListener('click', async () => {
    await saveSettings({
      displayBanner: $('wDisplayBanner').value.trim(),
      displayChime: !!$('wDisplayChime').checked,
      displayFontScale: $('wDisplayFontScale').value,
      displayShowUpi: !!$('wDisplayShowUpi').checked,
      displayCounterLabel: $('wDisplayCounterLabel').value.trim(),
    });
    const el = $('displayMsg');
    if (el) el.textContent = t('saved');
    setTimeout(() => { if (el) el.textContent = ''; }, 2500);
  });
}
$('buyPlan').addEventListener('click', () => openPlanWhatsapp('1y'));
$('openCounter').addEventListener('click', () => {
  if (!isLicenseAllowed()) return toast(licenseExplainText(licenseState), 'bad');
  setView('counter', true);
});
if ($('planCopyMachineBtn')) {
  $('planCopyMachineBtn').addEventListener('click', async () => {
    const code = licenseState.machineCode || $('planMachineCode')?.textContent || '';
    if (!code || code === '—') return;
    try {
      await navigator.clipboard.writeText(code);
      toast(t('planMachineCopied'), 'good');
    } catch {
      toast(code);
    }
  });
}
if ($('planRefreshBtn')) {
  $('planRefreshBtn').addEventListener('click', async () => {
    if (planRefreshBusy) return;
    planRefreshBusy = true;
    $('planRefreshBtn').disabled = true;
    setPlanKeyMsg(t('planRefreshing'), 'info');
    try {
      let res = null;
      if (api && api.license && typeof api.license.activate === 'function') {
        res = await api.license.activate();
      } else if (api && api.license && typeof api.license.status === 'function') {
        res = await api.license.status();
      }
      await refreshLicenseStatus({ autoRedirect: false });
      if (res && res.ok === false && (res.reason || res.error)) {
        setPlanKeyMsg(res.reason || res.error, 'bad');
        toast(res.reason || res.error, 'bad');
      } else {
        setPlanKeyMsg(t('planRefreshed'), 'good');
        toast(t('planRefreshed'), 'good');
      }
    } catch (err) {
      setPlanKeyMsg(err.message || 'Refresh failed', 'bad');
      toast(err.message || 'Refresh failed', 'bad');
    } finally {
      planRefreshBusy = false;
      $('planRefreshBtn').disabled = false;
    }
  });
}
if ($('planApplyKeyBtn')) {
  $('planApplyKeyBtn').addEventListener('click', async () => {
    const key = ($('planKeyInput')?.value || '').trim();
    if (!key) {
      setPlanKeyMsg(t('planKeyEmpty'), 'bad');
      return toast(t('planKeyEmpty'), 'bad');
    }
    if (!api || !api.license || typeof api.license.applyKey !== 'function') {
      return setPlanKeyMsg('Offline key activation unavailable.', 'bad');
    }
    $('planApplyKeyBtn').disabled = true;
    try {
      const r = await api.license.applyKey(key);
      if (r && r.ok !== false && (!r.error)) {
        if ($('planKeyInput')) $('planKeyInput').value = '';
        if (r.status || r.state) applyLicenseState(r.status || r, { autoRedirect: false });
        await refreshLicenseStatus({ autoRedirect: false });
        setPlanKeyMsg(t('planKeyOk'), 'good');
        toast(t('planKeyOk'), 'good');
      } else {
        const msg = (r && (r.reason || r.error)) || 'Invalid key';
        setPlanKeyMsg(msg, 'bad');
        toast(msg, 'bad');
      }
    } catch (err) {
      setPlanKeyMsg(err.message || 'Invalid key', 'bad');
      toast(err.message || 'Invalid key', 'bad');
    } finally {
      $('planApplyKeyBtn').disabled = false;
    }
  });
}
if ($('planExportCsvBtn')) {
  $('planExportCsvBtn').addEventListener('click', async () => {
    if (!api || !api.reports || typeof api.reports.exportCsv !== 'function') {
      return toast('CSV export unavailable', 'bad');
    }
    try {
      const r = await api.reports.exportCsv('all');
      if (r && r.ok) toast(t('csvSaved'), 'good');
      else if (r && !r.canceled) toast(r.reason || 'Export failed', 'bad');
    } catch (err) {
      toast(err.message || 'Export failed', 'bad');
    }
  });
}
document.querySelectorAll('[data-plan-buy]').forEach((btn) => {
  btn.addEventListener('click', () => openPlanWhatsapp(btn.dataset.planBuy));
});
function pinMsg(text, bad) {
  const el = $('pinMsg');
  el.textContent = text;
  el.style.color = bad ? 'var(--bad)' : 'var(--ok)';
  setTimeout(() => (el.textContent = ''), 3000);
}

function cleanReleaseNotes(raw) {
  if (!raw) return '';
  const txt = String(raw)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
  return txt.length > 220 ? txt.slice(0, 217) + '…' : txt;
}

function renderUpdateUi() {
  const pill = $('updatePill');
  const pillText = $('updatePillText');
  const card = $('updateCard');
  const titleEl = $('updateCardTitle');
  const subEl = $('updateCardSub');
  const notesEl = $('updateNotes');
  const progWrap = $('updateProgressWrap');
  const progLabel = $('updateProgressLabel');
  const progPct = $('updateProgressPct');
  const progFill = $('updateProgressFill');
  const installBtn = $('updateInstallBtn');
  const checkBtn = $('checkUpdate');
  const msgEl = $('updateMsg');

  const ver = String(updateState.version || updateReadyVersion || '').replace(/^v/i, '');
  const verLabel = ver ? `v${ver}` : '';
  const pct = Math.max(0, Math.min(100, Math.round(Number(updateState.percent) || 0)));
  const active = updateState.status === 'available' || updateState.status === 'downloading' || updateState.status === 'ready';

  if (pill) {
    pill.classList.toggle('hidden', !active);
    pill.classList.toggle('ready', updateState.status === 'ready');
    if (pillText) {
      if (updateState.status === 'downloading' && pct > 0 && pct < 100) {
        pillText.textContent = `${t('updatePillLabel')}${verLabel ? ` ${verLabel}` : ''} · ${pct}%`;
      } else {
        pillText.textContent = `${t('updatePillLabel')}${verLabel ? ` ${verLabel}` : ''}`;
      }
    }
  }

  if (card) {
    card.classList.toggle('hidden', !(active && !updateCardDismissed));
    if (titleEl) titleEl.textContent = `${t('updateRecommended')}${verLabel ? ` (${verLabel})` : ''}`;
    if (subEl) subEl.textContent = updateState.status === 'ready' ? t('updateReadySub') : t('updateAvailableSub');
    if (notesEl) {
      notesEl.textContent = updateState.notes || '';
      notesEl.classList.toggle('hidden', !updateState.notes);
    }
    const showProg = updateState.status === 'available' || updateState.status === 'downloading';
    if (progWrap) progWrap.classList.toggle('hidden', !showProg);
    if (progLabel) progLabel.textContent = `${t('updateDownloading')}…`;
    if (progPct) progPct.textContent = `${pct}%`;
    if (progFill) progFill.style.width = `${pct}%`;
    if (installBtn) installBtn.classList.toggle('hidden', updateState.status !== 'ready');
  }

  if (checkBtn) {
    if (updateState.status === 'checking') {
      checkBtn.textContent = t('updateChecking');
      checkBtn.disabled = true;
    } else if (updateState.status === 'available' || updateState.status === 'downloading') {
      checkBtn.textContent = `${t('updateDownloading')} ${pct}%`;
      checkBtn.disabled = false;
    } else if (updateState.status === 'ready') {
      checkBtn.textContent = verLabel ? `${verLabel} ${t('updateReadyShort')}` : t('updateReady');
      checkBtn.disabled = false;
    } else if (updateState.status === 'none') {
      checkBtn.textContent = t('updateUpToDate');
      checkBtn.disabled = false;
    } else {
      checkBtn.textContent = t('checkUpdate');
      checkBtn.disabled = false;
    }
  }

  if (msgEl) {
    if (updateState.status === 'checking') {
      msgEl.textContent = t('updateChecking');
    } else if (updateState.status === 'available' || updateState.status === 'downloading') {
      msgEl.textContent = `${verLabel ? `${verLabel} · ` : ''}${t('updateDownloading')} ${pct}%`;
    } else if (updateState.status === 'ready') {
      msgEl.textContent = `${t('updateRecommended')}${verLabel ? ` (${verLabel})` : ''}`;
    } else if (updateState.status === 'none') {
      msgEl.textContent = t('updateNone');
    } else if (updateState.status === 'error') {
      msgEl.textContent = updateState.error || t('updateFailed');
    }
  }
}

if ($('updatePill')) {
  $('updatePill').addEventListener('click', () => {
    updateCardDismissed = false;
    renderUpdateUi();
  });
}
if ($('updateInstallBtn')) {
  $('updateInstallBtn').addEventListener('click', () => {
    api?.update?.install?.();
  });
}
for (const btnId of ['updateLaterBtn', 'updateCloseBtn']) {
  if ($(btnId)) {
    $(btnId).addEventListener('click', () => {
      updateCardDismissed = true;
      renderUpdateUi();
    });
  }
}
for (const arenaBtnId of ['helpArenaBtn', 'railArenaChip']) {
  if ($(arenaBtnId)) {
    $(arenaBtnId).addEventListener('click', () => {
      if (api && typeof api.openArena === 'function') api.openArena();
      else if (api && typeof api.openSite === 'function') api.openSite();
    });
  }
}

$('checkUpdate').addEventListener('click', async () => {
  if (updateState.status === 'ready') {
    updateCardDismissed = false;
    renderUpdateUi();
    return;
  }
  if (!api || !api.update || typeof api.update.check !== 'function') {
    if ($('updateMsg')) $('updateMsg').textContent = t('updateOffline');
    return;
  }
  updateState.manualCheck = true;
  updateState.status = 'checking';
  updateState.error = '';
  renderUpdateUi();
  try {
    const r = await api.update.check();
    if (!r || !r.ok) {
      updateState.status = 'idle';
      renderUpdateUi();
      if ($('updateMsg')) $('updateMsg').textContent = (r && r.reason) || t('updateOffline');
      return;
    }
    if (r.downloaded) {
      const ver = String(r.version || updateReadyVersion || '').replace(/^v/i, '');
      updateReadyVersion = ver;
      updateState.status = 'ready';
      if (ver) updateState.version = ver;
      updateState.percent = 100;
      updateCardDismissed = false;
    } else if (r.available) {
      if (updateState.status === 'checking') updateState.status = 'available';
      if (r.version) updateState.version = String(r.version).replace(/^v/i, '');
      updateCardDismissed = false;
    } else {
      updateState.status = 'none';
    }
    renderUpdateUi();
  } catch (err) {
    updateState.status = 'error';
    updateState.error = err?.message || t('updateFailed');
    renderUpdateUi();
  }
});

$('wClose').addEventListener('click', () => closeWizard(false));
$('wBack').addEventListener('click', () => setStep(Math.max(1, wStep - 1)));
$('wNext').addEventListener('click', async () => {
  if (wStep === 1) {
    if (!$('zShopName').value.trim()) return toast(t('shopName') + '?', 'bad');
    const bw = Number($('zBw').value);
    const colour = Number($('zColour').value);
    const upiId = $('zUpiId').value.trim();
    if (!Number.isFinite(bw) || bw < 0 || !Number.isFinite(colour) || colour < 0) return toast(t('invalidRates'), 'bad');
    if (!isValidUpi(upiId)) return toast(t('invalidUpi'), 'bad');
    try {
      await saveSettings({
        shopName: $('zShopName').value.trim(),
        bw,
        colour,
        upiId,
        phone: ($('zPhone')?.value || '').trim(),
        theme: S.theme,
        darkMode: $('zDark').checked,
      });
      setStep(2);
    } catch (err) {
      toast(err.message || 'Error', 'bad');
    }
  } else if (wStep === 2) {
    await saveSettings({ printer: $('zPrinter').value });
    await loadQr();
    setStep(3);
  } else {
    await saveSettings({ setupDone: true });
    S.setupDone = true;
    closeWizard(true);
    setView('counter');
    await refreshOrders();
  }
});
$('zTestPrint').addEventListener('click', async () => {
  $('zTestResult').textContent = '…';
  const r = await api.printTest($('zPrinter')?.value || '');
  $('zTestResult').textContent = r.ok ? t('testOk') : `${t('testFail')}: ${r.reason || ''}`;
});
$('zCopyLink').addEventListener('click', () => copyLink('wizard'));
$('zPoster').addEventListener('click', printPoster);
if ($('zEnableCloudBtn')) {
  $('zEnableCloudBtn').addEventListener('click', async () => {
    try {
      await saveSettings({ setupDone: true });
      S.setupDone = true;
    } catch {}
    closeWizard(true);
    setView('settings', false, 'cloud');
  });
}

function setCloudMsg(text, kind = 'info') {
  const el = $('cloudAuthMsg');
  if (!el) return;
  if (!text) {
    el.className = 'cloud-msg hidden';
    el.textContent = '';
    return;
  }
  el.className = `cloud-msg ${kind}`;
  el.textContent = text;
}

function setCloudControlsBusy(busy) {
  cloudBusy = !!busy;
  for (const id of ['cloudGoogleBtn', 'cloudLoginBtn', 'cloudSignupBtn', 'cloudSyncBtn', 'cloudLogoutBtn', 'cloudQrModeCloud', 'cloudQrModeLan', 'cloudQrModeBoth', 'posterQrModeToggle']) {
    if ($(id)) $(id).disabled = cloudBusy;
  }
}

function renderCloudTab() {
  const signedOutEl = $('cloudSignedOut');
  const signedInEl = $('cloudSignedIn');
  if (!signedOutEl || !signedInEl) return;
  const signedIn = isCloudSignedIn();
  signedOutEl.classList.toggle('hidden', signedIn);
  signedInEl.classList.toggle('hidden', !signedIn);
  if (!signedIn) {
    if ($('cloudShopName') && !$('cloudShopName').value) {
      $('cloudShopName').value = S.shopName || '';
    }
    return;
  }
  const c = S.cloud || {};
  const mode = activeQrMode();
  const cloudUrl = c.cloudUrl || `${S.siteUrl || 'https://print.arenaai.in'}/s/${c.branchId}`;
  const badge = $('cloudConnBadge');
  if (badge) {
    badge.className = `cloud-status-badge ${c.online ? 'online' : 'offline'}`;
    badge.textContent = c.online ? t('cloudPillOnline') : t('cloudPillOffline');
  }
  if ($('cloudConnectedEmail')) $('cloudConnectedEmail').textContent = c.email || '—';
  if ($('cloudConnectedBranch')) {
    const shopText = c.shopName || S.shopName || '—';
    const brText = c.branchName ? ` (${c.branchName})` : '';
    $('cloudConnectedBranch').textContent = `${shopText}${brText}`;
  }
  if ($('cloudQrLink')) $('cloudQrLink').textContent = cloudUrl;
  if ($('cloudLanLink')) $('cloudLanLink').textContent = (S.cloud && S.cloud.lanUrl) || S.baseUrl || '-';
  if ($('cloudSyncMeta')) {
    const parts = [];
    if (c.pendingOutboxCount > 0) parts.push(`${c.pendingOutboxCount} ${t('cloudPendingOutbox')}`);
    else parts.push(t('cloudUpToDate'));
    if (c.lastSyncAt) parts.push(new Date(c.lastSyncAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    if (c.lastError && !c.online) parts.push(c.lastError);
    $('cloudSyncMeta').textContent = parts.join(' · ');
  }
  if ($('cloudQrModeCloud')) $('cloudQrModeCloud').classList.toggle('active', mode === 'cloud');
  if ($('cloudQrModeLan')) $('cloudQrModeLan').classList.toggle('active', mode !== 'cloud');
}

function applyCloudStatus(status) {
  if (!status || typeof status !== 'object') return;
  S.cloud = status;
  if (status.qrMode) S.qrMode = status.qrMode;
  if (status.qrUrl !== undefined) S.qrUrl = status.qrUrl;
  const nextUrl = activeCustomerUrl();
  const urlChanged = nextUrl !== lastKnownQrUrl;
  lastKnownQrUrl = nextUrl;
  updateCloudPill();
  updateLinkChip();
  updatePosterQrModeUi();
  if (currentView === 'settings') renderCloudTab();
  if (urlChanged && currentView === 'settings' && settingsTab === 'poster') {
    loadQr().catch(() => {});
  }
}

async function switchQrMode(mode) {
  if (!api || !api.cloud || !api.cloud.setQrMode || cloudBusy) return;
  setCloudControlsBusy(true);
  try {
    const r = await api.cloud.setQrMode(mode);
    if (r && r.ok) {
      if (r.status) applyCloudStatus(r.status);
      else {
        S.qrMode = r.qrMode || mode;
        S.qrUrl = r.qrUrl || S.qrUrl;
        syncUiFromSettings();
      }
      await loadQr();
      const nowMode = activeQrMode();
      toast(nowMode === 'cloud' ? t('qrModeBadgeCloud') : nowMode === 'both' ? t('qrModeBadgeBoth') : t('qrModeBadgeLan'), 'good');
    } else {
      toast((r && r.reason) || 'Error', 'bad');
    }
  } catch (err) {
    toast(err.message || 'Error', 'bad');
  } finally {
    setCloudControlsBusy(false);
  }
}

if ($('posterQrModeToggle')) {
  $('posterQrModeToggle').addEventListener('click', () => {
    if (!isCloudSignedIn()) {
      setView('settings', false, 'cloud');
      return;
    }
    const cur = activeQrMode();
    const next = cur === 'lan' ? 'cloud' : cur === 'cloud' ? 'both' : 'lan';
    switchQrMode(next);
  });
}

if ($('posterDualBtn')) {
  $('posterDualBtn').addEventListener('click', async () => {
    posterDual = !posterDual;
    $('posterDualBtn').classList.toggle('active', posterDual);
    $('posterDualBtn').setAttribute('aria-pressed', posterDual ? 'true' : 'false');
    await loadQr();
  });
}

if ($('cloudQrModeGroup')) {
  $('cloudQrModeGroup').addEventListener('click', (e) => {
    const opt = e.target.closest('[data-qrmode]');
    if (!opt || cloudBusy) return;
    const mode = opt.dataset.qrmode;
    if (mode === activeQrMode()) return;
    switchQrMode(mode);
  });
}

if ($('cloudCopyUrlBtn')) {
  $('cloudCopyUrlBtn').addEventListener('click', async () => {
    const text = $('cloudQrLink')?.textContent || '';
    if (!text || text === '—') return;
    try {
      await navigator.clipboard.writeText(text);
      toast(t('copied'), 'good');
    } catch {
      toast(text);
    }
  });
}

if ($('cloudGoogleBtn')) {
  $('cloudGoogleBtn').addEventListener('click', async () => {
    if (!api || !api.cloud || cloudBusy) return;
    setCloudControlsBusy(true);
    setCloudMsg(t('cloudGoogleWait'), 'info');
    try {
      const r = await api.cloud.loginGoogle();
      if (r && r.ok) {
        setCloudMsg('', 'info');
        await refreshSettingsState();
        await refreshOrders();
        await loadQr();
        toast(t('cloudPillOnline'), 'good');
      } else {
        setCloudMsg((r && r.reason) || 'Google sign-in failed.', 'bad');
      }
    } catch (err) {
      setCloudMsg(err.message || 'Google sign-in failed.', 'bad');
    } finally {
      setCloudControlsBusy(false);
    }
  });
}

if ($('cloudLoginBtn')) {
  $('cloudLoginBtn').addEventListener('click', async () => {
    if (!api || !api.cloud || cloudBusy) return;
    const email = ($('cloudEmail')?.value || '').trim();
    const password = $('cloudPassword')?.value || '';
    if (!email || password.length < 6) {
      return setCloudMsg(t('cloudNeedFields'), 'bad');
    }
    setCloudControlsBusy(true);
    setCloudMsg(t('cloudSigningIn'), 'info');
    try {
      const r = await api.cloud.login(email, password);
      if (r && r.ok) {
        setCloudMsg('', 'info');
        if ($('cloudPassword')) $('cloudPassword').value = '';
        await refreshSettingsState();
        await refreshOrders();
        await loadQr();
        toast(t('cloudPillOnline'), 'good');
      } else {
        setCloudMsg((r && r.reason) || 'Sign-in failed.', 'bad');
      }
    } catch (err) {
      setCloudMsg(err.message || 'Sign-in failed.', 'bad');
    } finally {
      setCloudControlsBusy(false);
    }
  });
}

if ($('cloudSignupBtn')) {
  $('cloudSignupBtn').addEventListener('click', async () => {
    if (!api || !api.cloud || cloudBusy) return;
    const email = ($('cloudEmail')?.value || '').trim();
    const password = $('cloudPassword')?.value || '';
    const shopName = ($('cloudShopName')?.value || '').trim() || S.shopName;
    if (!email || password.length < 6) {
      return setCloudMsg(t('cloudNeedFields'), 'bad');
    }
    setCloudControlsBusy(true);
    setCloudMsg(t('cloudSigningIn'), 'info');
    try {
      const r = await api.cloud.signup(email, password, shopName);
      if (r && r.ok && r.needsConfirmation) {
        setCloudMsg(t('cloudConfirmEmail'), 'good');
      } else if (r && r.ok) {
        setCloudMsg('', 'info');
        if ($('cloudPassword')) $('cloudPassword').value = '';
        await refreshSettingsState();
        await refreshOrders();
        await loadQr();
        toast(t('cloudPillOnline'), 'good');
      } else {
        setCloudMsg((r && r.reason) || 'Sign-up failed.', 'bad');
      }
    } catch (err) {
      setCloudMsg(err.message || 'Sign-up failed.', 'bad');
    } finally {
      setCloudControlsBusy(false);
    }
  });
}

if ($('cloudSyncBtn')) {
  $('cloudSyncBtn').addEventListener('click', async () => {
    if (!api || !api.cloud || cloudBusy) return;
    setCloudControlsBusy(true);
    if ($('cloudSyncMsg')) $('cloudSyncMsg').textContent = t('cloudSyncing');
    try {
      const r = await api.cloud.syncNow();
      if (r && r.status) applyCloudStatus(r.status);
      await refreshOrders();
      if ($('cloudSyncMsg')) {
        $('cloudSyncMsg').textContent = r && r.ok ? t('cloudSynced') : (r && r.reason) || 'Sync failed';
        setTimeout(() => {
          if ($('cloudSyncMsg')) $('cloudSyncMsg').textContent = '';
        }, 3000);
      }
    } catch (err) {
      if ($('cloudSyncMsg')) $('cloudSyncMsg').textContent = err.message || 'Sync failed';
    } finally {
      setCloudControlsBusy(false);
    }
  });
}

if ($('cloudLogoutBtn')) {
  $('cloudLogoutBtn').addEventListener('click', async () => {
    if (!api || !api.cloud || cloudBusy) return;
    setCloudControlsBusy(true);
    try {
      await api.cloud.logout();
      setCloudMsg('', 'info');
      await refreshSettingsState();
      await loadQr();
      toast(t('cloudPillLocal'));
    } catch (err) {
      toast(err.message || 'Error', 'bad');
    } finally {
      setCloudControlsBusy(false);
    }
  });
}

if (api) {
  if (api.update) {
    api.update.onChecking?.(() => {
      if (updateState.status !== 'ready') {
        updateState.status = 'checking';
        updateState.error = '';
        renderUpdateUi();
      }
    });
    api.update.onAvailable?.((info) => {
      const ver = String(info?.version || '').replace(/^v/i, '');
      updateState.status = 'available';
      if (ver) updateState.version = ver;
      const notes = cleanReleaseNotes(info?.releaseNotes);
      if (notes) updateState.notes = notes;
      updateState.percent = 0;
      updateState.error = '';
      updateCardDismissed = false;
      renderUpdateUi();
    });
    api.update.onProgress?.((p) => {
      const pct = Math.max(0, Math.min(100, Math.round(Number(p?.percent) || 0)));
      updateState.status = 'downloading';
      updateState.percent = pct;
      renderUpdateUi();
    });
    api.update.onNone?.(() => {
      if (updateState.status !== 'ready') {
        updateState.status = 'none';
        updateState.percent = 0;
        renderUpdateUi();
      }
    });
    api.update.onReady?.((version) => {
      const ver = String(version || updateState.version || '').replace(/^v/i, '');
      updateReadyVersion = ver;
      updateState.status = 'ready';
      if (ver) updateState.version = ver;
      updateState.percent = 100;
      updateState.error = '';
      updateCardDismissed = false;
      applyTrialBanner();
      renderUpdateUi();
    });
    api.update.onReadyMeta?.((meta) => {
      const ver = String(meta?.version || updateState.version || '').replace(/^v/i, '');
      if (ver) {
        updateReadyVersion = ver;
        updateState.version = ver;
      }
      const notes = cleanReleaseNotes(meta?.releaseNotes);
      if (notes) updateState.notes = notes;
      updateState.status = 'ready';
      updateState.percent = 100;
      renderUpdateUi();
    });
    api.update.onError?.((err) => {
      const msg = typeof err === 'string' ? err : err?.message || '';
      if (updateState.status !== 'ready') {
        updateState.status = updateState.manualCheck ? 'error' : 'idle';
        updateState.error = msg || t('updateFailed');
        renderUpdateUi();
      }
    });
  }
  if (api.cloud && api.cloud.onStatus) {
    api.cloud.onStatus((status) => applyCloudStatus(status));
  }
  if (api.orders && api.orders.onChanged) {
    api.orders.onChanged(() => refreshOrders());
  }
  if (api.license && typeof api.license.onChange === 'function') {
    api.license.onChange((status) => applyLicenseState(status, { autoRedirect: true }));
  }
  if (api.counters && typeof api.counters.onHealth === 'function') {
    api.counters.onHealth((health) => {
      if (health && typeof health === 'object') {
        counterHealth = { ...counterHealth, ...health };
        renderCounterHealth();
      }
    });
  }
}

function renderCounterHealth() {
  const h = counterHealth || {};
  const isSecondary = h.counterRole === 'secondary';
  const showBanner = !!(isSecondary && h.primaryOffline && !h.manualTakeover);

  const bannerEl = $('primaryOfflineBanner');
  if (bannerEl) {
    bannerEl.classList.toggle('hidden', !showBanner);
  }
  const bannerTextEl = $('primaryOfflineText');
  if (bannerTextEl) {
    bannerTextEl.textContent = h.revoked ? t('pairRevokedMsg') : t('primaryOfflineWarn');
  }
  const roleBadge = $('counterRoleBadge');
  if (roleBadge) {
    roleBadge.textContent = isSecondary ? t('roleSecondaryLabel') : t('rolePrimaryLabel');
  }
  const unpairBtn = $('unpairBtn');
  if (unpairBtn) {
    unpairBtn.classList.toggle('hidden', !isSecondary);
  }
  const pairMsg = $('pairStatusMsg');
  if (pairMsg && !pairMsg.dataset.sticky) {
    if (h.revoked) {
      pairMsg.textContent = t('pairRevokedMsg');
    } else if (isSecondary) {
      pairMsg.textContent = h.primaryUrl ? `${t('pairConnectedMsg')} (${h.primaryUrl})` : t('pairConnectedMsg');
    } else {
      pairMsg.textContent = '';
    }
  }
  const listEl = $('pairedDevicesList');
  if (listEl) {
    const devices = Array.isArray(h.pairedCounters) ? h.pairedCounters : [];
    if (!devices.length) {
      listEl.innerHTML = `<p class="hint">${esc(t('pairNoDevices'))}</p>`;
    } else {
      listEl.innerHTML = devices
        .map((d) => {
          const name = d.counterName || d.counterId || d.deviceId || 'Counter';
          const statusTxt = d.revoked ? 'Revoked' : (d.online ? 'Online' : 'Paired');
          return `<div class="paired-device-row">
            <div class="paired-device-meta">
              <b>${esc(name)}</b>
              <small>${esc(d.counterId || '')}${d.deviceId ? ` · ${esc(d.deviceId)}` : ''} · ${esc(statusTxt)}</small>
            </div>
            ${!d.revoked ? `<button type="button" class="btn-md ghost" data-revoke-device="${esc(d.deviceId)}">${esc(t('pairRevokeBtn'))}</button>` : ''}
          </div>`;
        })
        .join('');
    }
  }
}

async function refreshCounterHealth() {
  if (!api || !api.counters) {
    renderCounterHealth();
    return;
  }
  try {
    if (typeof api.counters.health === 'function') {
      const h = await api.counters.health();
      if (h && typeof h === 'object') counterHealth = { ...counterHealth, ...h };
    }
    if (typeof api.counters.paired === 'function') {
      const p = await api.counters.paired().catch(() => null);
      if (p && Array.isArray(p.paired)) counterHealth.pairedCounters = p.paired;
    }
  } catch {}
  renderCounterHealth();
}

if ($('takeOverPrimaryBtn')) {
  $('takeOverPrimaryBtn').addEventListener('click', async () => {
    if (!api || !api.counters || typeof api.counters.takeover !== 'function') return;
    const btn = $('takeOverPrimaryBtn');
    btn.disabled = true;
    try {
      const r = await api.counters.takeover();
      if (r && r.health) counterHealth = { ...counterHealth, ...r.health };
      else if (r && r.ok) counterHealth.manualTakeover = true;
      renderCounterHealth();
      if (r && r.ok !== false) {
        toast(t('takeoverConfirmOk'), 'good');
        await refreshOrders();
      } else {
        toast((r && (r.error || r.reason)) || t('primaryOfflineWarn'), 'bad');
      }
    } catch (err) {
      toast(err.message || 'Error', 'bad');
    } finally {
      btn.disabled = false;
    }
  });
}

if ($('pairCodeBtn')) {
  $('pairCodeBtn').addEventListener('click', async () => {
    if (!api || !api.counters || typeof api.counters.pairCode !== 'function') return;
    const btn = $('pairCodeBtn');
    btn.disabled = true;
    try {
      const r = await api.counters.pairCode();
      const disp = $('pairCodeDisplay');
      if (r && r.code && disp) {
        disp.textContent = r.code;
        disp.classList.remove('hidden');
      } else if (r && (r.error || r.reason)) {
        toast(r.error || r.reason, 'bad');
      }
    } catch (err) {
      toast(err.message || 'Error', 'bad');
    } finally {
      btn.disabled = false;
    }
  });
}

if ($('pairJoinBtn')) {
  $('pairJoinBtn').addEventListener('click', async () => {
    if (!api || !api.counters || typeof api.counters.pairJoin !== 'function') return;
    const primaryUrl = ($('pairPrimaryUrl')?.value || '').trim();
    const code = ($('pairCodeInput')?.value || '').trim();
    const counterName = ($('pairCounterName')?.value || '').trim();
    const btn = $('pairJoinBtn');
    const msgEl = $('pairStatusMsg');
    btn.disabled = true;
    try {
      const r = await api.counters.pairJoin({ primaryUrl, code, counterName });
      if (r && r.ok) {
        if ($('pairCodeInput')) $('pairCodeInput').value = '';
        if (r.health) counterHealth = { ...counterHealth, ...r.health };
        await refreshCounterHealth();
        await loadCounters();
        toast(t('pairConnectedMsg'), 'good');
      } else {
        const errText = (r && (r.error || r.reason)) || 'Pairing failed';
        if (msgEl) msgEl.textContent = errText;
        toast(errText, 'bad');
      }
    } catch (err) {
      const errText = err.message || 'Pairing failed';
      if (msgEl) msgEl.textContent = errText;
      toast(errText, 'bad');
    } finally {
      btn.disabled = false;
    }
  });
}

if ($('unpairBtn')) {
  $('unpairBtn').addEventListener('click', async () => {
    if (!api || !api.counters || typeof api.counters.unpair !== 'function') return;
    const btn = $('unpairBtn');
    btn.disabled = true;
    try {
      const r = await api.counters.unpair();
      if (r && r.health) counterHealth = { ...counterHealth, ...r.health };
      await refreshCounterHealth();
      await loadCounters();
      toast(t('saved'), 'good');
    } catch (err) {
      toast(err.message || 'Error', 'bad');
    } finally {
      btn.disabled = false;
    }
  });
}

if ($('pairedDevicesList')) {
  $('pairedDevicesList').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-revoke-device]');
    if (!btn || !api || !api.counters || typeof api.counters.revoke !== 'function') return;
    const deviceId = btn.dataset.revokeDevice;
    if (!deviceId) return;
    btn.disabled = true;
    try {
      await api.counters.revoke(deviceId);
      await refreshCounterHealth();
      await loadCounters();
      toast(t('saved'), 'good');
    } catch (err) {
      toast(err.message || 'Error', 'bad');
    } finally {
      btn.disabled = false;
    }
  });
}

// ---------------- boot ----------------

const BOOT_MIN_MS = 650;
const BOOT_MAX_MS = 1200;
const BOOT_STEPS = 3;

let bootDone = 0;
let bootDismissed = false;

function bootProgress() {
  bootDone = Math.min(BOOT_STEPS, bootDone + 1);
  const fill = $('bootFill');
  if (fill) fill.style.width = Math.round((bootDone / BOOT_STEPS) * 100) + '%';
}

function dismissBoot() {
  if (bootDismissed) return;
  bootDismissed = true;
  const flow = $('bootFlow');
  if (!flow) return;
  flow.classList.add('leaving');
  setTimeout(() => flow.classList.add('hidden'), 200);
}

function showBootStage(name) {
  document.querySelectorAll('#bootFlow .boot-stage').forEach((el) => {
    el.classList.toggle('hidden', el.dataset.bootStage !== name);
  });
  if (name !== 'devices') closeBootSheet();
  applyLang();
  if (name === 'devices') renderBootDevices();
  if (name === 'ready') renderBootSummary();
}

function setBootCloudMsg(text, kind = 'info') {
  const el = $('bootCloudMsg');
  if (!el) return;
  if (!text) {
    el.className = 'boot-msg hidden';
    el.textContent = '';
    return;
  }
  el.className = `boot-msg ${kind}`;
  el.textContent = text;
}

function bootCloudSignedIn() {
  $('bootCloudCheck')?.classList.remove('hidden');
  $('bootModeCloud')?.classList.add('active');
  $('bootModeLocal')?.classList.remove('active');
}

let bootDeviceTimer = null;

function bootDeviceData() {
  const printers = Array.isArray(printersList) ? printersList : [];
  const byName = (name) => printers.find((p) => p.name === name);
  const bw = byName(S.printerBw) || byName(S.printer) || printers.find((p) => p.isDefault) || printers[0] || null;
  const colour = S.printerColour ? byName(S.printerColour) : null;
  const cloud = S.cloud || {};
  const printerState = (p) => ({
    ...(p.state && p.state !== 'ready' ? { state: 'error', sub: p.label || t('printerError') } : { state: 'found', sub: p.displayName || p.name }),
    printer: p.name,
  });
  return {
    bw: !printers.length
      ? { state: 'action', sub: t('bootDevNoPrinter') }
      : bw ? printerState(bw) : { state: 'action', sub: t('bootDevPickPrinter') },
    colour: colour
      ? printerState(colour)
      : { state: 'idle', sub: printers.length > 1 ? t('bootDevPickPrinter') : t('bootDevOptional') },
    wifi: S.serverError
      ? { state: 'error', sub: S.serverError }
      : S.baseUrl
        ? { state: 'found', sub: S.baseUrl }
        : { state: 'action', sub: t('bootDevNoWifi') },
    cloud: cloud.signedIn
      ? (cloud.online ? { state: 'found', sub: cloud.email || t('cloudPillOnline') } : { state: 'error', sub: t('bootDevCloudNoNet') })
      : { state: 'idle', sub: t('bootDevCloudLater') },
    upi: S.upiId
      ? { state: 'found', sub: S.upiId }
      : { state: 'idle', sub: t('bootDevUpiLater') },
  };
}

function renderBootDevices() {
  const data = bootDeviceData();
  for (const key of Object.keys(data)) {
    const node = $('bootNode-' + key);
    if (!node) continue;
    node.classList.remove('searching', 'found', 'action', 'error', 'idle');
    node.classList.add(data[key].state);
    const sub = node.querySelector('.boot-node-sub');
    if (sub) sub.textContent = data[key].sub || '';
    $('bootLine-' + key)?.classList.toggle('on', data[key].state === 'found');
  }
}

function startBootDevicePoll() {
  stopBootDevicePoll();
  renderBootDevices();
  // Live discovery while the scene is open; hard stop when the shop leaves it.
  bootDeviceTimer = setInterval(async () => {
    try { await loadPrinters(); } catch {}
    renderBootDevices();
  }, 2000);
}

function stopBootDevicePoll() {
  if (bootDeviceTimer) clearInterval(bootDeviceTimer);
  bootDeviceTimer = null;
}

function openBootSheet(key) {
  const sheet = $('bootSheet');
  if (!sheet) return;
  const data = bootDeviceData()[key];
  if (!data) return;
  const titleKey = { bw: 'bootDevBw', colour: 'bootDevColour', wifi: 'bootDevWifi', cloud: 'bootDevCloud', upi: 'bootDevUpi' }[key];
  const node = $('bootNode-' + key);
  $('bootSheetIc').innerHTML = node?.querySelector('.boot-node-ic')?.innerHTML || '';
  $('bootSheetTitle').textContent = t(titleKey);
  $('bootSheetStatus').textContent = data.sub || '';
  const action = $('bootSheetAction');
  const retry = $('bootSheetRetry');
  const msg = $('bootSheetMsg');
  if (msg) { msg.className = 'boot-msg hidden'; msg.textContent = ''; }
  retry?.classList.toggle('hidden', !(data.state === 'error' || data.state === 'action'));
  if (retry) retry.onclick = async () => {
    try { await loadPrinters(); } catch {}
    renderBootDevices();
    openBootSheet(key);
  };
  let tip = '';
  if (action) {
    action.disabled = false;
    action.classList.add('hidden');
    action.onclick = null;
    if (key === 'bw' || key === 'colour') {
      if (data.printer) {
        action.classList.remove('hidden');
        action.textContent = t('testPrint');
        action.onclick = async () => {
          action.disabled = true;
          try {
            const r = await api.printTest(data.printer);
            if (msg) {
              msg.className = `boot-msg ${r.ok ? 'good' : 'bad'}`;
              msg.textContent = r.ok ? t('testOk') : `${t('testFail')}: ${r.reason || ''}`;
            }
          } catch (err) {
            if (msg) { msg.className = 'boot-msg bad'; msg.textContent = err.message || t('testFail'); }
          } finally {
            action.disabled = false;
          }
        };
      } else {
        tip = t('bootDevNoPrinter');
      }
    } else if (key === 'wifi') {
      if (data.state === 'found') {
        action.classList.remove('hidden');
        action.textContent = t('copy');
        action.onclick = async () => {
          try {
            await navigator.clipboard.writeText(S.baseUrl);
            if (msg) { msg.className = 'boot-msg good'; msg.textContent = t('copied'); }
          } catch {
            if (msg) { msg.className = 'boot-msg info'; msg.textContent = S.baseUrl; }
          }
        };
      }
      tip = t('bootDevWifiHint');
    } else if (key === 'cloud') {
      if (!(S.cloud && S.cloud.signedIn)) {
        action.classList.remove('hidden');
        action.textContent = t('bootCloudSignIn');
        action.onclick = () => { closeBootSheet(); showBootStage('mode'); };
      }
      tip = t('bootDevCloudLater');
    } else if (key === 'upi') {
      tip = t('bootDevUpiTip');
    }
  }
  $('bootSheetTip').textContent = tip;
  sheet.classList.remove('hidden');
  sheet.setAttribute('aria-hidden', 'false');
}

function closeBootSheet() {
  const sheet = $('bootSheet');
  if (!sheet) return;
  sheet.classList.add('hidden');
  sheet.setAttribute('aria-hidden', 'true');
}

function renderBootSummary() {
  const d = bootDeviceData();
  const lines = [];
  const printerCount = [d.bw, d.colour].filter((x) => x.state === 'found').length;
  if (printerCount) lines.push(`${printerCount} ${t('bootSummaryPrinters')}`);
  if (d.wifi.state === 'found') lines.push(`${t('bootDevWifi')} ✓`);
  if (d.cloud.state === 'found') lines.push(`${t('bootDevCloud')} ✓`);
  if (!lines.length) lines.push(t('bootReadyNone'));
  const box = $('bootSummary');
  if (box) box.innerHTML = lines.map((line) => `<li>${esc(line)}</li>`).join('');
  const btn = $('bootReadyBtn');
  if (btn) btn.textContent = S.setupDone ? t('bootReadyCounter') : t('bootReadyStart');
}

let bootFromSettings = false;

function reopenBootDevices() {
  bootFromSettings = true;
  bootDismissed = false;
  const flow = $('bootFlow');
  if (!flow) return;
  flow.classList.remove('hidden', 'leaving');
  showBootStage('devices');
  startBootDevicePoll();
}

// First-run only: language cards, then Local vs Cloud (Google / Email sign-in), then the device graph.
function wireBootFirstRun() {
  const finish = () => {
    stopBootDevicePoll();
    dismissBoot();
    if (!S.setupDone) openWizard('setup').catch(() => {});
  };
  const toDevices = () => {
    showBootStage('devices');
    startBootDevicePoll();
  };
  document.querySelectorAll('.boot-lang-card').forEach((card) => {
    card.addEventListener('click', async () => {
      document.querySelectorAll('.boot-lang-card').forEach((c) => c.classList.toggle('selected', c === card));
      S.language = card.dataset.lang || 'en';
      try { await saveSettings({ language: S.language }); } catch {}
      applyLang();
      setTimeout(() => showBootStage('mode'), 180);
    });
  });
  $('bootModeContinue')?.addEventListener('click', toDevices);
  $('bootModeSkip')?.addEventListener('click', toDevices);
  $('bootDevicesContinue')?.addEventListener('click', () => {
    stopBootDevicePoll();
    if (bootFromSettings) finish();
    else showBootStage('ready');
  });
  $('bootReadyBtn')?.addEventListener('click', finish);
  $('devicesCheckBtn')?.addEventListener('click', reopenBootDevices);
  document.querySelectorAll('#bootFlow [id^="bootNode-"]').forEach((node) => {
    node.addEventListener('click', () => openBootSheet(node.id.replace('bootNode-', '')));
  });
  $('bootSheetClose')?.addEventListener('click', closeBootSheet);
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeBootSheet(); });
  $('bootModeLocal')?.addEventListener('click', () => {
    $('bootModeLocal').classList.add('active');
    $('bootModeCloud')?.classList.remove('active');
  });
  $('bootEmailBtn')?.addEventListener('click', () => $('bootCloudForm')?.classList.toggle('hidden'));
  $('bootGoogleBtn')?.addEventListener('click', async () => {
    if (!api.cloud || !api.cloud.loginGoogle) return;
    setBootCloudMsg(t('bootCloudSigningIn'), 'info');
    try {
      const r = await api.cloud.loginGoogle();
      if (r && r.ok) {
        setBootCloudMsg(t('bootCloudSignedIn'), 'good');
        bootCloudSignedIn();
        try { await refreshSettingsState(); } catch {}
        try { await refreshOrders(); } catch {}
      } else {
        setBootCloudMsg((r && r.reason) || t('bootCloudFailed'), 'bad');
      }
    } catch (err) {
      setBootCloudMsg(err.message || t('bootCloudFailed'), 'bad');
    }
  });
  const cloudAuth = async (kind) => {
    if (!api.cloud) return;
    const email = ($('bootCloudEmail')?.value || '').trim();
    const password = $('bootCloudPassword')?.value || '';
    if (!email || password.length < 6) return setBootCloudMsg(t('bootCloudNeedFields'), 'bad');
    setBootCloudMsg(t('bootCloudSigningIn'), 'info');
    try {
      const r = kind === 'signup'
        ? await api.cloud.signup(email, password, S.shopName || 'Print Shop')
        : await api.cloud.login(email, password);
      if (r && r.ok && r.needsConfirmation) {
        setBootCloudMsg(t('bootCloudConfirm'), 'good');
      } else if (r && r.ok) {
        setBootCloudMsg(t('bootCloudSignedIn'), 'good');
        bootCloudSignedIn();
        if ($('bootCloudPassword')) $('bootCloudPassword').value = '';
        try { await refreshSettingsState(); } catch {}
        try { await refreshOrders(); } catch {}
      } else {
        setBootCloudMsg((r && r.reason) || t('bootCloudFailed'), 'bad');
      }
    } catch (err) {
      setBootCloudMsg(err.message || t('bootCloudFailed'), 'bad');
    }
  };
  $('bootCloudSignIn')?.addEventListener('click', () => cloudAuth('login'));
  $('bootCloudSignUp')?.addEventListener('click', () => cloudAuth('signup'));
}

(async () => {
  // --boot-demo (main.js query param) keeps the boot stages on screen for the UI audit.
  const bootDemo = new URLSearchParams(location.search).get('bootDemo') === '1';
  const bootStarted = Date.now();
  let bootWorkDone = false;
  let splashClosed = false;
  let skipSplash = false;

  function closeSplash() {
    if (splashClosed) return;
    splashClosed = true;
    const splash = document.querySelector('#bootFlow .boot-splash');
    if (splash) {
      splash.classList.add('leaving');
      setTimeout(() => splash.classList.add('hidden'), 180);
    }
    if (!S.setupDone) showBootStage('lang');
    else dismissBoot();
  }

  function maybeCloseSplash() {
    if (splashClosed || !bootWorkDone) return;
    const waited = Date.now() - bootStarted;
    if (!skipSplash && waited < BOOT_MIN_MS) {
      setTimeout(maybeCloseSplash, BOOT_MIN_MS - waited + 10);
      return;
    }
    closeSplash();
  }

  if (bootDemo) {
    window.__bootDemo = {
      stage(name) {
        const flow = $('bootFlow');
        if (!flow) return;
        flow.classList.remove('hidden', 'leaving');
        const splash = flow.querySelector('.boot-splash');
        if (splash) splash.classList.toggle('hidden', name !== 'splash');
        if (name === 'done') { flow.classList.add('hidden'); return; }
        if (name !== 'splash') showBootStage(name);
      },
    };
  } else {
    // Splash is skippable by any key or click, and never blocks the shopkeeper (1.2 s cap).
    const skip = () => { skipSplash = true; maybeCloseSplash(); };
    window.addEventListener('keydown', skip);
    window.addEventListener('pointerdown', skip);
    setTimeout(() => { skipSplash = true; maybeCloseSplash(); }, BOOT_MAX_MS);
  }

  const bootWork = (async () => {
    try { await loadSettings(); } catch {}
    bootProgress();
    try { await loadPrinters(); } catch {}
    bootProgress();
    if (S.serverError) banner(`${esc(t('serverOffline'))} ${esc(S.serverError)} — ${esc(t('restartApp'))}`, '');
    try { await refreshOrders(); } catch {}
    bootProgress();
    bootWorkDone = true;
    maybeCloseSplash();
  })();

  wireBootFirstRun();
  pollTimer = setInterval(refreshOrders, 3000);
  window.addEventListener('focus', refreshOrders);
  await bootWork;
})();
