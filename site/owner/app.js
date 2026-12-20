// PrintSmart Arena - Owner Web Dashboard (PWA)
// Vanilla JS, no build step. Talks to Supabase Auth + PostgREST with the public anon key.
// RLS (supabase/migrations/001_p1_init.sql, policy orders_owner_all) scopes every row
// to the signed-in shop owner, so this page can never read or write another shop's data.
'use strict';

const SUPABASE_URL = 'https://mehvmxjpwxhechmcqixu.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1laHZteGpwd3hoZWNobWNxaXh1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyNjQxNDMsImV4cCI6MjExMjg0MDE0M30.QuX-xKqGcwNWq7Ran_B09c8bFsvEA1ERwFA36HYEck0';

const SESSION_KEY = 'psa_owner_session';
const LANG_KEY = 'psa_owner_lang';
const THEME_KEY = 'psa_theme';
const BRANCH_KEY = 'psa_owner_branch';
const DEVICE_KEY = 'psa_owner_device_id';
// Web Push VAPID public key. Empty until Shiv generates a keypair, sets the
// private key as Supabase secret VAPID_PRIVATE_KEY (send-push function) and
// puts the public key here. Empty = subscribe button explains gracefully.
const PUSH_VAPID_PUBLIC_KEY = 'BDWljbHVQhwAn8x76BubcFDcdwYEJKzuwU5EpETyOtXzeYsBa-js5L2HizXsjLCv9J5p_sI2CDUsWNCxZjsBaCc';
const POLL_MS = 5000;

const $ = (id) => document.getElementById(id);
const ACTIVE_STATUSES = ['Pending', 'Approved', 'PrintFailed'];
const APPROVABLE_STATUSES = ['Pending', 'PrintFailed'];
const STATUS_I18N = {
  Uploading: 'statusUploading',
  Pending: 'statusPending',
  Approved: 'statusApproved',
  PrintFailed: 'statusPrintFailed',
  Printed: 'statusPrinted',
  Done: 'statusDone',
  Rejected: 'statusRejected',
};

// ---------------------------------------------------------------- i18n
// Same approach as site/s: one flat dictionary per language, t(key) fallback to English.
// Every key must exist in en, hi and te (i18nParityCheck warns in dev if not).
const T = {
  en: {
    pageTitle: 'PrintSmart Arena Owner - Shop dashboard',
    brandOwner: 'Owner',
    loginEyebrow: 'Owner dashboard',
    loginTitle: 'Your shop in your pocket.',
    loginLead: 'See live orders, approve printing, and check today\'s summary.',
    emailLabel: 'Email', emailPh: 'shop@email.com',
    passwordLabel: 'Password', passwordPh: 'Enter password',
    showPass: 'Show password', hidePass: 'Hide password',
    loginBtn: 'Log in',
    loginOr: 'or',
    googleBtn: 'Continue with Google',
    loginCardTitle: 'Shop login',
    loginHint: 'Use the same email/password as the shop PC app. New account? Set it up in the PC app first.',
    loginErrCred: 'Wrong email or password.',
    loginErrNet: 'No internet. Check the connection and try again.',
    loginErrRate: 'Too many attempts. Wait a minute and try again.',
    loginErrOAuth: 'Google login did not complete. Try again.',
    checkingSession: 'Checking login…',
    logout: 'Log out',
    themeDark: 'Switch to dark mode', themeLight: 'Switch to light mode',
    summaryToday: 'Today\'s orders', summaryCollected: 'Today\'s income', summaryWaiting: 'Waiting now',
    branchLabel: 'Branch',
    refresh: 'Refresh',
    connLive: 'Live', connOffline: 'Offline',
    ordersTitle: 'Live orders',
    ordersLoading: 'Loading orders…',
    ordersEmpty: 'No orders yet.',
    ordersEmptyHint: 'When a customer sends a file from the QR page, the order appears here instantly.',
    ordersErrorTitle: 'Orders did not load',
    ordersErrorText: 'Check the internet and try again.',
    filesCount: '{n} files', pagesCount: '{n} pages',
    ordersTab: 'Orders', khataTab: 'Khata',
    khataTitle: 'Customer Khata',
    khataNote: 'Read-only ledger from cloud orders. The full Khata (credit) stays on the shop PC.',
    khataEmpty: 'No customer ledger yet.',
    khataOrders: '{n} orders', khataLast: 'Last {date}', khataReadOnly: 'Read only',
    khataTotalLabel: 'Total', khataCustomersLabel: 'Customers',
    statusUploading: 'Uploading', statusPending: 'Ready', statusApproved: 'Printing',
    statusPrintFailed: 'Print failed', statusPrinted: 'Printed', statusDone: 'Done', statusRejected: 'Rejected',
    detailBack: 'Back', detailTitle: 'Order detail', tokenLabel: 'Token',
    customerLabel: 'Customer', phoneLabel: 'Phone', timeLabel: 'Time',
    filesTitle: 'Files', noFiles: 'File list not available.',
    previewTitle: 'File preview', previewLoading: 'Loading preview…',
    previewUnavailable: 'Preview not available', previewGone: 'File no longer available',
    previewOpen: 'Open file',
    editImage: 'Edit',
    editorTitle: 'Edit image', editorClose: 'Close editor',
    editorRotateL: 'Rotate left', editorRotateR: 'Rotate right',
    editorFlipH: 'Flip horizontal', editorFlipV: 'Flip vertical',
    editorZoomIn: 'Zoom in', editorZoomOut: 'Zoom out', editorReset: 'Reset',
    editorBrightness: 'Brightness', editorContrast: 'Contrast',
    editorApply: 'Apply', editorCancel: 'Cancel',
    editorWorking: 'Loading image…', editorSaving: 'Saving…',
    editorLoadFail: 'Could not load this image for editing.',
    editorSaveOk: 'Saved. The shop will print the edited file.',
    editorSaveFail: 'Could not save to the shop - the print will use the original file.',
    editorTooBig: 'The edited image is too large to upload.',
    itemLine: '{pages} pg × {copies}', colourLabel: 'Colour', totalLabel: 'Total',
    approveBtn: 'Approve & Print', approveConfirm: 'Sure? Tap again',
    payAtCounter: 'Collect the payment at the counter first.',
    approving: 'Approving…', approveOk: 'Approved. The order is in the shop print queue.',
    approveFail: 'Could not approve. The order may already be printed.',
    lockedByOther: 'Already approved on another device. It will not print again.',
    pushBtn: 'Notifications', pushOn: 'Notifications ON', pushOff: 'Notifications',
    pushNotSetup: 'Notifications are not set up yet.', pushUnsupported: 'Notifications are not supported on this device.',
    pushDenied: 'Notification permission was not granted.', pushSaved: 'Notifications ON — new orders will alert you.',
    newOrderTitle: 'New print order', newOrderBody: 'Token {token} · ₹{price}',
    approveNotAllowed: 'This order can no longer be approved.', detailMissing: 'Order not found.',
    approvePendingNote: 'Approved - the order is in the shop print queue.', printedNote: 'Already printed.',
    shopMissingTitle: 'Shop not found',
    shopMissingText: 'No shop is linked to this account. Log in with the same email in the shop PC app and finish setup first.',
    sessionExpired: 'Session expired. Please log in again.',
    offlineBanner: 'No internet - showing the last loaded orders.',
    justNow: 'just now', minAgo: '{n} min ago', hrAgo: '{n} hr ago',
    footerNote: 'Owner PWA · print.arenaai.in/owner',
    loading: 'Loading…', retry: 'Retry', errGeneric: 'Something went wrong. Try again.',
  },
  hi: {
    pageTitle: 'PrintSmart Arena Owner - Shop dashboard',
    brandOwner: 'Owner',
    loginEyebrow: 'Owner dashboard',
    loginTitle: 'Apne shop ka control, phone se.',
    loginLead: 'Live orders dekho, print approve karo, aur aaj ka hisaab check karo.',
    emailLabel: 'Email', emailPh: 'shop@email.com',
    passwordLabel: 'Password', passwordPh: 'Password daalo',
    showPass: 'Password dikhao', hidePass: 'Password chhupao',
    loginBtn: 'Login karo',
    loginOr: 'ya',
    googleBtn: 'Google se continue karo',
    loginCardTitle: 'Shop login',
    loginHint: 'Wahi email/password jo shop PC app me use hota hai. Naya account pehle PC app me banao.',
    loginErrCred: 'Email ya password galat hai.',
    loginErrNet: 'Internet nahi hai. Connection check karke dobara try karo.',
    loginErrRate: 'Bahut zyada attempts. Ek minute ruk kar try karo.',
    loginErrOAuth: 'Google login poora nahi hua. Dobara try karo.',
    checkingSession: 'Login check ho raha hai…',
    logout: 'Logout',
    themeDark: 'Dark mode karo', themeLight: 'Light mode karo',
    summaryToday: 'Aaj ke orders', summaryCollected: 'Aaj ki kamai', summaryWaiting: 'Baaki orders',
    branchLabel: 'Branch',
    refresh: 'Refresh',
    connLive: 'Live', connOffline: 'Offline',
    ordersTitle: 'Live orders',
    ordersLoading: 'Orders load ho rahe hain…',
    ordersEmpty: 'Abhi koi order nahi hai.',
    ordersEmptyHint: 'Customer QR se file bhejega to order yahan turant dikhega.',
    ordersErrorTitle: 'Orders load nahi hue',
    ordersErrorText: 'Internet check karke dobara try karo.',
    filesCount: '{n} files', pagesCount: '{n} pages',
    ordersTab: 'Orders', khataTab: 'Khata',
    khataTitle: 'Customer Khata',
    khataNote: 'Read-only hisaab cloud orders se. Poora Khata (udhaar) shop PC par rehta hai.',
    khataEmpty: 'Abhi koi customer hisaab nahi hai.',
    khataOrders: '{n} orders', khataLast: 'Last {date}', khataReadOnly: 'Read only',
    khataTotalLabel: 'Total', khataCustomersLabel: 'Customers',
    statusUploading: 'Upload ho raha', statusPending: 'Ready', statusApproved: 'Printing',
    statusPrintFailed: 'Print fail', statusPrinted: 'Print hua', statusDone: 'Ho gaya', statusRejected: 'Mana kiya',
    detailBack: 'Wapas', detailTitle: 'Order detail', tokenLabel: 'Token',
    customerLabel: 'Customer', phoneLabel: 'Phone', timeLabel: 'Time',
    filesTitle: 'Files', noFiles: 'File list nahi mili.',
    previewTitle: 'File preview', previewLoading: 'Preview load ho raha hai…',
    previewUnavailable: 'Preview available nahi hai', previewGone: 'File ab available nahi hai',
    previewOpen: 'File kholo',
    editImage: 'Edit',
    editorTitle: 'Photo edit karo', editorClose: 'Editor band karo',
    editorRotateL: 'Left ghumaao', editorRotateR: 'Right ghumaao',
    editorFlipH: 'Horizontal palto', editorFlipV: 'Vertical palto',
    editorZoomIn: 'Zoom in', editorZoomOut: 'Zoom out', editorReset: 'Reset',
    editorBrightness: 'Brightness', editorContrast: 'Contrast',
    editorApply: 'Apply karo', editorCancel: 'Cancel',
    editorWorking: 'Image load ho rahi hai…', editorSaving: 'Save ho raha hai…',
    editorLoadFail: 'Ye image edit ke liye load nahi hui.',
    editorSaveOk: 'Save ho gaya. Shop edited file print karegi.',
    editorSaveFail: 'Shop me save nahi hua - print original file se hoga.',
    editorTooBig: 'Edited image upload ke liye bahut badi hai.',
    itemLine: '{pages} pg × {copies}', colourLabel: 'Colour', totalLabel: 'Total',
    approveBtn: 'Approve karo & Print', approveConfirm: 'Pakka? Dobara dabao',
    payAtCounter: 'Paisa pehle counter par lo.',
    approving: 'Approve ho raha hai…', approveOk: 'Approve ho gaya. Order shop ke print queue me chala gaya.',
    approveFail: 'Approve nahi hua. Order print ho chuka ho sakta hai.',
    lockedByOther: 'Ye order dusre device par approve ho chuka hai. Dobara print nahi hoga.',
    pushBtn: 'Notifications', pushOn: 'Notifications ON', pushOff: 'Notifications',
    pushNotSetup: 'Notifications abhi setup nahi hue hain.', pushUnsupported: 'Is device par notifications support nahi hai.',
    pushDenied: 'Notification ki permission nahi mili.', pushSaved: 'Notifications ON — naye order par alert aayega.',
    newOrderTitle: 'Naya print order', newOrderBody: 'Token {token} · ₹{price}',
    approveNotAllowed: 'Ye order ab approve nahi ho sakta.', detailMissing: 'Order nahi mila.',
    approvePendingNote: 'Approve ho chuka - order shop PC ke print queue me hai.', printedNote: 'Print ho chuka hai.',
    shopMissingTitle: 'Shop nahi mili',
    shopMissingText: 'Is account se koi shop linked nahi hai. Pehle shop PC app me isi email se login karke setup poora karo.',
    sessionExpired: 'Session khatam. Dobara login karo.',
    offlineBanner: 'Internet nahi hai - purane orders dikh rahe hain.',
    justNow: 'abhi', minAgo: '{n} min pehle', hrAgo: '{n} ghante pehle',
    footerNote: 'Owner PWA · print.arenaai.in/owner',
    loading: 'Load ho raha hai…', retry: 'Retry', errGeneric: 'Kuch gadbad hui. Dobara try karo.',
  },
  te: {
    pageTitle: 'PrintSmart Arena Owner - షాప్ డాష్‌బోర్డ్',
    brandOwner: 'యజమాని',
    loginEyebrow: 'ఓనర్ డాష్‌బోర్డ్',
    loginTitle: 'మీ షాప్ నియంత్రణ, ఫోన్ నుంచే.',
    loginLead: 'లైవ్ ఆర్డర్లు చూడండి, ప్రింట్ ఆమోదించండి, ఈరోజు లెక్క చెక్ చేయండి.',
    emailLabel: 'ఈమెయిల్', emailPh: 'shop@email.com',
    passwordLabel: 'పాస్‌వర్డ్', passwordPh: 'పాస్‌వర్డ్ రాయండి',
    showPass: 'పాస్‌వర్డ్ చూపించు', hidePass: 'పాస్‌వర్డ్ దాచు',
    loginBtn: 'లాగిన్',
    loginOr: 'లేదా',
    googleBtn: 'Google తో కొనసాగించు',
    loginCardTitle: 'షాప్ లాగిన్',
    loginHint: 'షాప్ PC యాప్‌లో వాడే ఈమెయిల్/పాస్‌వర్డ్‌నే వాడండి. కొత్త అకౌంట్ మొదట PC యాప్‌లో చేయండి.',
    loginErrCred: 'ఈమెయిల్ లేదా పాస్‌వర్డ్ తప్పు.',
    loginErrNet: 'ఇంటర్నెట్ లేదు. కనెక్షన్ చెక్ చేసి మళ్లీ ప్రయత్నించండి.',
    loginErrRate: 'చాలా ప్రయత్నాలు. ఒక నిమిషం ఆగి ప్రయత్నించండి.',
    loginErrOAuth: 'Google లాగిన్ పూర్తి కాలేదు. మళ్లీ ప్రయత్నించండి.',
    checkingSession: 'లాగిన్ చెక్ అవుతోంది…',
    logout: 'లాగ్ అవుట్',
    themeDark: 'డార్క్ మోడ్‌కు మార్చు', themeLight: 'లైట్ మోడ్‌కు మార్చు',
    summaryToday: 'ఈరోజు ఆర్డర్లు', summaryCollected: 'ఈరోజు ఆదాయం', summaryWaiting: 'మిగిలిన ఆర్డర్లు',
    branchLabel: 'బ్రాంచ్',
    refresh: 'రిఫ్రెష్',
    connLive: 'లైవ్', connOffline: 'ఆఫ్లైన్',
    ordersTitle: 'లైవ్ ఆర్డర్లు',
    ordersLoading: 'ఆర్డర్లు లోడ్ అవుతున్నాయి…',
    ordersEmpty: 'ఇప్పుడు ఆర్డర్లు లేవు.',
    ordersEmptyHint: 'కస్టమర్ QR నుంచి ఫైల్ పంపగానే ఆర్డర్ ఇక్కడ కనిపిస్తుంది.',
    ordersErrorTitle: 'ఆర్డర్లు లోడ్ కాలేదు',
    ordersErrorText: 'ఇంటర్నెట్ చెక్ చేసి మళ్లీ ప్రయత్నించండి.',
    filesCount: '{n} ఫైల్స్', pagesCount: '{n} పేజీలు',
    ordersTab: 'ఆర్డర్లు', khataTab: 'ఖాతా',
    khataTitle: 'కస్టమర్ ఖాతా',
    khataNote: 'క్లౌడ్ ఆర్డర్ల నుంచి చదవడానికి మాత్రమే లెక్క. పూర్తి ఖాతా (అప్పు) షాప్ PCలో ఉంటుంది.',
    khataEmpty: 'ఇప్పుడు కస్టమర్ లెక్క లేదు.',
    khataOrders: '{n} ఆర్డర్లు', khataLast: 'చివరిది {date}', khataReadOnly: 'చదవడానికి మాత్రమే',
    khataTotalLabel: 'మొత్తం', khataCustomersLabel: 'కస్టమర్లు',
    statusUploading: 'అప్‌లోడ్', statusPending: 'సిద్ధం', statusApproved: 'ప్రింటింగ్',
    statusPrintFailed: 'ప్రింట్ ఫెయిల్', statusPrinted: 'ప్రింట్ అయింది', statusDone: 'పూర్తయింది', statusRejected: 'తిరస్కరించారు',
    detailBack: 'వెనక్కి', detailTitle: 'ఆర్డర్ వివరాలు', tokenLabel: 'టోకెన్',
    customerLabel: 'కస్టమర్', phoneLabel: 'ఫోన్', timeLabel: 'సమయం',
    filesTitle: 'ఫైల్స్', noFiles: 'ఫైల్ లిస్ట్ అందుబాటులో లేదు.',
    previewTitle: 'ఫైల్ ప్రివ్యూ', previewLoading: 'ప్రివ్యూ లోడ్ అవుతోంది…',
    previewUnavailable: 'ప్రివ్యూ అందుబాటులో లేదు', previewGone: 'ఫైల్ ఇప్పుడు అందుబాటులో లేదు',
    previewOpen: 'ఫైల్ తెరవండి',
    editImage: 'మార్చు',
    editorTitle: 'ఫోటో మార్చండి', editorClose: 'ఎడిటర్ మూసివేయి',
    editorRotateL: 'ఎడమకు తిప్పు', editorRotateR: 'కుడికి తిప్పు',
    editorFlipH: 'అడ్డంగా తిప్పు', editorFlipV: 'నిలువుగా తిప్పు',
    editorZoomIn: 'జూమ్ ఇన్', editorZoomOut: 'జూమ్ అవుట్', editorReset: 'రీసెట్',
    editorBrightness: 'ప్రకాశం', editorContrast: 'కాంట్రాస్ట్',
    editorApply: 'వర్తించు', editorCancel: 'రద్దు',
    editorWorking: 'ఇమేజ్ లోడ్ అవుతోంది…', editorSaving: 'సేవ్ అవుతోంది…',
    editorLoadFail: 'ఈ ఇమేజ్ మార్చడానికి లోడ్ కాలేదు.',
    editorSaveOk: 'సేవ్ అయింది. షాప్ ఇప్పుడు మార్చిన ఫైల్ను ప్రింట్ చేస్తుంది.',
    editorSaveFail: 'షాప్కు సేవ్ కాలేదు - ప్రింట్ అసలు ఫైల్నే వాడుతుంది.',
    editorTooBig: 'మార్చిన ఇమేజ్ అప్లోడ్కు చాలా పెద్దది.',
    itemLine: '{pages} పేజీ × {copies}', colourLabel: 'కలర్', totalLabel: 'మొత్తం',
    approveBtn: 'ఆమోదించి ప్రింట్ చేయి', approveConfirm: 'ఖచ్చితమా? మళ్లీ నొక్కండి',
    payAtCounter: 'డబ్బు ముందు కౌంటర్‌లో తీసుకోండి.',
    approving: 'ఆమోదిస్తున్నాము…', approveOk: 'ఆమోదించబడింది. ఆర్డర్ షాప్ ప్రింట్ క్యూలో చేరింది.',
    approveFail: 'ఆమోదం కాలేదు. ఆర్డర్ ఇప్పటికే ప్రింట్ అయి ఉండవచ్చు.',
    lockedByOther: 'ఈ ఆర్డర్ మరొక పరికరంలో ఇప్పటికే ఆమోదించబడింది. మళ్లీ ప్రింట్ కాదు.',
    pushBtn: 'నోటిఫికేషన్‌లు', pushOn: 'నోటిఫికేషన్‌లు ON', pushOff: 'నోటిఫికేషన్‌లు',
    pushNotSetup: 'నోటిఫికేషన్‌లు ఇంకా సెటప్ కాలేదు.', pushUnsupported: 'ఈ పరికరంలో నోటిఫికేషన్‌లు మద్దతు లేదు.',
    pushDenied: 'నోటిఫికేషన్ అనుమతి ఇవ్వలేదు.', pushSaved: 'నోటిఫికేషన్‌లు ON — కొత్త ఆర్డర్‌కు అలర్ట్ వస్తుంది.',
    newOrderTitle: 'కొత్త ప్రింట్ ఆర్డర్', newOrderBody: 'టోకెన్ {token} · ₹{price}',
    approveNotAllowed: 'ఈ ఆర్డర్ ఇప్పుడు ఆమోదించలేము.', detailMissing: 'ఆర్డర్ కనబడలేదు.',
    approvePendingNote: 'ఆమోదించబడింది - ఆర్డర్ షాప్ ప్రింట్ క్యూలో ఉంది.', printedNote: 'ఇప్పటికే ప్రింట్ అయింది.',
    shopMissingTitle: 'షాప్ కనబడలేదు',
    shopMissingText: 'ఈ అకౌంట్‌కు షాప్ లింక్ లేదు. మొదట షాప్ PC యాప్‌లో ఇదే ఈమెయిల్‌తో లాగిన్ అయి సెటప్ పూర్తి చేయండి.',
    sessionExpired: 'సెషన్ ముగిసింది. మళ్లీ లాగిన్ చేయండి.',
    offlineBanner: 'ఇంటర్నెట్ లేదు - పాత ఆర్డర్లు చూపిస్తున్నాం.',
    justNow: 'ఇప్పుడే', minAgo: '{n} నిమి క్రితం', hrAgo: '{n} గంట క్రితం',
    footerNote: 'Owner PWA · print.arenaai.in/owner',
    loading: 'లోడ్ అవుతోంది…', retry: 'మళ్లీ ప్రయత్నించండి', errGeneric: 'ఏదో లోపం. మళ్లీ ప్రయత్నించండి.',
  },
};

function readSaved(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function saveValue(key, value) {
  try { localStorage.setItem(key, value); } catch {}
}
function dropValue(key) {
  try { localStorage.removeItem(key); } catch {}
}

let lang = (() => {
  const saved = readSaved(LANG_KEY);
  return saved && T[saved] ? saved : 'hi';
})();
const t = (k) => (T[lang] && T[lang][k]) || T.en[k] || k;
const fmt = (k, vars) => Object.entries(vars || {}).reduce((s, [key, val]) => s.split('{' + key + '}').join(String(val)), t(k));

function i18nParityCheck() {
  const base = Object.keys(T.en);
  const problems = {};
  for (const code of Object.keys(T)) {
    if (code === 'en') continue;
    const missing = base.filter((k) => !(k in T[code]));
    const extra = Object.keys(T[code]).filter((k) => !base.includes(k));
    if (missing.length || extra.length) problems[code] = { missing, extra };
  }
  if (Object.keys(problems).length) console.warn('[owner] i18n key parity:', problems);
  return problems;
}

// ---------------------------------------------------------------- helpers
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LOCALE = { en: 'en-IN', hi: 'hi-IN', te: 'te-IN' };
const locale = () => LOCALE[lang] || 'en-IN';

function fmtMoney(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return '₹' + v.toLocaleString('en-IN', Number.isInteger(v) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtToken(n) {
  return '#' + String(Math.max(0, parseInt(n, 10) || 0)).padStart(3, '0');
}
function relTime(iso) {
  const ts = Date.parse(iso || '');
  if (!Number.isFinite(ts)) return '';
  const diff = Math.max(0, Date.now() - ts) / 1000;
  if (diff < 60) return t('justNow');
  if (diff < 3600) return fmt('minAgo', { n: Math.floor(diff / 60) });
  if (diff < 86400) return fmt('hrAgo', { n: Math.floor(diff / 3600) });
  return new Date(ts).toLocaleDateString(locale(), { day: '2-digit', month: 'short' });
}
function fullTime(iso) {
  const ts = Date.parse(iso || '');
  if (!Number.isFinite(ts)) return '';
  return new Date(ts).toLocaleString(locale(), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function istToday() {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}
function statusLabel(status) { return t(STATUS_I18N[status] || 'statusPending'); }

// ---------------------------------------------------------------- theme
// Light is the default (same as the main site); only a saved "dark" switches it.
function applyTheme() {
  const saved = readSaved(THEME_KEY);
  const theme = saved === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#101010' : '#FFF8EE');
  const btn = $('themeBtn');
  btn.setAttribute('aria-label', theme === 'dark' ? t('themeLight') : t('themeDark'));
  btn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
}
function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  saveValue(THEME_KEY, next);
  applyTheme();
}

// ---------------------------------------------------------------- language
function applyLang() {
  document.documentElement.lang = lang;
  document.title = t('pageTitle');
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  document.querySelectorAll('.lang-pill').forEach((b) => b.classList.toggle('on', b.dataset.lang === lang));
  $('passToggle').setAttribute('aria-label', passVisible ? t('hidePass') : t('showPass'));
  setConn(state.online);
  applyTheme();
  if (state.orders.length) { renderSummary(); renderOrders(); renderKhata(); }
  if (state.view === 'detail' && state.detailId) renderDetail(true);
}
function setLang(next) {
  if (!T[next] || next === lang) return;
  lang = next;
  saveValue(LANG_KEY, lang);
  applyLang();
}

// ---------------------------------------------------------------- auth
// Session shape: { access_token, refresh_token, expires_at (unix seconds), user: {id,email} }
let session = (() => {
  try {
    const raw = readSaved(SESSION_KEY);
    const s = raw ? JSON.parse(raw) : null;
    return s && s.access_token ? s : null;
  } catch { return null; }
})();
let refreshing = null;

function saveSession(s) {
  session = s;
  saveValue(SESSION_KEY, JSON.stringify(s));
}
function clearSession() {
  session = null;
  dropValue(SESSION_KEY);
}

async function authFetch(path, { method = 'POST', body, token } = {}) {
  const headers = { apikey: SUPABASE_ANON_KEY };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  let res;
  try {
    res = await fetch(SUPABASE_URL + '/auth/v1' + path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    const e = new Error(t('loginErrNet'));
    e.network = true;
    throw e;
  }
  const text = await res.text();
  let data = null;
  if (text) { try { data = JSON.parse(text); } catch { data = text; } }
  if (!res.ok) {
    const msg = (data && (data.msg || data.message || data.error_description)) || 'HTTP ' + res.status;
    const e = new Error(msg);
    e.status = res.status;
    e.code = (data && (data.error_code || data.code)) || '';
    throw e;
  }
  return data;
}

async function signIn(email, password) {
  const data = await authFetch('/token?grant_type=password', { body: { email, password } });
  if (!data || !data.access_token) throw new Error(t('loginErrCred'));
  saveSession({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Math.floor(Date.now() / 1000) + (Number(data.expires_in) || 3600),
    user: { id: data.user && data.user.id, email: (data.user && data.user.email) || email },
  });
}

async function refreshSession() {
  if (!session || !session.refresh_token) {
    const e = new Error('No session');
    e.status = 401;
    throw e;
  }
  let data;
  try {
    data = await authFetch('/token?grant_type=refresh_token', { body: { refresh_token: session.refresh_token } });
  } catch (err) {
    // Supabase answers 400 invalid_grant for a dead refresh token - treat as logged out.
    if (err && (err.status === 400 || err.status === 401 || err.status === 403)) err.status = 401;
    throw err;
  }
  if (!data || !data.access_token) {
    const e = new Error('Refresh failed');
    e.status = 401;
    throw e;
  }
  saveSession({
    ...session,
    access_token: data.access_token,
    refresh_token: data.refresh_token || session.refresh_token,
    expires_at: Math.floor(Date.now() / 1000) + (Number(data.expires_in) || 3600),
  });
}

async function ensureFreshSession() {
  if (!session) {
    const e = new Error('No session');
    e.status = 401;
    throw e;
  }
  if (session.expires_at - 60 > Date.now() / 1000) return;
  if (!refreshing) refreshing = refreshSession().finally(() => { refreshing = null; });
  await refreshing;
}

// Google (Supabase OAuth, implicit flow) comes back as /owner/#access_token=...&refresh_token=...
// or /owner/#error=access_denied&error_description=... . Read it, store it exactly like the
// password login, then wipe the hash so a reload cannot replay a stale token.
function jwtPayload(token) {
  try {
    const part = String(token || '').split('.')[1];
    if (!part) return {};
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)));
  } catch { return {}; }
}

function consumeAuthHash() {
  const raw = String(location.hash || '');
  if (raw.length < 2) return '';
  const params = new URLSearchParams(raw.slice(1));
  const accessToken = params.get('access_token');
  const error = params.get('error') || params.get('error_code');
  if (!accessToken && !error) return ''; // some other #anchor - leave it alone
  try { history.replaceState(null, '', location.pathname + location.search); } catch { location.hash = ''; }
  if (!accessToken) return t('loginErrOAuth');
  const user = jwtPayload(accessToken);
  saveSession({
    access_token: accessToken,
    refresh_token: params.get('refresh_token') || '',
    expires_at: Number(params.get('expires_at')) ||
      (Math.floor(Date.now() / 1000) + (Number(params.get('expires_in')) || 3600)),
    user: { id: user.sub || '', email: user.email || '' },
  });
  return '';
}

// PostgREST request with automatic one-time token refresh on 401.
async function api(path, { method = 'GET', body, prefer, retry = true } = {}) {
  await ensureFreshSession();
  const headers = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: 'Bearer ' + session.access_token,
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (prefer) headers.Prefer = prefer;
  let res;
  try {
    res = await fetch(SUPABASE_URL + '/rest/v1/' + path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    const e = new Error(t('loginErrNet'));
    e.network = true;
    throw e;
  }
  if (res.status === 401 && retry) {
    await refreshSession();
    return api(path, { method, body, prefer, retry: false });
  }
  const text = await res.text();
  let data = null;
  if (text) { try { data = JSON.parse(text); } catch { data = text; } }
  if (!res.ok) {
    const e = new Error((data && data.message) || 'HTTP ' + res.status);
    e.status = res.status;
    e.code = (data && data.code) || '';
    throw e;
  }
  return data;
}

// ---------------------------------------------------------------- state
const state = {
  shop: null,
  branches: [],
  branchId: null,
  orders: [],
  detailId: null,
  detailSig: '',
  armed: false,
  armTimer: null,
  view: 'boot',
  loading: false,
  online: navigator.onLine,
  pollTimer: null,
  lastErrorAt: 0,
  seenOrderIds: new Set(),
  ordersSeeded: false,
};
let passVisible = false;

// ---------------------------------------------------------------- views
const VIEW_NAMES = ['boot', 'login', 'shopMissing', 'dash', 'khata', 'detail'];

function showView(name) {
  state.view = name;
  for (const v of VIEW_NAMES) {
    const el = $(v + 'View');
    if (el) el.classList.toggle('hidden', v !== name);
  }
  const tabbarOn = !!session && (name === 'dash' || name === 'khata');
  $('tabbar').classList.toggle('hidden', !tabbarOn);
  $('tabOrders').classList.toggle('on', name === 'dash');
  $('tabKhata').classList.toggle('on', name === 'khata');
  $('logoutBtn').classList.toggle('hidden', !session);
  window.scrollTo(0, 0);
}

function showLogin(message) {
  $('loginMsg').textContent = message || '';
  $('loginMsg').className = 'msg' + (message ? ' bad' : '');
  showView('login');
}

function toast(message, kind) {
  const el = $('toast');
  el.textContent = message;
  el.className = 'toast' + (kind ? ' ' + kind : '');
  el.classList.remove('hidden');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.add('hidden'), 3200);
}

// Connection chip in the orders header (real online/offline state, no fake data).
function setConn(on) {
  state.online = !!on;
  const chip = $('connChip');
  if (!chip) return;
  chip.classList.toggle('off', !on);
  const text = $('connText');
  if (text) text.textContent = on ? t('connLive') : t('connOffline');
}

// ---------------------------------------------------------------- data load
function ordersQuery() {
  const select = encodeURIComponent(
    'id,branch_id,token_no,token_date,customer_name,customer_phone,file_summary,file_count,total_price,status,created_at,updated_at,printed_at,finished_at,rejected_reason,file_deleted,' +
    'order_items(id,item_index,file_name,storage_path,mime,size_bytes,pages,copies,colour,item_price,printed,file_deleted)'
  );
  return 'orders?select=' + select +
    '&branch_id=eq.' + encodeURIComponent(state.branchId) +
    '&order=created_at.desc&limit=100';
}

async function openDashboard() {
  showView('boot');
  const [shops, branches] = await Promise.all([
    api('shops?select=id,name&order=created_at.asc&limit=1'),
    api('branches?select=id,name,shop_id&order=created_at.asc'),
  ]);
  if (!Array.isArray(shops) || !shops.length) {
    showView('shopMissing');
    return;
  }
  state.shop = shops[0];
  state.branches = (Array.isArray(branches) ? branches : []).filter((b) => b.shop_id === state.shop.id);
  const saved = readSaved(BRANCH_KEY);
  const hasSaved = saved && state.branches.some((b) => b.id === saved);
  state.branchId = hasSaved ? saved : (state.branches[0] ? state.branches[0].id : null);
  renderBranchChips();
  showView('dash');
  startPolling();
  await loadOrders();
  syncPushBtn();
}

async function loadOrders({ quiet = false } = {}) {
  if (!state.branchId || state.loading) return;
  state.loading = true;
  const refreshBtn = $('refreshBtn');
  if (!quiet) {
    $('ordersLoading').classList.remove('hidden');
    refreshBtn.classList.add('busy');
  }
  try {
    const rows = await api(ordersQuery());
    maybeNotifyNewOrders(rows);
    state.orders = Array.isArray(rows) ? rows : [];
    $('offlineBanner').classList.add('hidden');
    $('ordersError').classList.add('hidden');
    setConn(true);
    renderSummary();
    renderOrders();
    renderKhata();
    if (state.view === 'detail' && state.detailId) renderDetail();
  } catch (err) {
    if (err.status === 401) { onSessionExpired(); return; }
    const offline = err.network || !navigator.onLine;
    if (offline) $('offlineBanner').classList.remove('hidden');
    setConn(false);
    if (!state.orders.length) {
      $('ordersEmpty').classList.add('hidden');
      $('ordersError').classList.remove('hidden');
    } else if (Date.now() - state.lastErrorAt > 15000) {
      state.lastErrorAt = Date.now();
      toast(t('errGeneric'), 'bad');
    }
  } finally {
    state.loading = false;
    $('ordersLoading').classList.add('hidden');
    refreshBtn.classList.remove('busy');
  }
}

function onSessionExpired() {
  clearSession();
  stopPolling();
  previewCache.clear();
  showLogin(t('sessionExpired'));
}

// ---------------------------------------------------------------- rendering
function orderItems(o) {
  return (Array.isArray(o.order_items) ? o.order_items.slice() : [])
    .sort((a, b) => (Number(a.item_index) || 0) - (Number(b.item_index) || 0));
}
function orderPages(o) { return orderItems(o).reduce((s, it) => s + Math.max(1, Number(it.pages) || 1), 0); }
function sortOrders(list) {
  return list.slice().sort((a, b) => {
    const aa = ACTIVE_STATUSES.includes(a.status) ? 0 : 1;
    const bb = ACTIVE_STATUSES.includes(b.status) ? 0 : 1;
    if (aa !== bb) return aa - bb;
    return String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });
}

function renderSummary() {
  const today = istToday();
  const todays = state.orders.filter((o) => o.token_date === today);
  const collected = todays.filter((o) => o.status === 'Printed' || o.status === 'Done')
    .reduce((s, o) => s + (Number(o.total_price) || 0), 0);
  const waiting = state.orders.filter((o) => ACTIVE_STATUSES.includes(o.status)).length;
  $('sumToday').textContent = String(todays.length);
  $('sumCollected').textContent = fmtMoney(collected);
  $('sumWaiting').textContent = String(waiting);
}

function renderBranchChips() {
  const wrap = $('branchWrap');
  const chips = $('branchChips');
  if (state.branches.length < 2) { wrap.classList.add('hidden'); chips.innerHTML = ''; return; }
  wrap.classList.remove('hidden');
  chips.innerHTML = state.branches.map((b) =>
    `<button type="button" class="chip${b.id === state.branchId ? ' on' : ''}" data-branch="${esc(b.id)}">${esc(b.name)}</button>`
  ).join('');
}

function orderCard(o) {
  const pages = orderPages(o);
  const bits = [];
  if (o.file_summary) bits.push(esc(o.file_summary));
  if (o.file_count) bits.push(esc(fmt('filesCount', { n: o.file_count })));
  if (pages) bits.push(esc(fmt('pagesCount', { n: pages })));
  const active = ACTIVE_STATUSES.includes(o.status) ? ' active' : '';
  return `<button type="button" class="order-card${active} ${esc(o.status)}" data-order="${esc(o.id)}">
    <span class="order-token-wrap">
      <span class="order-token-label">${esc(t('tokenLabel'))}</span>
      <span class="order-token">${fmtToken(o.token_no)}</span>
    </span>
    <span class="order-main">
      <b>${esc(o.customer_name || 'Walk-in')}</b>
      <small>${bits.join(' · ')}</small>
    </span>
    <span class="order-side">
      <span class="badge ${esc(o.status)}">${esc(statusLabel(o.status))}</span>
      <b class="order-price">${fmtMoney(o.total_price)}</b>
      <small class="order-time">${esc(relTime(o.created_at))}</small>
    </span>
  </button>`;
}

function renderOrders() {
  const list = $('ordersList');
  const orders = sortOrders(state.orders);
  list.innerHTML = orders.map(orderCard).join('');
  $('ordersEmpty').classList.toggle('hidden', orders.length > 0);
}

function khataGroups() {
  const map = new Map();
  for (const o of state.orders) {
    if (o.status === 'Rejected') continue;
    const phone = String(o.customer_phone || '').trim();
    const name = String(o.customer_name || '').trim();
    if (!phone && (!name || /^walk-?in$/i.test(name))) continue;
    const key = phone || name.toLowerCase();
    const g = map.get(key) || { name: name || phone, phone, count: 0, total: 0, last: '' };
    g.count += 1;
    g.total += Number(o.total_price) || 0;
    if (!g.last || String(o.created_at) > g.last) g.last = String(o.created_at);
    map.set(key, g);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}

function renderKhata() {
  const rows = khataGroups();
  const total = rows.reduce((s, g) => s + g.total, 0);
  $('khataList').innerHTML = rows.map((g) => `<div class="khata-row">
    <span class="khata-avatar" aria-hidden="true">${esc((g.name || '?').trim().charAt(0).toUpperCase())}</span>
    <span class="khata-main">
      <b>${esc(g.name)}</b>
      <small>${g.phone ? esc(g.phone) + ' · ' : ''}${esc(fmt('khataOrders', { n: g.count }))} · ${esc(fmt('khataLast', { date: new Date(g.last).toLocaleDateString(locale(), { day: '2-digit', month: 'short' }) }))}</small>
    </span>
    <b class="khata-total">${fmtMoney(g.total)}</b>
  </div>`).join('');
  $('khataTotal').textContent = fmtMoney(total);
  $('khataCustomers').textContent = String(rows.length);
  $('khataSummary').classList.toggle('hidden', rows.length === 0);
  $('khataEmpty').classList.toggle('hidden', rows.length > 0);
}

function detailSig(o) {
  return [o.id, o.status, o.updated_at, o.total_price, o.file_deleted].join('|');
}

// ---------------------------------------------------------------- file preview
// Files live in the private print-files bucket. Storage RLS
// (print_files_owner_select) already lets the owner read their own shop's
// objects, so a signed URL made with the owner's token is enough - no new key.
const PREVIEW_TTL_SEC = 300;
const previewCache = new Map(); // storage_path -> { url, expiresAt (unix seconds) }
const previewBust = new Map(); // storage_path -> cache-bust timestamp after an image edit
let previewGen = 0;

function fmtBytes(n) {
  const v = Number(n) || 0;
  if (v <= 0) return '';
  if (v < 1024) return v + ' B';
  if (v < 1048576) return (v / 1024).toFixed(v < 10240 ? 1 : 0) + ' KB';
  return (v / 1048576).toFixed(1) + ' MB';
}

async function signStoragePath(storagePath, retry = true) {
  const cached = previewCache.get(storagePath);
  if (cached && cached.expiresAt - 30 > Date.now() / 1000) return cached;
  await ensureFreshSession();
  const objectPath = String(storagePath).split('/').map(encodeURIComponent).join('/');
  let res;
  try {
    res = await fetch(SUPABASE_URL + '/storage/v1/object/sign/print-files/' + objectPath, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: 'Bearer ' + session.access_token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expiresIn: PREVIEW_TTL_SEC }),
    });
  } catch {
    const e = new Error(t('loginErrNet'));
    e.network = true;
    throw e;
  }
  if (res.status === 401 && retry) {
    await refreshSession();
    return signStoragePath(storagePath, false);
  }
  const text = await res.text();
  let data = null;
  if (text) { try { data = JSON.parse(text); } catch { data = null; } }
  const signed = data && (data.signedURL || data.signedUrl);
  if (!res.ok || !signed) {
    const e = new Error((data && (data.message || data.error)) || 'HTTP ' + res.status);
    e.status = res.status;
    throw e;
  }
  let url = /^https?:/i.test(signed)
    ? signed
    : SUPABASE_URL + '/storage/v1' + (signed.charAt(0) === '/' ? signed : '/' + signed);
  // After an edit is saved over the same object path, bust the browser image cache.
  const bust = previewBust.get(storagePath);
  if (bust) url += (url.includes('?') ? '&' : '?') + 'v=' + bust;
  const entry = { url, expiresAt: Math.floor(Date.now() / 1000) + PREVIEW_TTL_SEC };
  previewCache.set(storagePath, entry);
  return entry;
}

const FILE_ICON = '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>';

function previewFallbackHtml(note) {
  return `<div class="preview-fallback">${FILE_ICON}<span>${esc(note)}</span></div>`;
}

function previewTile(it, order) {
  const path = String(it.storage_path || '');
  const name = it.file_name || '-';
  const size = fmtBytes(it.size_bytes);
  const gone = !path || !!it.file_deleted || !!order.file_deleted;
  const canEdit = !gone && /^image\//i.test(String(it.mime || ''));
  return `<figure class="preview-tile" data-preview="${gone ? '' : esc(path)}" data-mime="${esc(it.mime || '')}" data-name="${esc(name)}" data-item="${esc(it.id || '')}">
    <div class="preview-frame" data-preview-frame>
      ${gone
        ? previewFallbackHtml(t('previewGone'))
        : `<div class="preview-skel"><span class="spinner" aria-hidden="true"></span><small>${esc(t('previewLoading'))}</small></div>`}
    </div>
    <figcaption class="preview-cap"><b>${esc(name)}</b>${size ? `<small>${esc(size)}</small>` : ''}</figcaption>
    ${canEdit ? `<div class="preview-actions"><button type="button" class="edit-btn" data-edit="1">${EDIT_ICON}<span>${esc(t('editImage'))}</span></button></div>` : ''}
  </figure>`;
}

function previewMediaHtml(url, mime, name) {
  const safeUrl = esc(url);
  if (/^image\//i.test(mime)) {
    return `<a class="preview-media" href="${safeUrl}" target="_blank" rel="noopener"><img src="${safeUrl}" alt="${esc(name)}" loading="lazy"></a>`;
  }
  const isPdf = /pdf/i.test(mime) || /\.pdf$/i.test(name);
  if (isPdf && navigator.pdfViewerEnabled !== false) {
    return `<iframe class="preview-pdf" src="${safeUrl}#toolbar=0&navpanes=0&view=FitH" title="${esc(name)}" loading="lazy"></iframe>
      <a class="preview-open" href="${safeUrl}" target="_blank" rel="noopener">${esc(t('previewOpen'))}</a>`;
  }
  return `<div class="preview-fallback">${FILE_ICON}<span>${esc(t('previewUnavailable'))}</span>
    <a class="preview-open" href="${safeUrl}" target="_blank" rel="noopener">${esc(t('previewOpen'))}</a></div>`;
}

// Fill each preview tile after the detail HTML is in the DOM. A newer render
// bumps previewGen, so a slow signed URL can never paint over a newer view.
async function hydratePreviews() {
  const gen = ++previewGen;
  const tiles = Array.from($('detailBody').querySelectorAll('[data-preview]'));
  for (const tile of tiles) {
    const path = tile.dataset.preview || '';
    const frame = tile.querySelector('[data-preview-frame]');
    if (!path || !frame) continue;
    const name = tile.dataset.name || '';
    const mime = tile.dataset.mime || '';
    try {
      const { url } = await signStoragePath(path);
      if (gen !== previewGen) return;
      frame.innerHTML = previewMediaHtml(url, mime, name);
      const img = frame.querySelector('img');
      if (img) img.addEventListener('error', () => { frame.innerHTML = previewFallbackHtml(t('previewUnavailable')); }, { once: true });
    } catch (err) {
      if (gen !== previewGen) return;
      frame.innerHTML = previewFallbackHtml(err && err.network ? t('loginErrNet') : t('previewUnavailable'));
    }
  }
}

// ---------------------------------------------------------------- image editor
// Cropper.js 1.6.2 (MIT, ./vendor/) plus a small canvas brightness/contrast pass.
// Apply writes the edited image back over the same storage object: storage RLS
// (print_files_owner_insert/update in 001_p1_init.sql) and order_items_owner_all
// already let a signed-in owner do this. Price and status are never touched here.
const EDIT_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
const EDIT_MAX_EDGE = 4096; // A4 at 300 dpi is 3508 px - print quality is kept
const EDIT_MAX_BYTES = 25 * 1024 * 1024 - 1; // bucket limit from 001 (004 raises it to 100 MB)
let editor = null; // { path, itemId, mime, name, cropper, busy, returnEl }

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('read failed'));
    reader.readAsDataURL(blob);
  });
}

async function fetchImageBlob(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const blob = await res.blob();
  if (!/^image\//i.test(blob.type || '')) throw new Error('not an image');
  return blob;
}

function showEditorError(message) {
  const el = $('editorMsg');
  el.textContent = message;
  el.classList.remove('hidden');
}

function setEditorBusy(busy) {
  const btn = $('editorApplyBtn');
  btn.disabled = !!busy;
  const label = btn.querySelector('span');
  if (label) label.textContent = busy ? t('editorSaving') : t('editorApply');
}

function updateToneLabels() {
  $('editorBrightnessVal').textContent = ($('editorBrightness').value || '100') + '%';
  $('editorContrastVal').textContent = ($('editorContrast').value || '100') + '%';
}

function previewTone() {
  updateToneLabels();
  const b = Number($('editorBrightness').value) || 100;
  const c = Number($('editorContrast').value) || 100;
  const container = $('editorStage').querySelector('.cropper-container');
  if (container) container.style.filter = b === 100 && c === 100 ? '' : `brightness(${b}%) contrast(${c}%)`;
}

function showEditorImage(dataUrl, mine) {
  const stage = $('editorStage');
  stage.innerHTML = '';
  const img = document.createElement('img');
  img.alt = '';
  stage.appendChild(img);
  img.onload = () => {
    if (editor !== mine) return; // a newer editor session took over
    if (typeof Cropper === 'undefined') { showEditorError(t('editorLoadFail')); return; }
    mine.cropper = new Cropper(img, {
      viewMode: 1,
      dragMode: 'move',
      autoCropArea: 0.9,
      background: false,
      checkOrientation: true,
      responsive: true,
      toggleDragModeOnDblclick: false,
    });
    previewTone();
  };
  img.onerror = () => { if (editor === mine) showEditorError(t('editorLoadFail')); };
  img.src = dataUrl;
}

async function openEditor(tile) {
  const path = tile.dataset.preview || '';
  const mime = tile.dataset.mime || '';
  if (!path || !/^image\//i.test(mime)) return;
  closeEditor();
  editor = {
    path,
    itemId: tile.dataset.item || '',
    mime,
    name: tile.dataset.name || '',
    cropper: null,
    busy: false,
    returnEl: document.activeElement,
  };
  const mine = editor;
  $('editorFileName').textContent = mine.name;
  $('editorMsg').textContent = '';
  $('editorMsg').classList.add('hidden');
  $('editorBrightness').value = '100';
  $('editorContrast').value = '100';
  updateToneLabels();
  $('editorStage').innerHTML = `<div class="preview-skel"><span class="spinner" aria-hidden="true"></span><small>${esc(t('editorWorking'))}</small></div>`;
  $('editorSheet').classList.remove('hidden');
  document.body.classList.add('editor-open');
  $('editorClose').focus();
  try {
    const { url } = await signStoragePath(path);
    const dataUrl = await blobToDataUrl(await fetchImageBlob(url));
    if (editor !== mine) return;
    showEditorImage(dataUrl, mine);
  } catch (err) {
    if (editor !== mine) return;
    previewCache.delete(path); // next open re-signs
    showEditorError(err && err.network ? t('loginErrNet') : t('editorLoadFail'));
  }
}

function closeEditor() {
  const st = editor;
  editor = null;
  if (st && st.cropper) { try { st.cropper.destroy(); } catch {} }
  $('editorStage').innerHTML = '';
  $('editorSheet').classList.add('hidden');
  document.body.classList.remove('editor-open');
  if (st && st.returnEl && document.contains(st.returnEl)) {
    try { st.returnEl.focus(); } catch {}
  }
}

function editorAction(act) {
  const st = editor;
  if (!st || !st.cropper) return;
  const c = st.cropper;
  const d = c.getData();
  if (act === 'rotateL') c.rotate(-90);
  else if (act === 'rotateR') c.rotate(90);
  else if (act === 'flipH') c.scaleX(d.scaleX === -1 ? 1 : -1);
  else if (act === 'flipV') c.scaleY(d.scaleY === -1 ? 1 : -1);
  else if (act === 'zoomIn') c.zoom(0.1);
  else if (act === 'zoomOut') c.zoom(-0.1);
  else if (act === 'reset') {
    c.reset();
    $('editorBrightness').value = '100';
    $('editorContrast').value = '100';
    previewTone();
  }
}

function canvasBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), type, quality));
}

// Same tone maths as site/s/app.js: brightness as an offset, contrast around mid-grey.
function applyTonePixels(canvas, brightness, contrast) {
  if (brightness === 100 && contrast === 100) return;
  const ctx = canvas.getContext('2d');
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  const bOff = (brightness - 100) * 2.55;
  const cFac = contrast / 100;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = Math.max(0, Math.min(255, (d[i] - 128) * cFac + 128 + bOff));
    d[i + 1] = Math.max(0, Math.min(255, (d[i + 1] - 128) * cFac + 128 + bOff));
    d[i + 2] = Math.max(0, Math.min(255, (d[i + 2] - 128) * cFac + 128 + bOff));
  }
  ctx.putImageData(img, 0, 0);
}

async function exportEditedBlob(canvas, srcMime, maxBytes) {
  const preferPng = /png|gif|webp/i.test(srcMime || '');
  let blob = await canvasBlob(canvas, preferPng ? 'image/png' : 'image/jpeg', 0.92);
  if (blob && blob.size <= maxBytes) return blob;
  const flat = document.createElement('canvas');
  flat.width = canvas.width;
  flat.height = canvas.height;
  const fctx = flat.getContext('2d');
  fctx.fillStyle = '#ffffff';
  fctx.fillRect(0, 0, flat.width, flat.height);
  fctx.drawImage(canvas, 0, 0);
  let q = 0.9;
  blob = await canvasBlob(flat, 'image/jpeg', q);
  while (blob && blob.size > maxBytes && q > 0.6) {
    q -= 0.1;
    blob = await canvasBlob(flat, 'image/jpeg', q);
  }
  let current = flat;
  let guard = 0;
  while (blob && blob.size > maxBytes && guard < 3) {
    guard += 1;
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(current.width * 0.75));
    small.height = Math.max(1, Math.round(current.height * 0.75));
    small.getContext('2d').drawImage(current, 0, 0, small.width, small.height);
    current = small;
    blob = await canvasBlob(current, 'image/jpeg', 0.85);
  }
  return blob;
}

// Overwrite the same object. Storage RLS allows the owner UPDATE on their shop
// folder, so x-upsert replaces the file the shop prints - no new migration.
async function uploadEditedObject(storagePath, blob, retry = true) {
  await ensureFreshSession();
  const objectPath = String(storagePath).split('/').map(encodeURIComponent).join('/');
  let res;
  try {
    res = await fetch(SUPABASE_URL + '/storage/v1/object/print-files/' + objectPath, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: 'Bearer ' + session.access_token,
        'Content-Type': blob.type || 'application/octet-stream',
        'x-upsert': 'true',
      },
      body: blob,
    });
  } catch {
    const e = new Error(t('loginErrNet'));
    e.network = true;
    throw e;
  }
  if (res.status === 401 && retry) {
    await refreshSession();
    return uploadEditedObject(storagePath, blob, false);
  }
  const text = await res.text();
  let data = null;
  if (text) { try { data = JSON.parse(text); } catch { data = text; } }
  if (!res.ok) {
    const e = new Error((data && (data.message || data.error)) || 'HTTP ' + res.status);
    e.status = res.status;
    throw e;
  }
  return data;
}

// Keep order_items honest about the bytes now in storage. Only size/mime are
// patched - never item_price, pages, copies, colour or the order status.
async function patchOrderItem(itemId, blob, oldMime) {
  if (!itemId) return null;
  const body = { size_bytes: blob.size };
  if (blob.type && blob.type !== oldMime) body.mime = blob.type;
  const rows = await api('order_items?id=eq.' + encodeURIComponent(itemId) + '&select=id,storage_path,size_bytes,mime', {
    method: 'PATCH',
    body,
    prefer: 'return=representation',
  });
  if (!Array.isArray(rows) || !rows.length) throw new Error('order item not updated');
  return rows[0];
}

async function applyEditor() {
  const st = editor;
  if (!st || !st.cropper || st.busy) return;
  st.busy = true;
  setEditorBusy(true);
  try {
    const canvas = st.cropper.getCroppedCanvas({
      maxWidth: EDIT_MAX_EDGE, maxHeight: EDIT_MAX_EDGE,
      imageSmoothingEnabled: true, imageSmoothingQuality: 'high',
    });
    if (!canvas || !canvas.width || !canvas.height) throw new Error('empty canvas');
    applyTonePixels(canvas, Number($('editorBrightness').value) || 100, Number($('editorContrast').value) || 100);
    const blob = await exportEditedBlob(canvas, st.mime, EDIT_MAX_BYTES);
    if (!blob) throw new Error('no blob');
    if (blob.size > EDIT_MAX_BYTES) { showEditorError(t('editorTooBig')); return; }
    await uploadEditedObject(st.path, blob);
    // The print file is already replaced at this point; size metadata is cosmetic,
    // so only a lost session turns a failed PATCH into a failure.
    try {
      await patchOrderItem(st.itemId, blob, st.mime);
    } catch (err) {
      if (err && err.status === 401) throw err;
    }
    for (const o of state.orders) {
      for (const it of orderItems(o)) {
        if (st.itemId && it.id === st.itemId) {
          it.size_bytes = blob.size;
          if (blob.type) it.mime = blob.type;
        }
      }
    }
    previewCache.delete(st.path);
    previewBust.set(st.path, Date.now());
    toast(t('editorSaveOk'), 'good');
    closeEditor();
    renderDetail(true);
  } catch (err) {
    if (err && err.status === 401) { closeEditor(); onSessionExpired(); return; }
    // Nothing was faked: the original file stays what the shop prints.
    showEditorError(err && err.network ? t('loginErrNet') : t('editorSaveFail'));
  } finally {
    st.busy = false;
    setEditorBusy(false);
  }
}

function renderDetail(force) {
  const o = state.orders.find((x) => x.id === state.detailId);
  const body = $('detailBody');
  if (!o) {
    body.innerHTML = `<div class="card state-card"><b>${esc(t('detailMissing'))}</b></div>`;
    return;
  }
  const sig = detailSig(o);
  if (!force && sig === state.detailSig) return;
  state.detailSig = sig;

  const items = orderItems(o);
  const canApprove = APPROVABLE_STATUSES.includes(o.status);
  const armed = state.armed;
  const itemsHtml = items.length
    ? `<ul class="item-list">${items.map((it) => `<li>
        <span class="item-name">${esc(it.file_name || '-')}</span>
        <span class="item-meta">${esc(fmt('itemLine', { pages: Math.max(1, Number(it.pages) || 1), copies: Math.max(1, Number(it.copies) || 1) }))} · ${it.colour === 'Colour' ? esc(t('colourLabel')) : 'B/W'}</span>
        <b>${fmtMoney(it.item_price)}</b>
      </li>`).join('')}</ul>`
    : `<p class="hint">${esc(t('noFiles'))}</p>`;
  const previewsHtml = items.length
    ? `<h3 class="detail-files-title">${esc(t('previewTitle'))}</h3>
       <div class="preview-grid">${items.map((it) => previewTile(it, o)).join('')}</div>`
    : '';

  const noteFor = (status) =>
    status === 'Approved' ? t('approvePendingNote')
      : (status === 'Printed' || status === 'Done') ? t('printedNote')
        : t('approveNotAllowed');
  const noteOk = ['Approved', 'Printed', 'Done'].includes(o.status);

  body.innerHTML = `<div class="card detail-card">
    <div class="detail-top">
      <div class="detail-token-wrap"><small>${esc(t('tokenLabel'))}</small><span class="detail-token">${fmtToken(o.token_no)}</span></div>
      <span class="badge ${esc(o.status)}">${esc(statusLabel(o.status))}</span>
    </div>
    <div class="detail-price">${fmtMoney(o.total_price)}</div>
    <dl class="detail-meta">
      <div><dt>${esc(t('customerLabel'))}</dt><dd>${esc(o.customer_name || 'Walk-in')}</dd></div>
      ${o.customer_phone ? `<div><dt>${esc(t('phoneLabel'))}</dt><dd>${esc(o.customer_phone)}</dd></div>` : ''}
      <div><dt>${esc(t('timeLabel'))}</dt><dd>${esc(fullTime(o.created_at))}</dd></div>
    </dl>
    <h3 class="detail-files-title">${esc(t('filesTitle'))}</h3>
    ${itemsHtml}
    ${previewsHtml}
  </div>
  ${canApprove
    ? `<div class="approve-bar"><button id="approveBtn" class="approve-btn${armed ? ' armed' : ''}" type="button" data-action="approve">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
        <span>${esc(armed ? t('approveConfirm') : t('approveBtn'))}</span>
      </button>
      <p class="approve-sub">${esc(t('payAtCounter'))}</p></div>`
    : `<p class="approve-note${noteOk ? ' ok' : ''}">${esc(noteFor(o.status))}</p>`}`;
  hydratePreviews();
}

// ---------------------------------------------------------------- device lock + push
function getDeviceId() {
  try {
    let id = localStorage.getItem(DEVICE_KEY) || '';
    if (!id) {
      id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'dev-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch { return 'owner-device'; }
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function base64UrlEncode(buf) {
  const bytes = new Uint8Array(buf || []);
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function syncPushBtn() {
  const btn = $('pushBtn');
  if (!btn) return;
  try {
    if ('serviceWorker' in navigator && 'PushManager' in window) {
      const reg = await navigator.serviceWorker.ready;
      const sub = reg.pushManager ? await reg.pushManager.getSubscription() : null;
      btn.textContent = sub ? t('pushOn') : t('pushOff');
      btn.classList.toggle('on', !!sub);
      return;
    }
  } catch { /* fall through */ }
  btn.textContent = t('pushBtn');
}

async function togglePushNotifications() {
  const btn = $('pushBtn');
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    toast(t('pushUnsupported'), 'bad'); return;
  }
  if (!PUSH_VAPID_PUBLIC_KEY) { toast(t('pushNotSetup'), 'bad'); return; }
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast(t('pushDenied'), 'bad'); return; }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(PUSH_VAPID_PUBLIC_KEY),
      });
    }
    if (!state.shop || !state.branchId) { toast(t('pushSaved'), 'good'); return; }
    try {
      await api('push_subscriptions', {
        method: 'POST',
        prefer: 'return=minimal',
        body: {
          shop_id: state.shop.id,
          branch_id: state.branchId,
          role: 'owner',
          endpoint: sub.endpoint,
          p256dh: base64UrlEncode(sub.getKey('p256dh')),
          auth: base64UrlEncode(sub.getKey('auth')),
        },
      });
    } catch (err) {
      // 409 = this endpoint/target already stored (unique index) — already ON.
      if (!err || err.status !== 409) throw err;
    }
    toast(t('pushSaved'), 'good');
  } catch (err) {
    if (err && err.status === 401) { onSessionExpired(); return; }
    toast(t('pushNotSetup'), 'bad');
  }
  syncPushBtn();
}

function maybeNotifyNewOrders(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const fresh = list.filter((o) => o && o.id && o.status === 'Pending' && state.ordersSeeded && !state.seenOrderIds.has(o.id));
  list.forEach((o) => { if (o && o.id) state.seenOrderIds.add(o.id); });
  state.ordersSeeded = true;
  if (!fresh.length) return;
  try {
    if (document.visibilityState !== 'visible' && 'Notification' in window && Notification.permission === 'granted') {
      const o = fresh[0];
      new Notification(t('newOrderTitle'), {
        body: fmt('newOrderBody', { token: String(o.token_no || ''), price: fmtMoney(o.total_price) }),
        icon: '/owner/icon-192.png',
      });
    }
  } catch { /* in-page notification is best-effort only */ }
}

// ---------------------------------------------------------------- approve
function clickApprove() {
  if (!state.detailId) return;
  if (!state.armed) {
    state.armed = true;
    renderDetail(true);
    clearTimeout(state.armTimer);
    state.armTimer = setTimeout(() => { state.armed = false; renderDetail(true); }, 4000);
    return;
  }
  clearTimeout(state.armTimer);
  state.armed = false;
  approveOrder(state.detailId);
}

async function approveOrder(id) {
  const o = state.orders.find((x) => x.id === id);
  if (!o || !APPROVABLE_STATUSES.includes(o.status)) { toast(t('approveNotAllowed'), 'bad'); return; }
  const btn = $('approveBtn');
  if (btn) {
    btn.disabled = true;
    const label = btn.querySelector('span');
    if (label) label.textContent = t('approving');
  }
  try {
    // Cross-device lock FIRST (migration 005): atomic claim so a second
    // phone/counter can never approve (and print) the same job twice.
    const claim = await api('rpc/claim_order_lock', {
      method: 'POST',
      body: { p_order_id: id, p_device_id: getDeviceId() },
    });
    if (!claim || claim.ok !== true) {
      toast(t('lockedByOther'), 'bad');
      return;
    }
    const rows = await api(
      'orders?id=eq.' + encodeURIComponent(id) + '&status=in.(Pending,PrintFailed)&select=id,status',
      { method: 'PATCH', body: { status: 'Approved' }, prefer: 'return=representation' }
    );
    if (Array.isArray(rows) && rows.length) {
      o.status = 'Approved';
      toast(t('approveOk'), 'good');
    } else {
      toast(t('approveFail'), 'bad');
    }
  } catch (err) {
    if (err.status === 401) { onSessionExpired(); return; }
    toast(t('approveFail'), 'bad');
  } finally {
    renderSummary();
    renderOrders();
    renderDetail(true);
    loadOrders({ quiet: true });
  }
}

// ---------------------------------------------------------------- polling
function startPolling() {
  stopPolling();
  state.pollTimer = setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    if (!session || !state.branchId) return;
    if (state.view !== 'dash' && state.view !== 'khata' && state.view !== 'detail') return;
    loadOrders({ quiet: true });
  }, POLL_MS);
}
function stopPolling() {
  if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
}

// ---------------------------------------------------------------- login / logout
function startGoogleLogin() {
  const msg = $('loginMsg');
  if (!navigator.onLine) {
    msg.textContent = t('loginErrNet');
    msg.className = 'msg bad';
    return;
  }
  msg.textContent = '';
  msg.className = 'msg';
  const redirect = encodeURIComponent(location.origin + '/owner/');
  location.assign(`${SUPABASE_URL}/auth/v1/authorize?provider=google&redirect_to=${redirect}`);
}

async function handleLogin(ev) {
  ev.preventDefault();
  const email = $('email').value.trim();
  const password = $('password').value;
  const btn = $('loginBtn');
  const msg = $('loginMsg');
  if (!email || !password) { msg.textContent = t('loginErrCred'); msg.className = 'msg bad'; return; }
  btn.disabled = true;
  msg.textContent = t('loading');
  msg.className = 'msg';
  try {
    await signIn(email, password);
    $('password').value = '';
    await openDashboard();
  } catch (err) {
    const key = err.code === 'invalid_credentials' ? 'loginErrCred'
      : (err.code === 'over_request_rate_limit' || err.code === 'over_email_send_rate_limit' || err.status === 429) ? 'loginErrRate'
      : err.network ? 'loginErrNet' : '';
    msg.textContent = key ? t(key) : (err.message || t('errGeneric'));
    msg.className = 'msg bad';
  } finally {
    btn.disabled = false;
  }
}

async function handleLogout() {
  const token = session && session.access_token;
  clearSession();
  stopPolling();
  previewCache.clear();
  state.orders = [];
  state.shop = null;
  state.branches = [];
  state.branchId = null;
  state.detailId = null;
  if (token) {
    authFetch('/logout', { token }).catch(() => {});
  }
  showLogin('');
}

// ---------------------------------------------------------------- wiring
function wireEvents() {
  $('loginForm').addEventListener('submit', handleLogin);
  $('googleBtn').addEventListener('click', startGoogleLogin);
  $('passToggle').addEventListener('click', () => {
    passVisible = !passVisible;
    $('password').type = passVisible ? 'text' : 'password';
    $('passToggle').setAttribute('aria-pressed', passVisible ? 'true' : 'false');
    $('passToggle').setAttribute('aria-label', passVisible ? t('hidePass') : t('showPass'));
    $('passToggle').classList.toggle('on', passVisible);
  });
  document.querySelectorAll('.lang-pill').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
  $('themeBtn').addEventListener('click', toggleTheme);
  $('logoutBtn').addEventListener('click', handleLogout);
  $('refreshBtn').addEventListener('click', () => loadOrders());
  if ($('pushBtn')) $('pushBtn').addEventListener('click', togglePushNotifications);
  $('ordersRetryBtn').addEventListener('click', () => { $('ordersError').classList.add('hidden'); loadOrders(); });
  $('retryShopBtn').addEventListener('click', () => { openDashboard().catch(() => showView('shopMissing')); });
  $('ordersList').addEventListener('click', (ev) => {
    const card = ev.target.closest('[data-order]');
    if (!card) return;
    state.detailId = card.dataset.order;
    state.armed = false;
    state.detailSig = '';
    renderDetail();
    showView('detail');
  });
  $('branchChips').addEventListener('click', (ev) => {
    const chip = ev.target.closest('[data-branch]');
    if (!chip || chip.dataset.branch === state.branchId) return;
    state.branchId = chip.dataset.branch;
    saveValue(BRANCH_KEY, state.branchId);
    renderBranchChips();
    loadOrders();
  });
  $('backBtn').addEventListener('click', () => { state.armed = false; showView('dash'); });
  $('detailBody').addEventListener('click', (ev) => {
    if (ev.target.closest('[data-action="approve"]')) { clickApprove(); return; }
    const editBtn = ev.target.closest('[data-edit]');
    if (editBtn) {
      const tile = editBtn.closest('[data-preview]');
      if (tile) openEditor(tile);
    }
  });
  $('editorSheet').addEventListener('click', (ev) => {
    if (ev.target.closest('[data-editor-close]')) { closeEditor(); return; }
    const tool = ev.target.closest('[data-act]');
    if (tool) editorAction(tool.dataset.act);
  });
  $('editorApplyBtn').addEventListener('click', applyEditor);
  $('editorBrightness').addEventListener('input', previewTone);
  $('editorContrast').addEventListener('input', previewTone);
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && editor) closeEditor();
  });
  $('tabOrders').addEventListener('click', () => showView('dash'));
  $('tabKhata').addEventListener('click', () => showView('khata'));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && session && state.branchId) loadOrders({ quiet: true });
  });
  window.addEventListener('online', () => { setConn(true); $('offlineBanner').classList.add('hidden'); if (session) loadOrders({ quiet: true }); });
  window.addEventListener('offline', () => { setConn(false); if (session) $('offlineBanner').classList.remove('hidden'); });
  window.addEventListener('beforeunload', () => clearTimeout(state.armTimer));
}

// ---------------------------------------------------------------- PWA
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// ---------------------------------------------------------------- init
async function init() {
  i18nParityCheck();
  applyLang();
  applyTheme();
  wireEvents();
  registerSW();
  // A Google login redirect lands here with the session in the hash - store it
  // before deciding between the login screen and the dashboard.
  const oauthMsg = consumeAuthHash();
  if (oauthMsg) { showLogin(oauthMsg); return; }
  if (!navigator.onLine && session) $('offlineBanner').classList.remove('hidden');
  if (session) {
    try {
      await ensureFreshSession();
      await openDashboard();
    } catch (err) {
      // Only a rejected token ends the session; a network error keeps it for the next try.
      if (err && err.status === 401) clearSession();
      stopPolling();
      showLogin(err && err.status === 401 ? t('sessionExpired') : (err.message || t('loginErrNet')));
    }
  } else {
    showLogin('');
  }
}

document.addEventListener('DOMContentLoaded', init);
