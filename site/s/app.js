// PrintSmart Arena — Cloud Branch Customer Upload Page (P3: EN/HI/TE, Voice Guide, Scan Boost)
'use strict';

const SUPABASE_URL = 'https://mehvmxjpwxhechmcqixu.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1laHZteGpwd3hoZWNobWNxaXh1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyNjQxNDMsImV4cCI6MjExMjg0MDE0M30.QuX-xKqGcwNWq7Ran_B09c8bFsvEA1ERwFA36HYEck0';

const $ = (id) => document.getElementById(id);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const THEMES = ['violet', 'blue', 'green', 'orange', 'pink'];
const ALLOWED_EXT = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'ppt', 'pptx', 'doc', 'docx'];
const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'];
const OFFICE_EXT = ['ppt', 'pptx', 'doc', 'docx'];
const MAX_FILE_BYTES = 100 * 1024 * 1024;
const LARGE_PDF_PREVIEW_MAX = 25 * 1024 * 1024;
const MAX_FILES = 20;
const MAX_ATTEMPTS = 4;
const STALL_MS = 45000;
const LANG_STORE_KEY = 'psa_lang';

const T = {
  hi: {
    pageTitle: 'PrintSmart Arena — File bhejo, print karwao',
    loadingShop: 'Shop load ho rahi hai…', sendTitle: 'File bhejo', yourName: 'Aapka naam', namePh: 'Naam',
    phone: 'Phone (optional)', phonePh: 'Sirf order ke liye', file: 'Files (PDF / PPT / Word / Photo)',
    fileHint: 'PDF, PPT/PPTX, DOC/DOCX, Photos · Cloud max 100 MB (Shop Wi-Fi: 1 GB)', copies: 'Copies', pages: 'Pages',
    pagesHint: 'PPT/Word me kitne page hain? Pata na ho to 1 rakho — counter par check ho jayega.',
    officeNote: 'Tip: PPT/Word file ko PDF bana kar bhejna best hota hai.',
    bw: 'B/W', colour: 'Colour', rateFmt: 'B/W ₹{bw}/page · Colour ₹{colour}/page',
    price: 'Total Price', priceHint: 'Final price counter par confirm hoga.',
    send: 'Send to shop →', sending: 'Bhej rahe hain…', confirming: 'Order confirm ho raha hai…',
    uploadingFile: 'Upload {cur}/{tot} ({pct}%){suffix}', slowRetry: ' — slow network retry...',
    privacy: 'Print ke baad file delete ho jayegi. Phone number private rahega.',
    newOrder: 'Naya order', refresh: 'Status check karo', retry: 'Retry', backToForm: 'Wapas jao',
    footer: 'Payment counter par', chooseFile: 'Tap karke files chuno (1 ya zyada)', addMoreFiles: '+ Aur file jodo',
    badLinkTitle: 'Shop link galat hai', badLinkText: 'Counter par laga QR code dobara scan karo.',
    shopNotFoundTitle: 'Shop nahi mili', shopNotFoundText: 'Ye QR link valid nahi hai ya branch band hai.',
    netDropTitle: 'Internet ruk gaya', netDropLoad: 'Shop load nahi hui. Internet check karke Retry dabao.',
    netDropUpload: 'Network drop ho gaya. Retry dabao — bachi files wahin se shuru hongi.',
    pollOffline: 'Network kamzor hai — status check ho raha hai…', sent: 'Order shop tak pahunch gaya!',
    pendingText: 'Shop ne order liya. Paisa counter par do, print ke baad file le lo.',
    approvedText: 'Print ho raha hai… thoda ruko.', printedText: 'Print ho gaya! Counter se copy le lo.',
    failedText: 'Printer me dikkat aayi. Shop wale ko dikhao.', rejectedText: 'Order cancel hua. Naya order banao.',
    needFile: 'Kam se kam ek file chuno.', badSize: 'File 100 MB Cloud limit se badi hai — shop Wi-Fi connect karke counter QR scan karein.',
    tooManyFiles: 'Ek baar me max 20 files bhej sakte ho.', badType: 'Sirf PDF, PPT/PPTX, DOC/DOCX, ya Photo bhejo.',
    badName: 'Apna naam likho.', failed: 'Kuch gadbad hui. Dobara try karo.',
    errTooBig: 'File {size} hai (Cloud limit {limit}). Badi file ke liye shop Wi-Fi se connect hokar counter QR scan karein (1 GB tak).', errType: 'Sirf PDF, PPT/PPTX, DOC/DOCX ya Photo file bhejo.',
    tooBigCloudWifi: 'File {size} hai (Cloud / 4G limit {limit}). Badi file print karne ke liye shop Wi-Fi se connect hokar counter QR scan karein.',
    cancelUpload: 'Cancel', uploadCancelled: 'Upload cancel kar diya.', uploadSpeedFmt: '{done} / {total} · {speed} MB/s',
    duplicateBlocked: 'Order pehle hi bheja ja chuka hai.',
    errTrial: 'Abhi online upload band hai — counter par contact karo.',
    errRate: 'Bahut zyada uploads. 1 minute ruk kar try karo.', token: 'Token', upiPay: 'UPI se paisa bhejo', totalLabel: 'Kul bill',
    readingPdf: 'PDF padh rahe hain…', badPdf: 'PDF kharab ya password-locked hai — sahi PDF chuno',
  pdfLibFailed: 'PDF check load nahi hua - page refresh karke dobara try karo',
    fixErrors: 'Pehle galat PDF hatao ya page range theek karo.', waitPdf: 'PDF pages count ho rahe hain, ek second ruko.',
    previewShow: 'Preview', previewHide: 'Hide', pageRange: 'Page range', allPages: 'All',
    customRangePh: 'All (e.g. 1-5, 8)', badRange: 'Page range galat hai (e.g. 1-5, 8)',
    sides: 'Sides', oneSide: '1-Side', twoSide: '2-Side (Duplex)', perSheet: 'Per sheet', a4Fit: 'A4 Fit', noA4Fit: 'No A4 Fit',
    pgUnit: 'pg', sideUnit: 'sides', sheetUnit: 'sheets', duplexTag: 'duplex', filesLabel: 'files',
    cleanScan: 'Clean Doc / ID Scan', cleanScanTag: 'Scan Boost', cleanScanHint: 'ID card / notes ke liye B/W contrast boost',
    voiceGuide: 'आवाज़ गाइड', voiceStop: 'Stop', voiceSpeakToken: 'Token suno',
    voiceUnsupported: 'Is browser me voice guide support nahi hai — neeche 1, 2, 3 steps follow karo.',
    voiceSpeaking: 'Step 1: Naam likho · Step 2: File chuno · Step 3: Send dabao',
    voiceGuideSpeech: 'Step 1: Apna naam likho. Step 2: File chuno — PDF, Word ya Photo. ID card ya photo ke liye Clean Doc Scan on karo. Step 3: Total price dekh kar Send to shop dabao.',
    voiceTokenSpeech: 'Order bhej diya gaya hai. Aapka token number {token} hai. Kul bill {price} rupaye hai. Counter par payment karein.',
    statusUploading: 'Uploading', statusPending: 'Pending', statusApproved: 'Print ho raha',
    statusPrinted: 'Print Ready', statusDone: 'Complete', statusPrintFailed: 'Printer Error', statusRejected: 'Rejected',
    stepSent: 'Bheja', stepPrinting: 'Printing', stepReady: 'Ready',
  },
  en: {
    pageTitle: 'PrintSmart Arena — Send files, grab print',
    loadingShop: 'Loading shop…', sendTitle: 'Send your files', yourName: 'Your name', namePh: 'Name',
    phone: 'Phone (optional)', phonePh: 'Only for this order', file: 'Files (PDF / PPT / Word / Photo)',
    fileHint: 'PDF, PPT/PPTX, DOC/DOCX, Photos · Cloud max 100 MB (Shop Wi-Fi: 1 GB)', copies: 'Copies', pages: 'Pages',
    pagesHint: 'Not sure of PPT/Word page count? Keep 1 — the shop will check.',
    officeNote: 'Tip: Exporting PPT/Word as PDF prints fastest.',
    bw: 'B/W', colour: 'Colour', rateFmt: 'B/W ₹{bw}/page · Colour ₹{colour}/page',
    price: 'Total Price', priceHint: 'Final price is confirmed at the counter.',
    send: 'Send to shop →', sending: 'Sending…', confirming: 'Confirming order…',
    uploadingFile: 'Uploading {cur}/{tot} ({pct}%){suffix}', slowRetry: ' — slow network retry...',
    privacy: 'Files are deleted after printing. Your phone stays private.',
    newOrder: 'New order', refresh: 'Refresh status', retry: 'Retry', backToForm: 'Back to files',
    footer: 'Pay at the counter', chooseFile: 'Tap to choose files (1 or more)', addMoreFiles: '+ Add more files',
    badLinkTitle: 'Invalid shop link', badLinkText: 'Scan the QR code at the shop counter again.',
    shopNotFoundTitle: 'Shop not found', shopNotFoundText: 'This QR link is invalid or unavailable.',
    netDropTitle: 'Connection dropped', netDropLoad: 'Could not reach the shop. Check internet and tap Retry.',
    netDropUpload: 'Network dropped. Tap Retry to resume remaining files.',
    pollOffline: 'Weak signal — rechecking status…', sent: 'Order reached the shop!',
    pendingText: 'The shop has your order. Pay at the counter and collect the print.',
    approvedText: 'Printing… please wait.', printedText: 'Printed! Collect your copy at the counter.',
    failedText: 'Printer problem. Please show this to the shop.', rejectedText: 'Order rejected. Please make a new one.',
    needFile: 'Choose at least one file first.', badSize: 'File exceeds 100 MB Cloud limit — connect to shop Wi-Fi and scan counter QR.',
    tooManyFiles: 'Maximum 20 files per order.', badType: 'Only PDF, PPT/PPTX, DOC/DOCX, or Images.',
    badName: 'Please enter your name.', failed: 'Something went wrong. Please try again.',
    errTooBig: 'File is too large for Cloud / 4G (max 100 MB). Connect to shop Wi-Fi and scan counter QR for large files.', errType: 'Only PDF, PPT/PPTX, DOC/DOCX or Image files.',
    tooBigCloudWifi: 'File is {size} (Cloud / 4G limit: {limit}). Connect to shop Wi-Fi and scan counter QR for large files.',
    cancelUpload: 'Cancel', uploadCancelled: 'Upload cancelled.', uploadSpeedFmt: '{done} / {total} · {speed} MB/s',
    duplicateBlocked: 'Order already received — showing your token.',
    errTrial: 'Online uploads are paused — please ask at the counter.',
    errRate: 'Too many uploads. Wait a minute and try again.', token: 'Token', upiPay: 'Pay with UPI', totalLabel: 'Total bill',
    readingPdf: 'Reading PDF…', badPdf: 'PDF is corrupt or password-locked — choose a valid PDF',
  pdfLibFailed: 'PDF checker could not load - refresh the page and try again',
    fixErrors: 'Please remove invalid PDFs or fix the page range first.', waitPdf: 'Still reading PDF pages, please wait.',
    previewShow: 'Preview', previewHide: 'Hide', pageRange: 'Page range', allPages: 'All',
    customRangePh: 'All (e.g. 1-5, 8)', badRange: 'Invalid page range (e.g. 1-5, 8)',
    sides: 'Sides', oneSide: '1-Side', twoSide: '2-Side (Duplex)', perSheet: 'Per sheet', a4Fit: 'A4 Fit', noA4Fit: 'No A4 Fit',
    pgUnit: 'pg', sideUnit: 'sides', sheetUnit: 'sheets', duplexTag: 'duplex', filesLabel: 'files',
    cleanScan: 'Clean Doc / ID Scan', cleanScanTag: 'Scan Boost', cleanScanHint: 'High-contrast B/W look for IDs & notes',
    voiceGuide: 'Voice Guide', voiceStop: 'Stop', voiceSpeakToken: 'Speak Token',
    voiceUnsupported: 'Voice guide is not supported in this browser — follow steps 1, 2, 3 below.',
    voiceSpeaking: 'Step 1: Enter name · Step 2: Pick files · Step 3: Tap Send to shop',
    voiceGuideSpeech: 'Step 1: Enter your name. Step 2: Tap to choose your PDF, document, or photo. For ID cards or photos, turn on Clean Doc Scan. Step 3: Check the total rupees and tap Send to shop.',
    voiceTokenSpeech: 'Order sent. Your token number is {token}. Total amount is {price} rupees. Please pay at the counter.',
    statusUploading: 'Uploading', statusPending: 'Pending', statusApproved: 'Printing',
    statusPrinted: 'Ready', statusDone: 'Collected', statusPrintFailed: 'Printer Issue', statusRejected: 'Rejected',
    stepSent: 'Sent', stepPrinting: 'Printing', stepReady: 'Ready',
  },
  te: {
    pageTitle: 'PrintSmart Arena — ఫైల్ పంపండి, ప్రింట్ తీసుకోండి',
    loadingShop: 'షాప్ వివరాలు లోడ్ అవుతున్నాయి…', sendTitle: 'ఫైల్స్ పంపండి', yourName: 'మీ పేరు', namePh: 'పేరు',
    phone: 'ఫోన్ (ఐచ్ఛికం)', phonePh: 'ఆర్డర్ కోసం మాత్రమే', file: 'ఫైల్స్ (PDF / PPT / Word / Photo)',
    fileHint: 'PDF, PPT/PPTX, DOC/DOCX, ఫోటోలు · Cloud గరిష్టంగా 100 MB (షాప్ Wi-Fi: 1 GB)', copies: 'కాపీలు', pages: 'పేజీలు',
    pagesHint: 'PPT/Word లో ఎన్ని పేజీలు ఉన్నాయో తెలియకపోతే 1 ఉంచండి — కౌంటర్‌లో చెక్ చేస్తారు.',
    officeNote: 'చిట్కా: PPT/Word ను PDF గా మార్చి పంపితే వేగంగా ప్రింట్ అవుతుంది.',
    bw: 'B/W', colour: 'కలర్', rateFmt: 'B/W ₹{bw}/పేజీ · కలర్ ₹{colour}/పేజీ',
    price: 'మొత్తం ధర', priceHint: 'తుది ధర కౌంటర్‌లో నిర్ధారించబడుతుంది.',
    send: 'షాప్‌కు పంపండి →', sending: 'పంపుతున్నాము…', confirming: 'ఆర్డర్ నిర్ధారిస్తున్నాము…',
    uploadingFile: 'అప్‌లోడ్ {cur}/{tot} ({pct}%){suffix}', slowRetry: ' — నెట్‌వర్క్ మందగించింది, మళ్లీ ప్రయత్నిస్తోంది…',
    privacy: 'ప్రింట్ పూర్తయ్యాక ఫైల్స్ తొలగించబడతాయి. మీ ఫోన్ నంబర్ గోప్యంగా ఉంటుంది.',
    newOrder: 'కొత్త ఆర్డర్', refresh: 'స్టేటస్ చెక్ చేయండి', retry: 'మళ్లీ ప్రయత్నించండి', backToForm: 'ఫైల్స్‌కు వెళ్లండి',
    footer: 'కౌంటర్ వద్ద చెల్లించండి', chooseFile: 'ఫైల్స్ ఎంచుకోవడానికి ట్యాప్ చేయండి (1 లేదా ఎక్కువ)', addMoreFiles: '+ మరిన్ని ఫైల్స్ కలపండి',
    badLinkTitle: 'షాప్ లింక్ తప్పుగా ఉంది', badLinkText: 'కౌంటర్ వద్ద ఉన్న QR కోడ్‌ను మళ్లీ స్కాన్ చేయండి.',
    shopNotFoundTitle: 'షాప్ కనబడలేదు', shopNotFoundText: 'ఈ QR లింక్ చెల్లదు లేదా అందుబాటులో లేదు.',
    netDropTitle: 'ఇంటర్నెట్ నిలిచిపోయింది', netDropLoad: 'షాప్‌తో కనెక్షన్ కాలేదు. ఇంటర్నెట్ చెక్ చేసి మళ్లీ ప్రయత్నించండి.',
    netDropUpload: 'నెట్‌వర్క్ ఆగింది. మిగిలిన ఫైల్స్ పంపడానికి Retry నొక్కండి.',
    pollOffline: 'సిగ్నల్ బలహీనంగా ఉంది — స్టేటస్ చెక్ చేస్తున్నాము…', sent: 'ఆర్డర్ షాప్‌కు చేరింది!',
    pendingText: 'షాప్ మీ ఆర్డర్ తీసుకుంది. కౌంటర్‌లో చెల్లించి ప్రింట్ తీసుకోండి.',
    approvedText: 'ప్రింట్ అవుతోంది… దయచేసి వేచి ఉండండి.', printedText: 'ప్రింట్ పూర్తయింది! కౌంటర్ నుండి మీ కాపీ తీసుకోండి.',
    failedText: 'ప్రింటర్ సమస్య వచ్చింది. దయచేసి షాప్ వారికి చూపించండి.', rejectedText: 'ఆర్డర్ రద్దు అయింది. కొత్త ఆర్డర్ చేయండి.',
    needFile: 'కనీసం ఒక ఫైల్ ఎంచుకోండి.', badSize: 'ఫైల్ 100 MB Cloud పరిమితి కంటే పెద్దది — షాప్ Wi-Fi లో కనెక్ట్ అయి కౌంటర్ QR స్కాన్ చేయండి.',
    tooManyFiles: 'ఒకసారి గరిష్టంగా 20 ఫైల్స్ మాత్రమే పంపగలరు.', badType: 'కేవలం PDF, PPT/PPTX, DOC/DOCX లేదా ఫోటోలు పంపండి.',
    badName: 'దయచేసి మీ పేరు రాయండి.', failed: 'ఏదో లోపం జరిగింది. మళ్లీ ప్రయత్నించండి.',
    errTooBig: 'ఫైల్ Cloud / 4G పరిమితి (100 MB) కంటే పెద్దది. పెద్ద ఫైల్స్ కోసం షాప్ Wi-Fi లో కనెక్ట్ అయి కౌంటర్ QR స్కాన్ చేయండి.', errType: 'కేవలం PDF, PPT/PPTX, DOC/DOCX లేదా ఫోటో ఫైల్స్ మాత్రమే.',
    tooBigCloudWifi: 'ఫైల్ {size} ఉంది (Cloud / 4G పరిమితి: {limit}). పెద్ద ఫైల్స్ కోసం షాప్ Wi-Fi కి కనెక్ట్ అయి కౌంటర్ QR స్కాన్ చేయండి.',
    cancelUpload: 'రద్దు', uploadCancelled: 'అప్‌లోడ్ రద్దు చేయబడింది.', uploadSpeedFmt: '{done} / {total} · {speed} MB/s',
    duplicateBlocked: 'ఆర్డర్ ఇప్పటికే పంపబడింది — మీ టోకెన్ చూపిస్తున్నాము.',
    errTrial: 'ఆన్‌లైన్ అప్‌లోడ్ తాత్కాలికంగా ఆపబడింది — కౌంటర్‌లో అడగండి.',
    errRate: 'చాలా ఎక్కువ అప్‌లోడ్లు అయ్యాయి. 1 నిమిషం ఆగి ప్రయత్నించండి.', token: 'టోకెన్', upiPay: 'UPI తో చెల్లించండి', totalLabel: 'మొత్తం బిల్',
    readingPdf: 'PDF చదువుతోంది…', badPdf: 'PDF పాడైంది లేదా పాస్‌వర్డ్ లాక్ ఉంది — సరైన PDF ఎంచుకోండి',
  pdfLibFailed: 'PDF చెక్ లోడ్ కాలేదు - పేజీ రిఫ్రెష్ చేసి మళ్లీ ప్రయత్నించండి',
    fixErrors: 'ముందుగా తప్పు PDF తొలగించండి లేదా పేజీ రేంజ్ సరిచేయండి.', waitPdf: 'PDF పేజీలు లెక్కిస్తున్నాము, ఒక్క క్షణం ఆగండి.',
    previewShow: 'ప్రివ్యూ', previewHide: 'దాచు', pageRange: 'పేజీ రేంజ్', allPages: 'అన్నీ',
    customRangePh: 'అన్నీ (ఉదా. 1-5, 8)', badRange: 'పేజీ రేంజ్ తప్పుగా ఉంది (ఉదా. 1-5, 8)',
    sides: 'వైపులు', oneSide: '1-వైపు', twoSide: '2-వైపులా (డ్యూప్లెక్స్)', perSheet: 'షీట్‌కు', a4Fit: 'A4 ఫిట్', noA4Fit: 'A4 ఫిట్ లేదు',
    pgUnit: 'పేజీ', sideUnit: 'సైడ్లు', sheetUnit: 'షీట్లు', duplexTag: 'డ్యూప్లెక్స్', filesLabel: 'ఫైల్స్',
    cleanScan: 'క్లీన్ డాక్ / ఐడీ స్కాన్', cleanScanTag: 'స్కాన్ బూస్ట్', cleanScanHint: 'ఐడీ కార్డు / నోట్స్ కోసం స్పష్టమైన B/W కాంట్రాస్ట్',
    voiceGuide: 'వాయిస్ గైడ్', voiceStop: 'ఆపండి', voiceSpeakToken: 'టోకెన్ వినండి',
    voiceUnsupported: 'ఈ బ్రౌజర్‌లో వాయిస్ గైడ్ సపోర్ట్ లేదు — క్రింది 1, 2, 3 స్టెప్పులు చూడండి.',
    voiceSpeaking: 'స్టెప్ 1: పేరు రాయండి · స్టెప్ 2: ఫైల్స్ ఎంచుకోండి · స్టెప్ 3: పంపండి నొక్కండి',
    voiceGuideSpeech: 'స్టెప్ 1: మీ పేరు రాయండి. స్టెప్ 2: ఫైల్స్ ఎంచుకోండి — PDF, డాక్యుమెంట్ లేదా ఫోటో. ఐడీ కార్డు లేదా ఫోటో కోసం క్లీన్ డాక్ స్కాన్ ఆన్ చేయండి. స్టెప్ 3: మొత్తం ధర చూసి షాప్‌కు పంపండి బటన్ నొక్కండి.',
    voiceTokenSpeech: 'మీ ఆర్డర్ పంపబడింది. మీ టోకెన్ నంబర్ {token}. మొత్తం ధర {price} రూపాయలు. దయచేసి కౌంటర్‌లో చెల్లించండి.',
    statusUploading: 'అప్‌లోడ్', statusPending: 'పెండింగ్', statusApproved: 'ప్రింటింగ్',
    statusPrinted: 'రెడీ', statusDone: 'తీసుకున్నారు', statusPrintFailed: 'ప్రింటర్ ఎర్రర్', statusRejected: 'రద్దు',
    stepSent: 'పంపబడింది', stepPrinting: 'ప్రింటింగ్', stepReady: 'రెడీ',
  },
};

function readSavedLang() {
  try {
    const saved = localStorage.getItem(LANG_STORE_KEY);
    if (saved && T[saved]) return saved;
  } catch {}
  return 'hi';
}

let lang = readSavedLang();
const t = (k) => T[lang]?.[k] || T.hi[k] || k;
const fmt = (k, vars) => Object.entries(vars || {}).reduce((s, [key, val]) => s.replaceAll(`{${key}}`, String(val)), t(k));

let branchId = '', shop = { name: 'Print Shop', branchName: '', bw: 2, colour: 10, upiId: '', theme: 'violet', dark: true, trialActive: true };
let cart = [], pendingUpload = null, currentOrder = null, pollTimer = null, retryHandler = null, isSending = false, pdfJsPromise = null, pdfLoadFailed = false;
let voiceAutoConfirm = false, isSpeaking = false, voiceToastTimer = null;

function loadPdfJs() {
  if (!pdfJsPromise) {
    pdfJsPromise = import('/s/vendor/pdf.min.mjs').then((lib) => {
      if (lib && lib.GlobalWorkerOptions) lib.GlobalWorkerOptions.workerSrc = '/s/vendor/pdf.worker.min.mjs';
      return lib;
    }).catch((err) => {
      pdfJsPromise = null;
      pdfLoadFailed = true;
      throw err;
    });
  }
  return pdfJsPromise;
}

function extractBranchId() {
  const qs = new URLSearchParams(location.search);
  const q = (qs.get('b') || qs.get('branch') || qs.get('branchId') || '').trim();
  if (UUID_RE.test(q)) return q.toLowerCase();
  const m = location.pathname.match(/\/s\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/|$)/i);
  return m && UUID_RE.test(m[1]) ? m[1].toLowerCase() : '';
}

const storeKey = () => 'psa_cloud_order_' + (branchId || 'default');
const fnHeaders = (x) => Object.assign({ apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY }, x || {});
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clampInt = (v, min, max, fb) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fb; };
const fmtMoney = (n) => { const v = Math.round((Number(n) || 0) * 100) / 100; return Number.isInteger(v) ? String(v) : v.toFixed(2); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parsePageRange(rangeStr, totalPages) {
  const raw = String(rangeStr || '').trim();
  if (!raw || /^all$/i.test(raw)) return { ok: true, pages: null, normalized: '' };
  const max = Math.max(1, parseInt(totalPages, 10) || 1);
  const tokens = raw.split(',');
  if (tokens.some((s) => !s.trim())) return { ok: false, error: 'badRange' };
  const set = new Set();
  for (const tok of tokens) {
    const m = tok.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m) return { ok: false, error: 'badRange' };
    const a = parseInt(m[1], 10), b = m[2] !== undefined ? parseInt(m[2], 10) : a;
    if (a < 1 || b < 1 || a > b || b > max) return { ok: false, error: 'badRange' };
    for (let p = a; p <= b; p += 1) { set.add(p); if (set.size > 2000) return { ok: false, error: 'badRange' }; }
  }
  return { ok: true, pages: Array.from(set).sort((x, y) => x - y), normalized: raw };
}

function itemCalc(it) {
  const parsed = parsePageRange(it.pageRange, it.pages);
  const selectedPages = parsed.ok && parsed.pages ? parsed.pages.length : it.pages;
  const pps = [1, 2, 4].includes(it.pagesPerSheet) ? it.pagesPerSheet : 1;
  const sidesPerCopy = Math.ceil(selectedPages / pps);
  const totalSides = it.copies * sidesPerCopy;
  const sheets = it.duplex ? it.copies * Math.ceil(sidesPerCopy / 2) : totalSides;
  const rate = it.colour === 'colour' ? shop.colour : shop.bw;
  return { parsed, selectedPages, pps, totalSides, sheets, price: Math.round(totalSides * rate * 100) / 100 };
}

const itemPrice = (it) => itemCalc(it).price;
const totalPrice = () => Math.round(cart.reduce((s, it) => s + itemPrice(it), 0) * 100) / 100;
function itemSummaryText(it) {
  const c = itemCalc(it);
  const parts = [`${c.totalSides} ${t('sideUnit')}`, `${c.sheets} ${t('sheetUnit')}${it.duplex ? ' ' + t('duplexTag') : ''}`];
  if (c.pps > 1) parts.push(`${c.pps}/${t('pgUnit')}`);
  if (it.isImage && it.photoEnhance) parts.push(t('cleanScanTag'));
  return parts.join(' · ');
}

function statusBadgeLabel(status) {
  const map = {
    Uploading: 'statusUploading',
    Pending: 'statusPending',
    Approved: 'statusApproved',
    Printed: 'statusPrinted',
    Done: 'statusDone',
    PrintFailed: 'statusPrintFailed',
    Rejected: 'statusRejected',
  };
  return t(map[status] || 'statusPending');
}

function updateStatusStepper(status) {
  const wrap = $('statusSteps');
  if (!wrap) return;
  const steps = wrap.querySelectorAll('.step');
  const stage = status === 'Printed' || status === 'Done' ? 3 : status === 'Approved' || status === 'PrintFailed' ? 2 : 1;
  steps.forEach((el) => {
    const n = parseInt(el.dataset.step, 10);
    el.classList.remove('done', 'active', 'err');
    if (status === 'Rejected' || status === 'PrintFailed') {
      if (n === stage) el.classList.add('err');
      else if (n < stage) el.classList.add('done');
    } else if (n < stage || (stage === 3 && n === 3)) {
      el.classList.add('done');
    } else if (n === stage) {
      el.classList.add('active');
    }
  });
}

function speechLocale() {
  if (lang === 'te') return 'te-IN';
  if (lang === 'hi') return 'hi-IN';
  return 'en-IN';
}

function showVoiceToast(text, targetId = 'voiceToast') {
  const el = $(targetId) || $('voiceToast') || $('statusVoiceToast');
  if (!el) return;
  if (voiceToastTimer) clearTimeout(voiceToastTimer);
  el.textContent = text;
  el.classList.remove('hidden');
  voiceToastTimer = setTimeout(() => { el.classList.add('hidden'); }, 7000);
}

function setSpeakingUi(active) {
  isSpeaking = active;
  const btn = $('voiceGuideBtn');
  if (btn) { btn.classList.toggle('speaking', active); btn.setAttribute('aria-pressed', active ? 'true' : 'false'); }
  const lbl = $('voiceGuideLabel');
  if (lbl) lbl.textContent = active ? t('voiceStop') : t('voiceGuide');
}

function stopSpeech() {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis) window.speechSynthesis.cancel();
  } catch {}
  setSpeakingUi(false);
}

function speakText(text, toastTargetId = 'voiceToast', toastText = '') {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof window.SpeechSynthesisUtterance !== 'function') {
    setSpeakingUi(false);
    showVoiceToast(t('voiceUnsupported'), toastTargetId);
    return false;
  }
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utter = new window.SpeechSynthesisUtterance(text);
    const locale = speechLocale();
    utter.lang = locale;
    utter.rate = 0.96;
    const voices = typeof synth.getVoices === 'function' ? synth.getVoices() : [];
    const match = voices.find((v) => v.lang && v.lang.toLowerCase() === locale.toLowerCase())
      || voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(locale.slice(0, 2).toLowerCase()));
    if (match) utter.voice = match;
    utter.onend = () => setSpeakingUi(false);
    utter.onerror = () => setSpeakingUi(false);
    setSpeakingUi(true);
    synth.speak(utter);
    if (toastText) showVoiceToast(toastText, toastTargetId);
    return true;
  } catch {
    setSpeakingUi(false);
    showVoiceToast(t('voiceUnsupported'), toastTargetId);
    return false;
  }
}

function speakOrderToken(o) {
  if (!o) return;
  const tokenSpoken = String(o.tokenNo || 0);
  const priceSpoken = fmtMoney(o.price);
  speakText(fmt('voiceTokenSpeech', { token: tokenSpoken, price: priceSpoken }), 'statusVoiceToast', `#${String(o.tokenNo || 0).padStart(3, '0')} · ₹${priceSpoken}`);
}

function msg(text, kind = '') { const el = $('msg'); el.textContent = text || ''; el.className = 'msg ' + kind; }
function showView(name) { ['loading', 'error', 'form', 'status'].forEach((v) => $(v + 'Card').classList.toggle('hidden', v !== name)); }
function showErrorCard(title, text, onRetry, allowBack) {
  $('errorTitle').textContent = title; $('errorText').textContent = text; retryHandler = onRetry || null;
  $('retryBtn').classList.toggle('hidden', !onRetry); $('errorBackBtn').classList.toggle('hidden', !allowBack); showView('error');
}
function fmtBytes(n) {
  const b = Number(n) || 0;
  if (b >= 1024 * 1024 * 1024) return (b / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  if (b >= 1024 * 1024) return (b / (1024 * 1024)).toFixed(1) + ' MB';
  return Math.max(1, Math.round(b / 1024)) + ' KB';
}

let activeCloudXhr = null;
let cloudUploadCancelled = false;
let lastCloudSubmittedSig = '';
let lastCloudSubmittedOrder = null;

function setProgress(vis, text, pct, opts = {}) {
  $('progressWrap').classList.toggle('hidden', !vis);
  if (!vis) return;
  const p = Math.max(0, Math.min(100, Math.round(pct || 0)));
  $('progressText').textContent = text || ''; $('progressPct').textContent = p + '%'; $('progressFill').style.width = p + '%';
  if ($('progressSpeed')) $('progressSpeed').textContent = opts.speedText || '';
  if ($('cancelUploadBtn')) $('cancelUploadBtn').classList.toggle('hidden', opts.showCancel === false);
  if ($('retryUploadBtn')) $('retryUploadBtn').classList.toggle('hidden', !opts.showRetry);
}
function plainError(err, status) {
  if (status === 402) return t('errTrial');
  if (status === 429) return t('errRate');
  const e = String(err || '');
  if (status === 413 || /FILE_TOO_LARGE_CLOUD|100 MB|50 MB|25 MB|too big|large|payload/i.test(e)) {
    return fmt('tooBigCloudWifi', { size: '>100 MB', limit: '100 MB' });
  }
  if (/plan khatam|trial/i.test(e)) return t('errTrial');
  if (/too many|rate/i.test(e)) return t('errRate');
  if (/allowed|PDF, PPT/i.test(e)) return t('errType');
  if (/page range/i.test(e)) return t('badRange');
  if (/choose at least/i.test(e)) return t('needFile');
  return t('failed');
}

function applyLang() {
  document.documentElement.lang = lang === 'te' ? 'te' : lang === 'hi' ? 'hi' : 'en';
  document.title = t('pageTitle');
  document.querySelectorAll('[data-i18n]').forEach((el) => { const k = el.dataset.i18n; if (k && t(k)) el.textContent = t(k); });
  $('customer').placeholder = t('namePh'); $('phone').placeholder = t('phonePh');
  document.querySelectorAll('.lang-pill[data-lang]').forEach((btn) => {
    const active = btn.dataset.lang === lang;
    btn.classList.toggle('on', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  $('shopRates').textContent = fmt('rateFmt', { bw: fmtMoney(shop.bw), colour: fmtMoney(shop.colour) });
  if ($('voiceGuideLabel')) $('voiceGuideLabel').textContent = isSpeaking ? t('voiceStop') : t('voiceGuide');
  if (!$('trialBanner').classList.contains('hidden')) $('trialBanner').textContent = t('errTrial');
  renderCart();
  if (currentOrder) {
    $('statusBadge').textContent = statusBadgeLabel(currentOrder.status || 'Pending');
    renderBill(currentOrder); renderUpi(currentOrder); updateStatusCopy(currentOrder.status, currentOrder.rejectedReason);
  }
}

const updatePrice = () => {
  const total = totalPrice();
  $('price').textContent = '₹' + fmtMoney(total);
  const bd = $('priceBreakdown');
  if (!bd) return;
  if (!cart.length) { bd.classList.add('hidden'); bd.textContent = ''; return; }
  let totalSides = 0, totalSheets = 0;
  for (const it of cart) { const c = itemCalc(it); totalSides += c.totalSides; totalSheets += c.sheets; }
  bd.innerHTML = `<span>${cart.length} ${esc(t('filesLabel'))} · ${totalSides} ${esc(t('sideUnit'))} · ${totalSheets} ${esc(t('sheetUnit'))}</span><b>₹${fmtMoney(total)}</b>`;
  bd.classList.remove('hidden');
};

async function renderPdfCanvas(idx) {
  const it = cart[idx], canvas = document.querySelector(`canvas[data-pdf-canvas="${idx}"]`);
  if (!it || !it.pdfDoc || !it.previewOpen || !canvas) return;
  try { if (it.renderTask) it.renderTask.cancel(); } catch {}
  try {
    it.previewPage = clampInt(it.previewPage, 1, it.pdfDoc.numPages, 1);
    const page = await it.pdfDoc.getPage(it.previewPage);
    if (!cart.includes(it) || !it.previewOpen) return;
    const vp1 = page.getViewport({ scale: 1 }), dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vp = page.getViewport({ scale: (Math.min(260, Math.max(160, vp1.width)) * dpr) / vp1.width });
    canvas.width = Math.max(1, Math.floor(vp.width)); canvas.height = Math.max(1, Math.floor(vp.height));
    canvas.style.width = Math.round(vp.width / dpr) + 'px'; canvas.style.height = Math.round(vp.height / dpr) + 'px';
    it.renderTask = page.render({ canvasContext: canvas.getContext('2d'), viewport: vp });
    await it.renderTask.promise;
  } catch (err) { if (err && err.name === 'RenderingCancelledException') return; }
}

async function inspectPdf(it) {
  try {
    if (it.file.size > LARGE_PDF_PREVIEW_MAX) {
      const head = new Uint8Array(await it.file.slice(0, 16).arrayBuffer());
      const sig = String.fromCharCode(...head.slice(0, 5));
      if (!cart.includes(it)) return;
      it.pdfLoading = false;
      it.pdfError = sig === '%PDF-' ? '' : 'badPdf';
      renderCart();
      return;
    }
    const bytes = new Uint8Array(await it.file.arrayBuffer());
    const pdfjs = await loadPdfJs();
    const task = pdfjs.getDocument({ data: bytes });
    it.pdfTask = task;
    const doc = await task.promise;
    if (!cart.includes(it)) { try { task.destroy(); } catch {} return; }
    it.pdfDoc = doc; it.pdfLoading = false; it.pdfError = '';
    it.detectedPages = doc.numPages; it.pages = doc.numPages; it.previewPage = 1;
    if (cart.length === 1) it.previewOpen = true;
    const parsed = parsePageRange(it.pageRange, it.pages);
    it.rangeError = parsed.ok ? '' : parsed.error;
    renderCart();
  } catch {
    if (!cart.includes(it)) return;
    it.pdfLoading = false; it.pdfError = pdfLoadFailed ? 'pdfLibFailed' : 'badPdf'; renderCart();
  }
}

function renderCart() {
  const list = $('fileList');
  $('fileBox').classList.toggle('has-file', cart.length > 0);
  $('fileLabel').textContent = cart.length ? `${t('addMoreFiles')} (${cart.length})` : t('chooseFile');
  list.classList.toggle('hidden', cart.length === 0);
  $('pagesHint').classList.toggle('hidden', !cart.some((it) => it.isOffice));
  $('officeNote').classList.toggle('hidden', !cart.some((it) => it.isOffice));

  list.innerHTML = cart.map((it, i) => {
    const calc = itemCalc(it), hasErr = !!it.pdfError;
    const sub = it.pdfLoading ? `${(it.file.size / 1048576).toFixed(1)} MB · ${esc(t('readingPdf'))}` : `${(it.file.size / 1048576).toFixed(1)} MB${it.detectedPages ? ` · ${it.detectedPages}p` : ''}`;
    const pBtn = (it.isPdf && it.pdfDoc) || (it.isImage && it.previewUrl) ? `<button type="button" class="pdf-toggle" data-pdf-toggle="${i}">${esc(it.previewOpen ? t('previewHide') : t('previewShow'))}</button>` : '';
    const pBox = it.isPdf && it.pdfDoc && it.previewOpen
      ? `<div class="pdf-preview"><canvas class="pdf-canvas" data-pdf-canvas="${i}"></canvas><div class="pdf-nav"><button type="button" data-pdf-prev="${i}" ${it.previewPage <= 1 ? 'disabled' : ''}>‹</button><span>${it.previewPage} / ${it.detectedPages}</span><button type="button" data-pdf-next="${i}" ${it.previewPage >= it.detectedPages ? 'disabled' : ''}>›</button></div></div>`
      : it.isImage && it.previewUrl && it.previewOpen
        ? `<div class="pdf-preview"><img class="img-preview-img${it.photoEnhance ? ' scan-boost' : ''}" src="${it.previewUrl}" alt=""></div>`
        : '';
    const allOn = !String(it.pageRange || '').trim();
    const scanRow = it.isImage
      ? `<div class="scan-row">
          <button type="button" class="p2-chip scan-pill${it.photoEnhance ? ' on' : ''}" data-photo-enhance="${i}" aria-pressed="${it.photoEnhance ? 'true' : 'false'}">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 4.3L18 9l-4.1 1.7L12 15l-1.9-4.3L6 9l4.1-1.7L12 3z"/><path d="M5 19l1-2 1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/></svg>
            <span>${esc(t('cleanScan'))}</span>
          </button>
          <span class="scan-hint">${esc(t('cleanScanHint'))}</span>
        </div>`
      : '';
    return `<div class="cart-item${hasErr ? ' has-err' : ''}" data-idx="${i}">
      <div class="cart-head">
        ${it.previewUrl ? `<img class="cart-thumb${it.photoEnhance ? ' scan-boost' : ''}" src="${it.previewUrl}" alt="">` : `<div class="cart-ext">${esc(it.ext)}</div>`}
        <div class="cart-meta"><b>${esc(it.file.name)}</b><small>${sub}</small></div>
        ${pBtn}<div class="cart-price" data-item-price="${i}">₹${fmtMoney(calc.price)}</div>
        <button type="button" class="cart-rm" data-rm="${i}" aria-label="Remove">×</button>
      </div>
      ${hasErr ? `<div class="cart-err">${esc(t(it.pdfError))}</div>` : `${pBox}
      <div class="cart-controls">
        <label>${esc(t('copies'))}<input type="number" min="1" max="500" inputmode="numeric" data-field="copies" data-idx="${i}" value="${it.copies}"></label>
        <label>${esc(t('pages'))}<input type="number" min="1" max="2000" inputmode="numeric" data-field="pages" data-idx="${i}" value="${it.pages}" ${it.detectedPages ? 'readonly' : ''}></label>
        <div class="cart-seg">
          <button type="button" data-col="bw" data-idx="${i}" class="${it.colour === 'bw' ? 'on' : ''}">${esc(t('bw'))}</button>
          <button type="button" data-col="colour" data-idx="${i}" class="${it.colour === 'colour' ? 'on' : ''}">${esc(t('colour'))}</button>
        </div>
      </div>
      <div class="p2-opts">
        ${scanRow}
        <div class="p2-row"><span class="p2-lbl">${esc(t('pageRange'))}</span><div class="p2-range-wrap"><button type="button" class="p2-chip p2-fit${allOn ? ' on' : ''}" data-range-all="${i}">${esc(t('allPages'))}</button><input type="text" data-field="pageRange" data-idx="${i}" class="${it.rangeError ? 'invalid' : ''}" value="${esc(it.pageRange)}" placeholder="${esc(t('customRangePh'))}"></div></div>
        <div class="range-err${it.rangeError ? '' : ' hidden'}" data-range-err="${i}">${esc(t('badRange'))}</div>
        <div class="p2-row"><span class="p2-lbl">${esc(t('sides'))}</span><div class="p2-chip-row"><button type="button" class="p2-chip${!it.duplex ? ' on' : ''}" data-duplex="0" data-idx="${i}">${esc(t('oneSide'))}</button><button type="button" class="p2-chip${it.duplex ? ' on' : ''}" data-duplex="1" data-idx="${i}">${esc(t('twoSide'))}</button></div></div>
        <div class="p2-row"><span class="p2-lbl">${esc(t('perSheet'))}</span><div class="p2-chip-row"><button type="button" class="p2-chip${it.pagesPerSheet === 1 ? ' on' : ''}" data-pps="1" data-idx="${i}">1/${esc(t('pgUnit'))}</button><button type="button" class="p2-chip${it.pagesPerSheet === 2 ? ' on' : ''}" data-pps="2" data-idx="${i}">2/${esc(t('pgUnit'))}</button><button type="button" class="p2-chip${it.pagesPerSheet === 4 ? ' on' : ''}" data-pps="4" data-idx="${i}">4/${esc(t('pgUnit'))}</button></div><button type="button" class="p2-chip p2-fit${it.fitA4 ? ' on' : ''}" data-fita4="${i}">${esc(t('a4Fit'))}</button></div>
        <div class="p2-summary" data-item-summary="${i}">${esc(itemSummaryText(it))}</div>
      </div>`}
    </div>`;
  }).join('');
  updatePrice();
  cart.forEach((it, idx) => { if (it.isPdf && it.pdfDoc && it.previewOpen) renderPdfCanvas(idx); });
}

function addFiles(fileList) {
  msg(''); pendingUpload = null;
  for (const f of Array.from(fileList || [])) {
    if (cart.length >= MAX_FILES) { msg(t('tooManyFiles'), 'bad'); break; }
    const ext = (f.name.split('.').pop() || '').toLowerCase();
    if (!ALLOWED_EXT.includes(ext)) { msg(t('badType'), 'bad'); continue; }
    if (f.size <= 0) { msg(t('badSize'), 'bad'); continue; }
    if (f.size > MAX_FILE_BYTES) {
      msg(fmt('tooBigCloudWifi', { size: fmtBytes(f.size), limit: '100 MB' }), 'bad');
      continue;
    }
    const isImage = IMAGE_EXT.includes(ext), isPdf = ext === 'pdf';
    const item = {
      file: f, ext, isPdf, isImage, isOffice: OFFICE_EXT.includes(ext),
      previewUrl: isImage ? URL.createObjectURL(f) : '',
      copies: 1, pages: 1, colour: 'bw', pageRange: '', rangeError: '', duplex: false, pagesPerSheet: 1, fitA4: true, photoEnhance: false,
      detectedPages: null, pdfLoading: isPdf, pdfError: '', pdfDoc: null, previewOpen: false, previewPage: 1, renderTask: null,
    };
    cart.push(item);
    if (isPdf) inspectPdf(item);
  }
  renderCart();
}

async function fetchJson(url, opts, timeoutMs = 20000) {
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, Object.assign({}, opts, { signal: ctrl.signal }));
    return { res, data: await res.json().catch(() => ({})) };
  } finally { clearTimeout(timer); }
}

function applyShop(d) {
  shop = { id: d.id || branchId, name: d.shop_name || 'Print Shop', branchName: d.branch_name || '', bw: Number(d.bw) || 2, colour: Number(d.colour) || 10, upiId: d.upiId || '', theme: d.theme || 'violet', dark: d.dark !== false, trialActive: d.trialActive !== false };
  document.body.className = `${shop.dark === false ? 'light' : 'dark'} theme-${THEMES.includes(shop.theme) ? shop.theme : 'violet'}`;
  $('shopName').textContent = shop.name;
  $('shopRates').textContent = fmt('rateFmt', { bw: fmtMoney(shop.bw), colour: fmtMoney(shop.colour) });
  const showBr = shop.branchName && shop.branchName.toLowerCase() !== 'main counter';
  $('branchTag').textContent = showBr ? shop.branchName : ''; $('branchTag').classList.toggle('hidden', !showBr);
  const paused = !shop.trialActive;
  $('trialBanner').textContent = paused ? t('errTrial') : ''; $('trialBanner').classList.toggle('hidden', !paused);
  $('sendBtn').disabled = paused;
}

async function loadShop() {
  branchId = extractBranchId();
  if (!branchId) return showErrorCard(t('badLinkTitle'), t('badLinkText'), null, false);
  showView('loading');
  try {
    const { res, data } = await fetchJson(`${SUPABASE_URL}/functions/v1/get-order?branchId=${encodeURIComponent(branchId)}`, { method: 'GET', headers: fnHeaders() }, 15000);
    if (res.status === 404 || res.status === 400) return showErrorCard(t('shopNotFoundTitle'), t('shopNotFoundText'), null, false);
    if (!res.ok) return showErrorCard(t('netDropTitle'), t('netDropLoad'), loadShop, false);
    applyShop(data);
    let saved = null; try { saved = JSON.parse(sessionStorage.getItem(storeKey()) || 'null'); } catch {}
    if (saved && saved.orderId && saved.token) showOrderCard(saved); else showView('form');
    renderCart();
  } catch { showErrorCard(t('netDropTitle'), t('netDropLoad'), loadShop, false); }
}

function uploadSignedPut(signedUrl, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    activeCloudXhr = xhr;
    let stallTimer = null;
    const t0 = performance.now();
    const resetStall = () => {
      if (stallTimer) clearTimeout(stallTimer);
      stallTimer = setTimeout(() => { try { xhr.abort(); } catch {} const e = new Error('Stalled'); e.retryable = true; reject(e); }, STALL_MS);
    };
    xhr.open('PUT', signedUrl.startsWith('/') ? SUPABASE_URL + signedUrl : signedUrl, true);
    xhr.setRequestHeader('apikey', SUPABASE_ANON_KEY); xhr.setRequestHeader('x-upsert', 'false');
    xhr.upload.onprogress = (ev) => {
      resetStall();
      if (ev.lengthComputable && ev.total > 0) {
        const sec = Math.max(0.15, (performance.now() - t0) / 1000);
        const speed = ((ev.loaded / 1048576) / sec).toFixed(1);
        onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100)), ev.loaded, ev.total, speed);
      }
    };
    xhr.onload = () => {
      if (stallTimer) clearTimeout(stallTimer);
      if (activeCloudXhr === xhr) activeCloudXhr = null;
      if (xhr.status >= 200 && xhr.status < 300) { onProgress(100, file.size, file.size, '0.0'); return resolve(); }
      const e = new Error('HTTP ' + xhr.status); e.status = xhr.status; e.retryable = xhr.status === 408 || xhr.status === 429 || xhr.status >= 500; reject(e);
    };
    xhr.onerror = () => {
      if (stallTimer) clearTimeout(stallTimer);
      if (activeCloudXhr === xhr) activeCloudXhr = null;
      const e = new Error('Network'); e.retryable = true; reject(e);
    };
    xhr.onabort = () => {
      if (stallTimer) clearTimeout(stallTimer);
      if (activeCloudXhr === xhr) activeCloudXhr = null;
      if (cloudUploadCancelled) { const e = new Error('aborted'); e.retryable = false; reject(e); }
    };
    const fd = new FormData(); fd.append('cacheControl', '3600'); fd.append('', file, file.name);
    resetStall(); xhr.send(fd);
  });
}

async function uploadFileWithRetry(file, uploadInfo, idx, total) {
  let lastErr = null;
  for (let a = 0; a < MAX_ATTEMPTS; a += 1) {
    if (cloudUploadCancelled) throw new Error('aborted');
    const suffix = a > 0 ? t('slowRetry') : '';
    const onPct = (pct, loaded, totBytes, speed) => setProgress(
      true,
      fmt('uploadingFile', { cur: idx + 1, tot: total, pct, suffix }),
      ((idx + pct / 100) / total) * 100,
      {
        speedText: totBytes ? fmt('uploadSpeedFmt', { done: fmtBytes(loaded || 0), total: fmtBytes(totBytes), speed: speed || '0.0' }) : '',
        showCancel: true,
        showRetry: false,
      }
    );
    onPct(0, 0, file.size, '0.0');
    try { await uploadSignedPut(uploadInfo.signedUrl, file, onPct); return; }
    catch (err) {
      if (cloudUploadCancelled || err?.message === 'aborted') throw err;
      lastErr = err;
      if (a > 0 && err.status === 409) return;
      if (!err.retryable || a === MAX_ATTEMPTS - 1) throw err;
      setProgress(true, fmt('uploadingFile', { cur: idx + 1, tot: total, pct: 0, suffix: t('slowRetry') }), (idx / total) * 100, { showCancel: true, showRetry: false });
      await sleep(Math.min(8000, 1500 * Math.pow(2, a)));
    }
  }
  throw lastErr || new Error('Upload failed');
}

async function confirmWithRetry(orderId, token) {
  let lastErr = null;
  for (let i = 0; i < 3; i += 1) {
    try {
      const { res, data } = await fetchJson(`${SUPABASE_URL}/functions/v1/confirm-order`, { method: 'POST', headers: fnHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ orderId, token }) }, 15000);
      if (res.ok) return data;
      const e = new Error(data.error || 'Confirm failed'); e.status = res.status; e.retryable = res.status >= 500 || res.status === 429; throw e;
    } catch (err) { lastErr = err; if (err.status && !err.retryable) throw err; if (i < 2) await sleep(1200 * (i + 1)); }
  }
  throw lastErr || new Error('Confirm failed');
}

const cartSignature = () => JSON.stringify([branchId, $('customer').value.trim(), $('phone').value.trim(), cart.map((it) => [it.file.name, it.file.size, it.copies, it.pages, it.colour, it.pageRange, it.duplex, it.pagesPerSheet, it.fitA4, !!it.photoEnhance])]);

async function send() {
  if (isSending || !branchId) return;
  if (!cart.length) return msg(t('needFile'), 'bad');
  if (cart.some((it) => it.pdfLoading)) return msg(t('waitPdf'), 'bad');
  if (cart.some((it) => it.pdfError || it.rangeError)) return msg(t('fixErrors'), 'bad');
  if (!$('customer').value.trim()) return msg(t('badName'), 'bad');
  const overLimit = cart.find((it) => it.file.size > MAX_FILE_BYTES);
  if (overLimit) {
    return msg(fmt('tooBigCloudWifi', { size: fmtBytes(overLimit.file.size), limit: '100 MB' }), 'bad');
  }
  const sig = cartSignature();
  if (lastCloudSubmittedSig && lastCloudSubmittedSig === sig && lastCloudSubmittedOrder) {
    msg(t('duplicateBlocked'));
    showOrderCard(lastCloudSubmittedOrder, false);
    return;
  }
  isSending = true; cloudUploadCancelled = false; $('sendBtn').disabled = true; showView('form'); msg('');
  if (!pendingUpload || pendingUpload.signature !== sig) pendingUpload = null;

  try {
    if (!pendingUpload) {
      setProgress(true, t('sending'), 3, { showCancel: false, showRetry: false });
      let out;
      try {
        out = await fetchJson(`${SUPABASE_URL}/functions/v1/create-order`, {
          method: 'POST', headers: fnHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            branchId, customer: $('customer').value.trim(), phone: $('phone').value.trim(),
            items: cart.map((it) => Object.assign({
              name: it.file.name, size: it.file.size, copies: it.copies, pages: it.pages, colour: it.colour,
              pageRange: String(it.pageRange || '').trim(), duplex: !!it.duplex, pagesPerSheet: it.pagesPerSheet, fitA4: !!it.fitA4,
              photoEnhance: !!it.photoEnhance,
            }, it.detectedPages ? { detectedPages: it.detectedPages } : {})),
          }),
        }, 20000);
      } catch { setProgress(false); return showErrorCard(t('netDropTitle'), t('netDropUpload'), send, true); }
      const { res, data } = out;
      if (!res.ok) {
        setProgress(false);
        if (res.status === 402) { shop.trialActive = false; $('trialBanner').textContent = t('errTrial'); $('trialBanner').classList.remove('hidden'); return msg(t('errTrial'), 'bad'); }
        if (res.status === 413 || data.code === 'FILE_TOO_LARGE_CLOUD') {
          return msg(fmt('tooBigCloudWifi', { size: '>100 MB', limit: '100 MB' }), 'bad');
        }
        if (res.status >= 500 || res.status === 429) return showErrorCard(t('netDropTitle'), plainError(data.error, res.status), send, true);
        return msg(plainError(data.error, res.status), 'bad');
      }
      pendingUpload = { signature: sig, orderId: data.orderId, token: data.token, uploads: data.uploads || [], doneIndices: new Set() };
    }

    for (let i = 0; i < cart.length; i += 1) {
      if (pendingUpload.doneIndices.has(i)) continue;
      const up = pendingUpload.uploads.find((u) => u.index === i) || pendingUpload.uploads[i];
      if (!up || !up.signedUrl) throw new Error('Missing upload URL');
      try { await uploadFileWithRetry(cart[i].file, up, i, cart.length); pendingUpload.doneIndices.add(i); }
      catch (err) {
        if (cloudUploadCancelled || err?.message === 'aborted') {
          setProgress(false);
          return msg(t('uploadCancelled'));
        }
        setProgress(true, t('netDropUpload'), (i / cart.length) * 100, { showCancel: true, showRetry: true });
        if (err.status && err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) {
          setProgress(false);
          pendingUpload = null;
          return msg(plainError(err.message, err.status), 'bad');
        }
        return showErrorCard(t('netDropTitle'), t('netDropUpload'), send, true);
      }
    }

    setProgress(true, t('confirming'), 100, { showCancel: false, showRetry: false });
    let confirmed;
    try { confirmed = await confirmWithRetry(pendingUpload.orderId, pendingUpload.token); }
    catch { setProgress(false); return showErrorCard(t('netDropTitle'), t('netDropUpload'), send, true); }
    const orderView = Object.assign({}, confirmed, { orderId: confirmed.orderId || pendingUpload.orderId, token: pendingUpload.token });
    lastCloudSubmittedSig = sig;
    lastCloudSubmittedOrder = orderView;
    pendingUpload = null; setProgress(false); clearCart(); renderCart(); showOrderCard(orderView, true);
  } finally { isSending = false; $('sendBtn').disabled = !shop.trialActive; }
}

function formatBillOpts(it) {
  const col = it.colour === 'Colour' || it.colour === 'colour' ? t('colour') : t('bw');
  const parts = [`${it.copies}×${it.pages}`, col];
  if (it.pageRange) parts.push(`pp. ${it.pageRange}`);
  if (it.duplex) parts.push(t('twoSide'));
  if (it.pagesPerSheet > 1) parts.push(`${it.pagesPerSheet}/${t('pgUnit')}`);
  if (it.fitA4 === false) parts.push(t('noA4Fit'));
  if (it.photoEnhance) parts.push(t('cleanScanTag'));
  return parts.join(' · ');
}

function renderBill(o) {
  const el = $('billLine'), items = Array.isArray(o.items) ? o.items : [];
  if (items.length > 0) {
    const rows = items.map((it) => `<div><span>${esc(it.file)} (${esc(formatBillOpts(it))})</span><b>₹${fmtMoney(it.price)}</b></div>`).join('');
    el.innerHTML = `<div class="bill-items">${rows}</div>${items.length > 1 ? `<div class="bill-total"><span>${esc(t('totalLabel'))}</span><b>₹${fmtMoney(o.price)}</b></div>` : ''}`;
    return;
  }
  el.textContent = `${o.file || 'Order'} — ₹${fmtMoney(o.price)}`;
}

function renderUpi(o) {
  const a = $('upiPay'), upiId = (o.upiId || shop.upiId || '').trim(), price = Number(o.price) || 0;
  if (!upiId || !upiId.includes('@') || price <= 0 || o.status === 'Rejected') return a.classList.add('hidden');
  a.href = 'upi://pay?' + new URLSearchParams({ pa: upiId, pn: o.shopName || shop.name || 'Print Shop', am: fmtMoney(price), cu: 'INR', tn: `Print #${String(o.tokenNo || 0).padStart(3, '0')}` }).toString();
  a.textContent = `${t('upiPay')} ₹${fmtMoney(price)}`; a.classList.remove('hidden');
}

function updateStatusCopy(status, reason) {
  const map = { Uploading: ['pendingText', false], Pending: ['pendingText', false], Approved: ['approvedText', false], PrintFailed: ['failedText', false], Printed: ['printedText', true], Done: ['printedText', true], Rejected: ['rejectedText', true] };
  const [key, stop] = map[status] || ['pendingText', false];
  $('statusText').textContent = t(key) + (status === 'Rejected' && reason ? ` (${reason})` : '');
  updateStatusStepper(status);
  return stop;
}

function saveOrderSession(o) {
  try {
    sessionStorage.setItem(storeKey(), JSON.stringify({
      orderId: o.orderId || o.id, token: o.token, tokenNo: o.tokenNo, price: o.price, status: o.status,
      file: o.file, fileCount: o.fileCount, items: o.items, shopName: o.shopName || shop.name,
      branchName: o.branchName || shop.branchName, upiId: o.upiId || shop.upiId, rejectedReason: o.rejectedReason || '',
    }));
  } catch {}
}

function showOrderCard(body, fromSubmit = false) {
  currentOrder = body; saveOrderSession(body); showView('status');
  const st = body.status || 'Pending';
  $('tokenNo').textContent = '#' + String(body.tokenNo || 0).padStart(3, '0');
  $('statusPrice').textContent = '₹' + fmtMoney(body.price);
  $('statusBadge').textContent = statusBadgeLabel(st); $('statusBadge').className = 'badge ' + st;
  $('statusTitle').textContent = t('sent'); $('pollNetNote').classList.add('hidden');
  updateStatusCopy(st, body.rejectedReason); renderBill(body); renderUpi(body);
  if (fromSubmit && voiceAutoConfirm) speakOrderToken(body);
  if (pollTimer) clearInterval(pollTimer);
  pollStatus(); pollTimer = setInterval(pollStatus, 5000);
}

async function pollStatus() {
  if (!currentOrder || !currentOrder.orderId || !currentOrder.token) return;
  try {
    const { res, data } = await fetchJson(`${SUPABASE_URL}/functions/v1/get-order?orderId=${encodeURIComponent(currentOrder.orderId)}&token=${encodeURIComponent(currentOrder.token)}`, { method: 'GET', headers: fnHeaders() }, 12000);
    if (res.status === 404) return resetForm();
    if (!res.ok) { $('pollNetNote').textContent = t('pollOffline'); return $('pollNetNote').classList.remove('hidden'); }
    $('pollNetNote').classList.add('hidden');
    currentOrder = Object.assign({}, currentOrder, data, { token: currentOrder.token });
    saveOrderSession(currentOrder);
    $('tokenNo').textContent = '#' + String(currentOrder.tokenNo || 0).padStart(3, '0');
    $('statusBadge').textContent = statusBadgeLabel(currentOrder.status); $('statusBadge').className = 'badge ' + currentOrder.status;
    $('statusPrice').textContent = '₹' + fmtMoney(currentOrder.price);
    renderBill(currentOrder); renderUpi(currentOrder);
    if (updateStatusCopy(currentOrder.status, currentOrder.rejectedReason) && pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  } catch { $('pollNetNote').textContent = t('pollOffline'); $('pollNetNote').classList.remove('hidden'); }
}

function disposeItem(it) {
  if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
  if (it.renderTask) try { it.renderTask.cancel(); } catch {}
  if (it.pdfTask) try { it.pdfTask.destroy(); } catch {}
}
function clearCart() { for (const it of cart) disposeItem(it); cart = []; }
function resetForm() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null; currentOrder = null; pendingUpload = null;
  lastCloudSubmittedSig = ''; lastCloudSubmittedOrder = null; cloudUploadCancelled = false;
  try { sessionStorage.removeItem(storeKey()); } catch {}
  $('upiPay').classList.add('hidden'); $('billLine').textContent = ''; $('pollNetNote').classList.add('hidden');
  $('file').value = ''; setProgress(false); clearCart(); renderCart(); msg(''); showView('form');
}

function updateItemLive(idx) {
  const it = cart[idx]; if (!it) return;
  const priceEl = document.querySelector(`[data-item-price="${idx}"]`); if (priceEl) priceEl.textContent = '₹' + fmtMoney(itemPrice(it));
  const sumEl = document.querySelector(`[data-item-summary="${idx}"]`); if (sumEl) sumEl.textContent = itemSummaryText(it);
  const rangeErrEl = document.querySelector(`[data-range-err="${idx}"]`); if (rangeErrEl) rangeErrEl.classList.toggle('hidden', !it.rangeError);
  const rangeInp = document.querySelector(`input[data-field="pageRange"][data-idx="${idx}"]`); if (rangeInp) rangeInp.classList.toggle('invalid', !!it.rangeError);
  const allBtn = document.querySelector(`button[data-range-all="${idx}"]`); if (allBtn) allBtn.classList.toggle('on', !String(it.pageRange || '').trim());
  updatePrice();
}

$('langSwitch').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-lang]');
  if (!btn || !T[btn.dataset.lang]) return;
  lang = btn.dataset.lang;
  try { localStorage.setItem(LANG_STORE_KEY, lang); } catch {}
  stopSpeech();
  applyLang();
});
$('voiceGuideBtn').addEventListener('click', () => {
  if (isSpeaking) return stopSpeech();
  voiceAutoConfirm = true;
  speakText(t('voiceGuideSpeech'), 'voiceToast', t('voiceSpeaking'));
});
$('speakTokenBtn').addEventListener('click', () => { if (currentOrder) speakOrderToken(currentOrder); });
$('file').addEventListener('change', () => { addFiles($('file').files); $('file').value = ''; });
$('fileList').addEventListener('input', (e) => {
  const inp = e.target.closest('input[data-field]'); if (!inp) return;
  const idx = parseInt(inp.dataset.idx, 10), it = cart[idx]; if (!it) return;
  pendingUpload = null;
  if (inp.dataset.field === 'pageRange') {
    it.pageRange = inp.value;
    const parsed = parsePageRange(it.pageRange, it.pages);
    it.rangeError = parsed.ok ? '' : parsed.error;
    return updateItemLive(idx);
  }
  it[inp.dataset.field] = clampInt(inp.value, 1, inp.dataset.field === 'copies' ? 500 : 2000, 1);
  const parsed = parsePageRange(it.pageRange, it.pages);
  it.rangeError = parsed.ok ? '' : parsed.error;
  updateItemLive(idx);
});
$('fileList').addEventListener('change', (e) => {
  const inp = e.target.closest('input[data-field]'); if (!inp || inp.dataset.field === 'pageRange') return;
  const it = cart[parseInt(inp.dataset.idx, 10)]; if (it) inp.value = it[inp.dataset.field];
});
$('fileList').addEventListener('click', (e) => {
  const rm = e.target.closest('button[data-rm]');
  if (rm) { pendingUpload = null; const x = cart.splice(parseInt(rm.dataset.rm, 10), 1)[0]; if (x) disposeItem(x); return renderCart(); }
  const col = e.target.closest('button[data-col]');
  if (col) { pendingUpload = null; const it = cart[parseInt(col.dataset.idx, 10)]; if (it) { it.colour = col.dataset.col; return renderCart(); } }
  const tog = e.target.closest('button[data-pdf-toggle]');
  if (tog) { const it = cart[parseInt(tog.dataset.pdfToggle, 10)]; if (it) { it.previewOpen = !it.previewOpen; return renderCart(); } }
  const prev = e.target.closest('button[data-pdf-prev]');
  if (prev) { const it = cart[parseInt(prev.dataset.pdfPrev, 10)]; if (it && it.previewPage > 1) { it.previewPage -= 1; return renderCart(); } }
  const next = e.target.closest('button[data-pdf-next]');
  if (next) { const it = cart[parseInt(next.dataset.pdfNext, 10)]; if (it && it.previewPage < it.detectedPages) { it.previewPage += 1; return renderCart(); } }
  const allBtn = e.target.closest('button[data-range-all]');
  if (allBtn) { pendingUpload = null; const it = cart[parseInt(allBtn.dataset.rangeAll, 10)]; if (it) { it.pageRange = ''; it.rangeError = ''; return renderCart(); } }
  const dup = e.target.closest('button[data-duplex]');
  if (dup) { pendingUpload = null; const it = cart[parseInt(dup.dataset.idx, 10)]; if (it) { it.duplex = dup.dataset.duplex === '1'; return renderCart(); } }
  const pps = e.target.closest('button[data-pps]');
  if (pps) { pendingUpload = null; const it = cart[parseInt(pps.dataset.idx, 10)]; if (it) { it.pagesPerSheet = clampInt(pps.dataset.pps, 1, 4, 1); return renderCart(); } }
  const fit = e.target.closest('button[data-fita4]');
  if (fit) { pendingUpload = null; const it = cart[parseInt(fit.dataset.fita4, 10)]; if (it) { it.fitA4 = !it.fitA4; return renderCart(); } }
  const scanBtn = e.target.closest('button[data-photo-enhance]');
  if (scanBtn) { pendingUpload = null; const it = cart[parseInt(scanBtn.dataset.photoEnhance, 10)]; if (it) { it.photoEnhance = !it.photoEnhance; return renderCart(); } }
});
$('sendBtn').addEventListener('click', send);
if ($('cancelUploadBtn')) {
  $('cancelUploadBtn').addEventListener('click', () => {
    cloudUploadCancelled = true;
    try { if (activeCloudXhr) activeCloudXhr.abort(); } catch {}
  });
}
if ($('retryUploadBtn')) $('retryUploadBtn').addEventListener('click', send);
$('retryBtn').addEventListener('click', () => { if (retryHandler) retryHandler(); });
$('errorBackBtn').addEventListener('click', () => { setProgress(false); showView('form'); });
$('refreshStatusBtn').addEventListener('click', pollStatus);
$('newOrder').addEventListener('click', resetForm);

applyLang();
loadShop();
