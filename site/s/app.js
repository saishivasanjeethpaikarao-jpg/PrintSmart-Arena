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
const MAX_FILE_BYTES = 100 * 1024 * 1024; // Cloud/4G cap (Edge Function + storage bucket enforce the same)
const MAX_FILES = 20;
const MAX_ATTEMPTS = 4;
const STALL_MS = 35000;
const LANG_STORE_KEY = 'psa_lang';

const T = {
  hi: {
    pageTitle: 'PrintSmart Arena — File bhejo, print karwao',
    loadingShop: 'Shop load ho rahi hai…', sendTitle: 'File bhejo', yourName: 'Aapka naam', namePh: 'Naam',
    phone: 'Phone (optional)', phonePh: 'Sirf order ke liye', file: 'Files (PDF / PPT / Word / Photo)',
    fileHint: 'PDF, PPT/PPTX, DOC/DOCX, Photos · max 100 MB/file', copies: 'Copies', pages: 'Pages',
    pagesHint: 'PPT/Word me kitne page hain? Pata na ho to 1 rakho — counter par check ho jayega.',
    officeNote: 'Tip: PPT/Word file ko PDF bana kar bhejna best hota hai.',
    bw: 'B/W', colour: 'Colour', rateFmt: 'B/W ₹{bw}/page · Colour ₹{colour}/page',
    price: 'Total Price', priceHint: 'Final price counter par confirm hoga.',
    send: 'Send to shop →', sending: 'Bhej rahe hain…', confirming: 'Order confirm ho raha hai…',
    uploadingFile: 'Upload {cur}/{tot} ({pct}%){suffix}', slowRetry: ' — slow network retry...',
    privacy: 'Print ke baad file delete ho jayegi. Phone number private rahega.',
    newOrder: 'Naya order', refresh: 'Status check karo', retry: 'Retry', backToForm: 'Wapas jao',
  newOrderConfirm: 'Purana order abhi chal raha hai. Naya order kholu?',
    footer: 'Payment counter par', chooseFile: 'Tap karke files chuno (1 ya zyada)', addMoreFiles: '+ Aur file jodo',
    badLinkTitle: 'Shop link galat hai', badLinkText: 'Counter par laga QR code dobara scan karo.',
    shopNotFoundTitle: 'Shop nahi mili', shopNotFoundText: 'Ye QR link valid nahi hai ya branch band hai.',
    netDropTitle: 'Internet ruk gaya', netDropLoad: 'Shop load nahi hui. Internet check karke Retry dabao.',
    netDropUpload: 'Network drop ho gaya. Retry dabao — bachi files wahin se shuru hongi.',
    pollOffline: 'Network kamzor hai — status check ho raha hai…', sent: 'Order shop tak pahunch gaya!',
    pendingText: 'Shop ne order liya. Paisa counter par do, print ke baad file le lo.',
    approvedText: 'Print ho raha hai… thoda ruko.', printedText: 'Print ho gaya! Counter se copy le lo.',
    failedText: 'Printer me dikkat aayi. Shop wale ko dikhao.', rejectedText: 'Order cancel hua. Naya order banao.',
    needFile: 'Kam se kam ek file chuno.', badSize: 'File 100 MB se badi hai', tooBigCloudWifi: 'File 100 MB se badi hai. Shop ke Wi-Fi par QR scan karke bhejo.',
    tooManyFiles: 'Ek baar me max 20 files bhej sakte ho.', badType: 'Sirf PDF, PPT/PPTX, DOC/DOCX, ya Photo bhejo.',
    badName: 'Apna naam likho.', failed: 'Kuch gadbad hui. Dobara try karo.',
    errTooBig: 'File 100 MB se badi hai', errType: 'Sirf PDF, PPT/PPTX, DOC/DOCX ya Photo file bhejo.',
    errTrial: 'Abhi online upload band hai — counter par contact karo.',
    errRate: 'Bahut zyada uploads. 1 minute ruk kar try karo.', token: 'Token', upiPay: 'UPI se paisa bhejo', totalLabel: 'Kul bill',
    readingPdf: 'PDF padh rahe hain…', badPdf: 'PDF kharab ya password-locked hai — sahi PDF chuno',
    fixErrors: 'Pehle galat PDF hatao ya page range theek karo.', waitPdf: 'PDF pages count ho rahe hain, ek second ruko.',
    previewShow: 'Preview', previewHide: 'Hide', pageRange: 'Page range', allPages: 'All',
    colourPages: 'Colour pages (optional)', colourPagesPh: 'jaise 2, 5-6',
    finishBinding: 'Binding', finishLamination: 'Lamination', finishStaple: 'Stapling', finishPhotoPaper: 'Photo paper',
    finishingLabel: 'Finishing', bulkTier: 'Bulk rate',
    badColourPages: 'Colour pages galat hain — page range ke andar rakho (e.g. 2, 5-6)',
    customRangePh: 'All (e.g. 1-5, 8)', badRange: 'Page range galat hai (e.g. 1-5, 8)',
    sides: 'Sides', oneSide: '1-Side', twoSide: '2-Side (Duplex)', perSheet: 'Per sheet', a4Fit: 'A4 Fit', noA4Fit: 'No A4 Fit',
    pgUnit: 'pg', sideUnit: 'sides', sheetUnit: 'sheets', duplexTag: 'duplex', filesLabel: 'files',
    cleanScan: 'Clean Doc / ID Scan', cleanScanTag: 'Scan Boost', cleanScanHint: 'ID card / notes ke liye B/W contrast boost',
    editPhoto: 'एडिट', editorTitle: 'फोटो एडिटर', editorRotateL: 'बाईं ओर घुमाएं', editorRotateR: 'दाईं ओर घुमाएं',
    editorFlipH: 'आड़ा पलटें', editorFlipV: 'खड़ा पलटें', editorZoomIn: 'ज़ूम इन', editorZoomOut: 'ज़ूम आउट', editorReset: 'रीसेट',
    editorBrightness: 'ब्राइटनेस', editorContrast: 'कंट्रास्ट', editorApply: 'लगाएं', editorCancel: 'रद्द',
    editorWorking: 'लगा रहे हैं…', editorFailed: 'फोटो एडिट नहीं हो पाई। दोबारा कोशिश करें।',
    voiceGuide: 'आवाज़ गाइड', voiceStop: 'Stop', voiceSpeakToken: 'Token suno',
    voiceUnsupported: 'Is browser me voice guide support nahi hai — neeche 1, 2, 3 steps follow karo.',
    voiceSpeaking: 'Step 1: Naam likho · Step 2: File chuno · Step 3: Send dabao',
    voiceGuideSpeech: 'Step 1: Apna naam likho. Step 2: File chuno — PDF, Word ya Photo. ID card ya photo ke liye Clean Doc Scan on karo. Step 3: Total price dekh kar Send to shop dabao.',
    voiceTokenSpeech: 'Order bhej diya gaya hai. Aapka token number {token} hai. Kul bill {price} rupaye hai. Counter par payment karein.',
    statusUploading: 'Uploading', statusPending: 'Pending', statusApproved: 'Print ho raha',
    statusPrinted: 'Print Ready', statusDone: 'Complete', statusPrintFailed: 'Printer Error', statusNeedsReview: 'Counter par check', statusRejected: 'Rejected',
    needsReviewText: 'Print beech me ruk gaya. Counter par staff se confirm karein.',
    stepSent: 'Bheja', stepPrinting: 'Printing', stepReady: 'Ready',
    filesDeletedConfirmed: 'Files delete ho gayi ✓ (cloud se hatayi gayi)',
    fileDeletesAfterPrint: 'Files {time} me auto-delete ho jayengi',
    fileDeletesSoon: 'Files abhi auto-delete hone wali hain',
    assignedToFmt: 'Aapka order {counter} par gaya hai',
    receiptBtn: 'Parchi',
    receiptTitle: 'Receipt / Parchi',
    receiptPrintBtn: 'Print / Save',
    receiptCloseBtn: 'Band karo',
    receiptPullHint: 'Neeche khinch kar faado',
    receiptFooter: 'Print ke baad files auto-delete · PrintSmart Arena',
  },
  en: {
    pageTitle: 'PrintSmart Arena — Send files, grab print',
    loadingShop: 'Loading shop…', sendTitle: 'Send your files', yourName: 'Your name', namePh: 'Name',
    phone: 'Phone (optional)', phonePh: 'Only for this order', file: 'Files (PDF / PPT / Word / Photo)',
    fileHint: 'PDF, PPT/PPTX, DOC/DOCX, Photos · max 100 MB/file', copies: 'Copies', pages: 'Pages',
    pagesHint: 'Not sure of PPT/Word page count? Keep 1 — the shop will check.',
    officeNote: 'Tip: Exporting PPT/Word as PDF prints fastest.',
    bw: 'B/W', colour: 'Colour', rateFmt: 'B/W ₹{bw}/page · Colour ₹{colour}/page',
    price: 'Total Price', priceHint: 'Final price is confirmed at the counter.',
    send: 'Send to shop →', sending: 'Sending…', confirming: 'Confirming order…',
    uploadingFile: 'Uploading {cur}/{tot} ({pct}%){suffix}', slowRetry: ' — slow network retry...',
    privacy: 'Files are deleted after printing. Your phone stays private.',
    newOrder: 'New order', refresh: 'Refresh status', retry: 'Retry', backToForm: 'Back to files',
  newOrderConfirm: 'Your current order is still running. Start a new order?',
    footer: 'Pay at the counter', chooseFile: 'Tap to choose files (1 or more)', addMoreFiles: '+ Add more files',
    badLinkTitle: 'Invalid shop link', badLinkText: 'Scan the QR code at the shop counter again.',
    shopNotFoundTitle: 'Shop not found', shopNotFoundText: 'This QR link is invalid or unavailable.',
    netDropTitle: 'Connection dropped', netDropLoad: 'Could not reach the shop. Check internet and tap Retry.',
    netDropUpload: 'Network dropped. Tap Retry to resume remaining files.',
    pollOffline: 'Weak signal — rechecking status…', sent: 'Order reached the shop!',
    pendingText: 'The shop has your order. Pay at the counter and collect the print.',
    approvedText: 'Printing… please wait.', printedText: 'Printed! Collect your copy at the counter.',
    failedText: 'Printer problem. Please show this to the shop.', rejectedText: 'Order rejected. Please make a new one.',
    needFile: 'Choose at least one file first.', badSize: 'File is over 100 MB', tooBigCloudWifi: 'File is over 100 MB. Scan the shop QR on shop Wi-Fi to send it.',
    tooManyFiles: 'Maximum 20 files per order.', badType: 'Only PDF, PPT/PPTX, DOC/DOCX, or Images.',
    badName: 'Please enter your name.', failed: 'Something went wrong. Please try again.',
    errTooBig: 'File is over 100 MB', errType: 'Only PDF, PPT/PPTX, DOC/DOCX or Image files.',
    errTrial: 'Online uploads are paused — please ask at the counter.',
    errRate: 'Too many uploads. Wait a minute and try again.', token: 'Token', upiPay: 'Pay with UPI', totalLabel: 'Total bill',
    readingPdf: 'Reading PDF…', badPdf: 'PDF is corrupt or password-locked — choose a valid PDF',
    fixErrors: 'Please remove invalid PDFs or fix the page range first.', waitPdf: 'Still reading PDF pages, please wait.',
    previewShow: 'Preview', previewHide: 'Hide', pageRange: 'Page range', allPages: 'All',
    colourPages: 'Colour pages (optional)', colourPagesPh: 'e.g. 2, 5-6',
    finishBinding: 'Binding', finishLamination: 'Lamination', finishStaple: 'Stapling', finishPhotoPaper: 'Photo paper',
    finishingLabel: 'Finishing', bulkTier: 'Bulk rate',
    badColourPages: 'Invalid colour pages — keep them inside the page range (e.g. 2, 5-6)',
    customRangePh: 'All (e.g. 1-5, 8)', badRange: 'Invalid page range (e.g. 1-5, 8)',
    sides: 'Sides', oneSide: '1-Side', twoSide: '2-Side (Duplex)', perSheet: 'Per sheet', a4Fit: 'A4 Fit', noA4Fit: 'No A4 Fit',
    pgUnit: 'pg', sideUnit: 'sides', sheetUnit: 'sheets', duplexTag: 'duplex', filesLabel: 'files',
    cleanScan: 'Clean Doc / ID Scan', cleanScanTag: 'Scan Boost', cleanScanHint: 'High-contrast B/W look for IDs & notes',
    editPhoto: 'Edit', editorTitle: 'Photo Editor', editorRotateL: 'Rotate left', editorRotateR: 'Rotate right',
    editorFlipH: 'Flip horizontal', editorFlipV: 'Flip vertical', editorZoomIn: 'Zoom in', editorZoomOut: 'Zoom out', editorReset: 'Reset',
    editorBrightness: 'Brightness', editorContrast: 'Contrast', editorApply: 'Apply', editorCancel: 'Cancel',
    editorWorking: 'Applying…', editorFailed: 'Could not edit this photo. Please try again.',
    voiceGuide: 'Voice Guide', voiceStop: 'Stop', voiceSpeakToken: 'Speak Token',
    voiceUnsupported: 'Voice guide is not supported in this browser — follow steps 1, 2, 3 below.',
    voiceSpeaking: 'Step 1: Enter name · Step 2: Pick files · Step 3: Tap Send to shop',
    voiceGuideSpeech: 'Step 1: Enter your name. Step 2: Tap to choose your PDF, document, or photo. For ID cards or photos, turn on Clean Doc Scan. Step 3: Check the total rupees and tap Send to shop.',
    voiceTokenSpeech: 'Order sent. Your token number is {token}. Total amount is {price} rupees. Please pay at the counter.',
    statusUploading: 'Uploading', statusPending: 'Pending', statusApproved: 'Printing',
    statusPrinted: 'Ready', statusDone: 'Collected', statusPrintFailed: 'Printer Issue', statusNeedsReview: 'Check at Counter', statusRejected: 'Rejected',
    needsReviewText: 'Print was interrupted. Please confirm with staff at the counter.',
    stepSent: 'Sent', stepPrinting: 'Printing', stepReady: 'Ready',
    filesDeletedConfirmed: 'Files deleted ✓ (removed from cloud)',
    fileDeletesAfterPrint: 'Files auto-delete in {time} (privacy protection)',
    fileDeletesSoon: 'Files scheduled for auto-delete now',
    assignedToFmt: 'Sent to {counter}',
    receiptBtn: 'Receipt',
    receiptTitle: 'Receipt / Parchi',
    receiptPrintBtn: 'Print / Save',
    receiptCloseBtn: 'Close',
    receiptPullHint: 'Pull to tear',
    receiptFooter: 'Files auto-delete after print · PrintSmart Arena',
  },
  te: {
    pageTitle: 'PrintSmart Arena — ఫైల్ పంపండి, ప్రింట్ తీసుకోండి',
    loadingShop: 'షాప్ వివరాలు లోడ్ అవుతున్నాయి…', sendTitle: 'ఫైల్స్ పంపండి', yourName: 'మీ పేరు', namePh: 'పేరు',
    phone: 'ఫోన్ (ఐచ్ఛికం)', phonePh: 'ఆర్డర్ కోసం మాత్రమే', file: 'ఫైల్స్ (PDF / PPT / Word / Photo)',
    fileHint: 'PDF, PPT/PPTX, DOC/DOCX, ఫోటోలు · ఫైల్ గరిష్టంగా 100 MB', copies: 'కాపీలు', pages: 'పేజీలు',
    pagesHint: 'PPT/Word లో ఎన్ని పేజీలు ఉన్నాయో తెలియకపోతే 1 ఉంచండి — కౌంటర్‌లో చెక్ చేస్తారు.',
    officeNote: 'చిట్కా: PPT/Word ను PDF గా మార్చి పంపితే వేగంగా ప్రింట్ అవుతుంది.',
    bw: 'B/W', colour: 'కలర్', rateFmt: 'B/W ₹{bw}/పేజీ · కలర్ ₹{colour}/పేజీ',
    price: 'మొత్తం ధర', priceHint: 'తుది ధర కౌంటర్‌లో నిర్ధారించబడుతుంది.',
    send: 'షాప్‌కు పంపండి →', sending: 'పంపుతున్నాము…', confirming: 'ఆర్డర్ నిర్ధారిస్తున్నాము…',
    uploadingFile: 'అప్‌లోడ్ {cur}/{tot} ({pct}%){suffix}', slowRetry: ' — నెట్‌వర్క్ మందగించింది, మళ్లీ ప్రయత్నిస్తోంది…',
    privacy: 'ప్రింట్ పూర్తయ్యాక ఫైల్స్ తొలగించబడతాయి. మీ ఫోన్ నంబర్ గోప్యంగా ఉంటుంది.',
    newOrder: 'కొత్త ఆర్డర్', refresh: 'స్టేటస్ చెక్ చేయండి', retry: 'మళ్లీ ప్రయత్నించండి', backToForm: 'ఫైల్స్‌కు వెళ్లండి',
  newOrderConfirm: 'మీ ప్రస్తుత ఆర్డర్ ఇంకా నడుస్తోంది. కొత్త ఆర్డర్ తెరవాలా?',
    footer: 'కౌంటర్ వద్ద చెల్లించండి', chooseFile: 'ఫైల్స్ ఎంచుకోవడానికి ట్యాప్ చేయండి (1 లేదా ఎక్కువ)', addMoreFiles: '+ మరిన్ని ఫైల్స్ కలపండి',
    badLinkTitle: 'షాప్ లింక్ తప్పుగా ఉంది', badLinkText: 'కౌంటర్ వద్ద ఉన్న QR కోడ్‌ను మళ్లీ స్కాన్ చేయండి.',
    shopNotFoundTitle: 'షాప్ కనబడలేదు', shopNotFoundText: 'ఈ QR లింక్ చెల్లదు లేదా అందుబాటులో లేదు.',
    netDropTitle: 'ఇంటర్నెట్ నిలిచిపోయింది', netDropLoad: 'షాప్‌తో కనెక్షన్ కాలేదు. ఇంటర్నెట్ చెక్ చేసి మళ్లీ ప్రయత్నించండి.',
    netDropUpload: 'నెట్‌వర్క్ ఆగింది. మిగిలిన ఫైల్స్ పంపడానికి Retry నొక్కండి.',
    pollOffline: 'సిగ్నల్ బలహీనంగా ఉంది — స్టేటస్ చెక్ చేస్తున్నాము…', sent: 'ఆర్డర్ షాప్‌కు చేరింది!',
    pendingText: 'షాప్ మీ ఆర్డర్ తీసుకుంది. కౌంటర్‌లో చెల్లించి ప్రింట్ తీసుకోండి.',
    approvedText: 'ప్రింట్ అవుతోంది… దయచేసి వేచి ఉండండి.', printedText: 'ప్రింట్ పూర్తయింది! కౌంటర్ నుండి మీ కాపీ తీసుకోండి.',
    failedText: 'ప్రింటర్ సమస్య వచ్చింది. దయచేసి షాప్ వారికి చూపించండి.', rejectedText: 'ఆర్డర్ రద్దు అయింది. కొత్త ఆర్డర్ చేయండి.',
    needFile: 'కనీసం ఒక ఫైల్ ఎంచుకోండి.', badSize: 'ఫైల్ 100 MB కంటే పెద్దదిగా ఉంది', tooBigCloudWifi: 'ఫైల్ 100 MB కంటే పెద్దది. షాప్ Wi-Fiలో QR స్కాన్ చేసి పంపండి.',
    tooManyFiles: 'ఒకసారి గరిష్టంగా 20 ఫైల్స్ మాత్రమే పంపగలరు.', badType: 'కేవలం PDF, PPT/PPTX, DOC/DOCX లేదా ఫోటోలు పంపండి.',
    badName: 'దయచేసి మీ పేరు రాయండి.', failed: 'ఏదో లోపం జరిగింది. మళ్లీ ప్రయత్నించండి.',
    errTooBig: 'ఫైల్ 100 MB కంటే పెద్దది', errType: 'కేవలం PDF, PPT/PPTX, DOC/DOCX లేదా ఫోటో ఫైల్స్ మాత్రమే.',
    errTrial: 'ఆన్‌లైన్ అప్‌లోడ్ తాత్కాలికంగా ఆపబడింది — కౌంటర్‌లో అడగండి.',
    errRate: 'చాలా ఎక్కువ అప్‌లోడ్లు అయ్యాయి. 1 నిమిషం ఆగి ప్రయత్నించండి.', token: 'టోకెన్', upiPay: 'UPI తో చెల్లించండి', totalLabel: 'మొత్తం బిల్',
    readingPdf: 'PDF చదువుతోంది…', badPdf: 'PDF పాడైంది లేదా పాస్‌వర్డ్ లాక్ ఉంది — సరైన PDF ఎంచుకోండి',
    fixErrors: 'ముందుగా తప్పు PDF తొలగించండి లేదా పేజీ రేంజ్ సరిచేయండి.', waitPdf: 'PDF పేజీలు లెక్కిస్తున్నాము, ఒక్క క్షణం ఆగండి.',
    previewShow: 'ప్రివ్యూ', previewHide: 'దాచు', pageRange: 'పేజీ రేంజ్', allPages: 'అన్నీ',
    colourPages: 'కలర్ పేజీలు (ఐచ్ఛికం)', colourPagesPh: 'ఉదా. 2, 5-6',
    finishBinding: 'బైండింగ్', finishLamination: 'లామినేషన్', finishStaple: 'స్టేపులింగ్', finishPhotoPaper: 'ఫోటో పేపర్',
    finishingLabel: 'ఫినిషింగ్', bulkTier: 'బల్క్ రేటు',
    badColourPages: 'కలర్ పేజీలు తప్పు — పేజీ రేంజ్ లోపల ఉంచండి (ఉదా. 2, 5-6)',
    customRangePh: 'అన్నీ (ఉదా. 1-5, 8)', badRange: 'పేజీ రేంజ్ తప్పుగా ఉంది (ఉదా. 1-5, 8)',
    sides: 'వైపులు', oneSide: '1-వైపు', twoSide: '2-వైపులా (డ్యూప్లెక్స్)', perSheet: 'షీట్‌కు', a4Fit: 'A4 ఫిట్', noA4Fit: 'A4 ఫిట్ లేదు',
    pgUnit: 'పేజీ', sideUnit: 'సైడ్లు', sheetUnit: 'షీట్లు', duplexTag: 'డ్యూప్లెక్స్', filesLabel: 'ఫైల్స్',
    cleanScan: 'క్లీన్ డాక్ / ఐడీ స్కాన్', cleanScanTag: 'స్కాన్ బూస్ట్', cleanScanHint: 'ఐడీ కార్డు / నోట్స్ కోసం స్పష్టమైన B/W కాంట్రాస్ట్',
    editPhoto: 'ఎడిట్', editorTitle: 'ఫోటో ఎడిటర్', editorRotateL: 'ఎడమవైపు తిప్పండి', editorRotateR: 'కుడివైపు తిప్పండి',
    editorFlipH: 'అడ్డంగా తిప్పండి', editorFlipV: 'నిలువుగా తిప్పండి', editorZoomIn: 'జూమ్ ఇన్', editorZoomOut: 'జూమ్ అవుట్', editorReset: 'రీసెట్',
    editorBrightness: 'బ్రైట్‌నెస్', editorContrast: 'కాంట్రాస్ట్', editorApply: 'అప్లై', editorCancel: 'రద్దు',
    editorWorking: 'అప్లై అవుతోంది…', editorFailed: 'ఫోటో ఎడిట్ కాలేదు. మళ్లీ ప్రయత్నించండి.',
    voiceGuide: 'వాయిస్ గైడ్', voiceStop: 'ఆపండి', voiceSpeakToken: 'టోకెన్ వినండి',
    voiceUnsupported: 'ఈ బ్రౌజర్‌లో వాయిస్ గైడ్ సపోర్ట్ లేదు — క్రింది 1, 2, 3 స్టెప్పులు చూడండి.',
    voiceSpeaking: 'స్టెప్ 1: పేరు రాయండి · స్టెప్ 2: ఫైల్స్ ఎంచుకోండి · స్టెప్ 3: పంపండి నొక్కండి',
    voiceGuideSpeech: 'స్టెప్ 1: మీ పేరు రాయండి. స్టెప్ 2: ఫైల్స్ ఎంచుకోండి — PDF, డాక్యుమెంట్ లేదా ఫోటో. ఐడీ కార్డు లేదా ఫోటో కోసం క్లీన్ డాక్ స్కాన్ ఆన్ చేయండి. స్టెప్ 3: మొత్తం ధర చూసి షాప్‌కు పంపండి బటన్ నొక్కండి.',
    voiceTokenSpeech: 'మీ ఆర్డర్ పంపబడింది. మీ టోకెన్ నంబర్ {token}. మొత్తం ధర {price} రూపాయలు. దయచేసి కౌంటర్‌లో చెల్లించండి.',
    statusUploading: 'అప్‌లోడ్', statusPending: 'పెండింగ్', statusApproved: 'ప్రింటింగ్',
    statusPrinted: 'రెడీ', statusDone: 'తీసుకున్నారు', statusPrintFailed: 'ప్రింటర్ ఎర్రర్', statusNeedsReview: 'కౌంటర్‌లో చెక్ చేయండి', statusRejected: 'రద్దు',
    needsReviewText: 'ప్రింట్ మధ్యలో ఆగిపోయింది. దయచేసి కౌంటర్‌లో సిబ్బందితో నిర్ధారించండి.',
    stepSent: 'పంపబడింది', stepPrinting: 'ప్రింటింగ్', stepReady: 'రెడీ',
    filesDeletedConfirmed: 'ఫైల్స్ తొలగించబడ్డాయి ✓ (క్లౌడ్ నుండి తీసివేయబడ్డాయి)',
    fileDeletesAfterPrint: 'ఫైల్స్ {time} లో ఆటో-డిలీట్ అవుతాయి',
    fileDeletesSoon: 'ఫైల్స్ త్వరలో ఆటో-డిలీట్ అవుతాయి',
    assignedToFmt: 'మీ ఆర్డర్ {counter} కు పంపబడింది',
    receiptBtn: 'రసీదు',
    receiptTitle: 'రసీదు / పర్చీ',
    receiptPrintBtn: 'ప్రింట్ / సేవ్',
    receiptCloseBtn: 'మూసివేయి',
    receiptPullHint: 'కిందకు లాగి చీల్చండి',
    receiptFooter: 'ప్రింట్ తర్వాత ఫైల్స్ ఆటో-డిలీట్ · PrintSmart Arena',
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

let branchId = '', shop = { name: 'Print Shop', branchName: '', bw: 2, colour: 10, upiId: '', theme: 'violet', dark: true, trialActive: true, finishing: {}, tiers: {}, counterLabel: '' };
let finishingSel = new Set();
let cart = [], pendingUpload = null, currentOrder = null, pollTimer = null, retryHandler = null, isSending = false, pdfJsPromise = null;
let voiceAutoConfirm = false, isSpeaking = false, voiceToastTimer = null;

function loadPdfJs() {
  if (!pdfJsPromise) {
    pdfJsPromise = import('/s/vendor/pdf.min.mjs').then((lib) => {
      if (lib && lib.GlobalWorkerOptions) lib.GlobalWorkerOptions.workerSrc = '/s/vendor/pdf.worker.min.mjs';
      return lib;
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
  // Mirrors app/public/app.js + server pricing.js exactly: bulk tiers are marginal
  // (pages above tierAfter at the tier rate, per copy-part), splitter splits the
  // selected page list into B/W and Colour parts priced separately.
  const parsed = parsePageRange(it.pageRange, it.pages);
  const baseList = parsed.ok && parsed.pages
    ? parsed.pages
    : Array.from({ length: it.pages }, (_, k) => k + 1);
  const selectedPages = baseList.length;
  const pps = [1, 2, 4].includes(it.pagesPerSheet) ? it.pagesPerSheet : 1;
  const sidesPerCopy = Math.ceil(selectedPages / pps);
  const totalSides = it.copies * sidesPerCopy;
  const sheets = it.duplex ? it.copies * Math.ceil(sidesPerCopy / 2) : totalSides;
  const tiers = shop.tiers || {};
  const tierAfter = Number(tiers.after) || 0;
  const tierRateFor = (isColour) => Number(isColour ? tiers.colour : tiers.bw) || 0;
  const partPrice = (n, rate, tierRate) =>
    tierAfter > 0 && tierRate > 0 && n > tierAfter ? tierAfter * rate + (n - tierAfter) * tierRate : n * rate;
  const rate = it.colour === 'colour' ? shop.colour : shop.bw;
  const basePrice = Math.round(totalSides * rate * 100) / 100;
  let price = Math.round(it.copies * partPrice(sidesPerCopy, rate, tierRateFor(it.colour === 'colour')) * 100) / 100;
  let mixed = null;
  if (it.isPdf && it.colour === 'bw' && String(it.colourPages || '').trim()) {
    const c = parsePageRange(it.colourPages, it.pages);
    if (c.ok && Array.isArray(c.pages)) {
      const baseSet = new Set(baseList);
      const colourList = c.pages.filter((pg) => baseSet.has(pg));
      const bwPages = selectedPages - colourList.length;
      if (colourList.length) {
        price = Math.round(it.copies * (
          partPrice(Math.ceil(bwPages / pps), shop.bw, tierRateFor(false)) +
          partPrice(Math.ceil(colourList.length / pps), shop.colour, tierRateFor(true))
        ) * 100) / 100;
        if (bwPages > 0) mixed = { bwPages, colourPages: colourList.length };
      }
    }
  }
  return { parsed, selectedPages, pps, totalSides, sheets, price, mixed, tierApplied: !mixed && price < basePrice };
}

function colourRangeError(it) {
  if (!it.isPdf || it.colour !== 'bw' || !String(it.colourPages || '').trim()) return '';
  const parsed = parsePageRange(it.pageRange, it.pages);
  const baseList = parsed.ok && parsed.pages ? parsed.pages : Array.from({ length: it.pages }, (_, k) => k + 1);
  const c = parsePageRange(it.colourPages, it.pages);
  if (!c.ok || !Array.isArray(c.pages)) return 'badColourPages';
  const baseSet = new Set(baseList);
  return c.pages.some((pg) => !baseSet.has(pg)) ? 'badColourPages' : '';
}

const itemPrice = (it) => itemCalc(it).price;
const totalPrice = () => Math.round(cart.reduce((s, it) => s + itemPrice(it), 0) * 100) / 100;

function finishingTotal() {
  const prices = shop.finishing || {};
  let sum = 0;
  for (const id of finishingSel) sum += Number(prices[id]) || 0;
  return Math.round(sum * 100) / 100;
}

function renderFinishing() {
  const box = $('finishingBox');
  if (!box) return;
  const prices = shop.finishing || {};
  const rows = [
    ['binding', t('finishBinding')],
    ['lamination', t('finishLamination')],
    ['staple', t('finishStaple')],
    ['photoPaper', t('finishPhotoPaper')],
  ].filter(([id]) => Number(prices[id]) > 0);
  const head = box.querySelector('.finish-head');
  box.innerHTML = rows.length
    ? `${head ? head.outerHTML : `<div class="finish-head">${esc(t('finishingLabel'))}</div>`}` + rows.map(([id, label]) => `<label class="finish-check"><input type="checkbox" data-finish="${id}" ${finishingSel.has(id) ? 'checked' : ''}> <span>${label}</span> <b>₹${fmtMoney(prices[id])}</b></label>`).join('')
    : '';
  box.classList.toggle('hidden', !rows.length);
  updatePrice();
}
function itemSummaryText(it) {
  const c = itemCalc(it);
  const parts = [`${c.totalSides} ${t('sideUnit')}`, `${c.sheets} ${t('sheetUnit')}${it.duplex ? ' ' + t('duplexTag') : ''}`];
  if (c.pps > 1) parts.push(`${c.pps}/${t('pgUnit')}`);
  if (c.mixed) parts.push(`${c.mixed.bwPages} B/W + ${c.mixed.colourPages} ${t('colour')}`);
  if (c.tierApplied) parts.push(t('bulkTier'));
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
    needs_review: 'statusNeedsReview',
    Rejected: 'statusRejected',
  };
  return t(map[status] || 'statusPending');
}

function updateStatusStepper(status) {
  const wrap = $('statusSteps');
  if (!wrap) return;
  const steps = wrap.querySelectorAll('.step');
  const stage = status === 'Printed' || status === 'Done' ? 3 : status === 'Approved' || status === 'PrintFailed' || status === 'needs_review' ? 2 : 1;
  steps.forEach((el) => {
    const n = parseInt(el.dataset.step, 10);
    el.classList.remove('done', 'active', 'err');
    if (status === 'Rejected' || status === 'PrintFailed' || status === 'needs_review') {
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
function setProgress(vis, text, pct) {
  $('progressWrap').classList.toggle('hidden', !vis);
  if (!vis) return;
  const p = Math.max(0, Math.min(100, Math.round(pct || 0)));
  $('progressText').textContent = text || ''; $('progressPct').textContent = p + '%'; $('progressFill').style.width = p + '%';
}
function plainError(err, status) {
  if (status === 402) return t('errTrial');
  if (status === 429) return t('errRate');
  const e = String(err || '');
  if (/plan khatam|trial/i.test(e)) return t('errTrial');
  if (/too many|rate/i.test(e)) return t('errRate');
  if (/FILE_TOO_LARGE_CLOUD|too big|large|100 MB/i.test(e)) return t('tooBigCloudWifi');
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
  if (peNode('photoEditor')) peFillText();
  if (!$('trialBanner').classList.contains('hidden')) $('trialBanner').textContent = t('errTrial');
  renderCart();
  renderFinishing();
  if (currentOrder) {
    $('statusBadge').textContent = statusBadgeLabel(currentOrder.status || 'Pending');
    renderBill(currentOrder); renderUpi(currentOrder); renderCounterAssignment(currentOrder); renderPrivacyStatus(currentOrder); updateStatusCopy(currentOrder.status, currentOrder.rejectedReason);
  }
}

const updatePrice = () => {
  const finTotal = finishingTotal();
  const total = Math.round((totalPrice() + finTotal) * 100) / 100;
  $('price').textContent = '₹' + fmtMoney(total);
  const bd = $('priceBreakdown');
  if (!bd) return;
  if (!cart.length && !finishingSel.size) { bd.classList.add('hidden'); bd.textContent = ''; return; }
  let totalSides = 0, totalSheets = 0;
  for (const it of cart) { const c = itemCalc(it); totalSides += c.totalSides; totalSheets += c.sheets; }
  const finishBit = finishingSel.size ? ` · ${esc(t('finishingLabel'))} ₹${fmtMoney(finTotal)}` : '';
  bd.innerHTML = `<span>${cart.length} ${esc(t('filesLabel'))} · ${totalSides} ${esc(t('sideUnit'))} · ${totalSheets} ${esc(t('sheetUnit'))}${finishBit}</span><b>₹${fmtMoney(total)}</b>`;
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
    it.pdfLoading = false; it.pdfError = 'badPdf'; renderCart();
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
          <div class="scan-actions">
            <button type="button" class="p2-chip scan-pill edit-pill" data-edit-photo="${i}">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
              <span>${esc(t('editPhoto'))}</span>
            </button>
            <button type="button" class="p2-chip scan-pill${it.photoEnhance ? ' on' : ''}" data-photo-enhance="${i}" aria-pressed="${it.photoEnhance ? 'true' : 'false'}">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 4.3L18 9l-4.1 1.7L12 15l-1.9-4.3L6 9l4.1-1.7L12 3z"/><path d="M5 19l1-2 1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/></svg>
              <span>${esc(t('cleanScan'))}</span>
            </button>
          </div>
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
        ${it.isPdf && it.colour === 'bw' ? `<div class="p2-row"><span class="p2-lbl">${esc(t('colourPages'))}</span><div class="p2-range-wrap"><input type="text" data-field="colourPages" data-idx="${i}" class="${it.colourRangeError ? 'invalid' : ''}" value="${esc(it.colourPages || '')}" placeholder="${esc(t('colourPagesPh'))}"></div></div><div class="range-err${it.colourRangeError ? '' : ' hidden'}" data-colour-err="${i}">${esc(t('badColourPages'))}</div>` : ''}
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
    if (f.size > MAX_FILE_BYTES) { msg(t('tooBigCloudWifi'), 'bad'); continue; }
    const isImage = IMAGE_EXT.includes(ext), isPdf = ext === 'pdf';
    const item = {
      file: f, ext, isPdf, isImage, isOffice: OFFICE_EXT.includes(ext),
      previewUrl: isImage ? URL.createObjectURL(f) : '',
      copies: 1, pages: 1, colour: 'bw', pageRange: '', rangeError: '', colourPages: '', colourRangeError: '', duplex: false, pagesPerSheet: 1, fitA4: true, photoEnhance: false,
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
  shop = { id: d.id || branchId, name: d.shop_name || 'Print Shop', branchName: d.branch_name || '', bw: Number(d.bw) || 2, colour: Number(d.colour) || 10, upiId: d.upiId || '', theme: d.theme || 'violet', dark: d.dark !== false, trialActive: d.trialActive !== false, finishing: d.finishing || {}, tiers: d.tiers || {}, counterLabel: d.counterLabel || '' };
  document.body.className = `${shop.dark === false ? 'light' : 'dark'} theme-${THEMES.includes(shop.theme) ? shop.theme : 'violet'}`;
  $('shopName').textContent = shop.name;
  $('shopRates').textContent = fmt('rateFmt', { bw: fmtMoney(shop.bw), colour: fmtMoney(shop.colour) });
  const showBr = shop.branchName && shop.branchName.toLowerCase() !== 'main counter';
  $('branchTag').textContent = showBr ? shop.branchName : ''; $('branchTag').classList.toggle('hidden', !showBr);
  const paused = !shop.trialActive;
  $('trialBanner').textContent = paused ? t('errTrial') : ''; $('trialBanner').classList.toggle('hidden', !paused);
  $('sendBtn').disabled = paused;
  renderFinishing();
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
    let stallTimer = null;
    const resetStall = () => {
      if (stallTimer) clearTimeout(stallTimer);
      stallTimer = setTimeout(() => { try { xhr.abort(); } catch {} const e = new Error('Stalled'); e.retryable = true; reject(e); }, STALL_MS);
    };
    xhr.open('PUT', signedUrl.startsWith('/') ? SUPABASE_URL + signedUrl : signedUrl, true);
    xhr.setRequestHeader('apikey', SUPABASE_ANON_KEY); xhr.setRequestHeader('x-upsert', 'false');
    xhr.upload.onprogress = (ev) => { resetStall(); if (ev.lengthComputable && ev.total > 0) onProgress(Math.min(99, Math.round((ev.loaded / ev.total) * 100))); };
    xhr.onload = () => {
      if (stallTimer) clearTimeout(stallTimer);
      if (xhr.status >= 200 && xhr.status < 300) { onProgress(100); return resolve(); }
      const e = new Error('HTTP ' + xhr.status); e.status = xhr.status; e.retryable = xhr.status === 408 || xhr.status === 429 || xhr.status >= 500; reject(e);
    };
    xhr.onerror = () => { if (stallTimer) clearTimeout(stallTimer); const e = new Error('Network'); e.retryable = true; reject(e); };
    xhr.onabort = () => { if (stallTimer) clearTimeout(stallTimer); };
    const fd = new FormData(); fd.append('cacheControl', '3600'); fd.append('', file, file.name);
    resetStall(); xhr.send(fd);
  });
}

async function uploadFileWithRetry(file, uploadInfo, idx, total) {
  let lastErr = null;
  for (let a = 0; a < MAX_ATTEMPTS; a += 1) {
    const suffix = a > 0 ? t('slowRetry') : '';
    const onPct = (pct) => setProgress(true, fmt('uploadingFile', { cur: idx + 1, tot: total, pct, suffix }), ((idx + pct / 100) / total) * 100);
    onPct(0);
    try { await uploadSignedPut(uploadInfo.signedUrl, file, onPct); return; }
    catch (err) {
      lastErr = err;
      if (a > 0 && err.status === 409) return;
      if (!err.retryable || a === MAX_ATTEMPTS - 1) throw err;
      setProgress(true, fmt('uploadingFile', { cur: idx + 1, tot: total, pct: 0, suffix: t('slowRetry') }), (idx / total) * 100);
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

const cartSignature = () => JSON.stringify([branchId, $('customer').value.trim(), $('phone').value.trim(), [...finishingSel].sort(), cart.map((it) => [it.file.name, it.file.size, it.copies, it.pages, it.colour, it.pageRange, it.colour === 'bw' ? String(it.colourPages || '') : '', it.duplex, it.pagesPerSheet, it.fitA4, !!it.photoEnhance])]);

async function send() {
  if (isSending || !branchId) return;
  if (!cart.length) return msg(t('needFile'), 'bad');
  if (cart.some((it) => it.pdfLoading)) return msg(t('waitPdf'), 'bad');
  if (cart.some((it) => it.pdfError || it.rangeError)) return msg(t('fixErrors'), 'bad');
  for (const it of cart) { it.colourRangeError = colourRangeError(it); if (it.colourRangeError) { renderCart(); return msg(t('badColourPages'), 'bad'); } }
  if (!$('customer').value.trim()) return msg(t('badName'), 'bad');
  isSending = true; $('sendBtn').disabled = true; showView('form'); msg('');
  const sig = cartSignature();
  if (!pendingUpload || pendingUpload.signature !== sig) pendingUpload = null;

  try {
    if (!pendingUpload) {
      setProgress(true, t('sending'), 3);
      let out;
      try {
        out = await fetchJson(`${SUPABASE_URL}/functions/v1/create-order`, {
          method: 'POST', headers: fnHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            branchId, customer: $('customer').value.trim(), phone: $('phone').value.trim(),
            finishing: [...finishingSel],
            items: cart.map((it) => Object.assign({
              name: it.file.name, size: it.file.size, copies: it.copies, pages: it.pages, colour: it.colour,
              pageRange: String(it.pageRange || '').trim(), duplex: !!it.duplex, pagesPerSheet: it.pagesPerSheet, fitA4: !!it.fitA4,
              photoEnhance: !!it.photoEnhance,
            }, it.colour === 'bw' && String(it.colourPages || '').trim() ? { colourPages: String(it.colourPages).trim() } : {}, it.detectedPages ? { detectedPages: it.detectedPages } : {})),
          }),
        }, 20000);
      } catch { setProgress(false); return showErrorCard(t('netDropTitle'), t('netDropUpload'), send, true); }
      const { res, data } = out;
      if (!res.ok) {
        setProgress(false);
        if (res.status === 402) { shop.trialActive = false; $('trialBanner').textContent = t('errTrial'); $('trialBanner').classList.remove('hidden'); return msg(t('errTrial'), 'bad'); }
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
        setProgress(false);
        if (err.status && err.status >= 400 && err.status < 500 && err.status !== 408 && err.status !== 429) { pendingUpload = null; return msg(plainError(err.message, err.status), 'bad'); }
        return showErrorCard(t('netDropTitle'), t('netDropUpload'), send, true);
      }
    }

    setProgress(true, t('confirming'), 100);
    let confirmed;
    try { confirmed = await confirmWithRetry(pendingUpload.orderId, pendingUpload.token); }
    catch { setProgress(false); return showErrorCard(t('netDropTitle'), t('netDropUpload'), send, true); }
    const orderView = Object.assign({}, confirmed, { orderId: confirmed.orderId || pendingUpload.orderId, token: pendingUpload.token });
    pendingUpload = null; setProgress(false); clearCart(); finishingSel.clear(); renderCart(); renderFinishing(); showOrderCard(orderView, true);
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
    const finIds = Array.isArray(o.finishing) ? o.finishing.map((f) => (typeof f === 'string' ? f : f && f.id) || '').filter(Boolean) : [];
    const finPrice = Number(o.finishingPrice) || 0;
    const finKeys = { binding: 'finishBinding', lamination: 'finishLamination', staple: 'finishStaple', photoPaper: 'finishPhotoPaper' };
    const finRow = finIds.length || finPrice > 0
      ? `<div><span>${esc(t('finishingLabel'))}${finIds.length ? ' — ' + esc(finIds.map((id) => t(finKeys[id] || id)).join(', ')) : ''}</span><b>₹${fmtMoney(finPrice)}</b></div>`
      : '';
    el.innerHTML = `<div class="bill-items">${rows}${finRow}</div>${items.length > 1 || finRow ? `<div class="bill-total"><span>${esc(t('totalLabel'))}</span><b>₹${fmtMoney(o.price)}</b></div>` : ''}`;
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
  const map = { Uploading: ['pendingText', false], Pending: ['pendingText', false], Approved: ['approvedText', false], PrintFailed: ['failedText', false], needs_review: ['needsReviewText', false], Printed: ['printedText', true], Done: ['printedText', true], Rejected: ['rejectedText', true] };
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
      assignedCounterId: o.assignedCounterId || '', assignedCounterName: o.assignedCounterName || '', assignedPrinterLabel: o.assignedPrinterLabel || '',
    }));
  } catch {}
}

function renderCounterAssignment(o) {
  const el = $('counterAssignNote');
  if (!el) return;
  if (!o || !o.assignedCounterName || o.status === 'Rejected') {
    el.classList.add('hidden');
    el.textContent = '';
    return;
  }
  const c = o.assignedPrinterLabel && !String(o.assignedCounterName).includes(o.assignedPrinterLabel)
    ? `${o.assignedCounterName} · ${o.assignedPrinterLabel}`
    : o.assignedCounterName;
  el.textContent = fmt('assignedToFmt', { counter: c });
  el.className = 'counter-pill';
}

let privacyTimer = null;

function formatCountdownMs(ms) {
  const mins = Math.max(0, Math.ceil(ms / 60000));
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
  }
  return `${mins}m`;
}

function renderPrivacyStatus(o) {
  const el = $('filePrivacyNote');
  if (!el) return;
  if (!o) { el.classList.add('hidden'); el.textContent = ''; return; }
  if (o.fileDeleted) { el.textContent = t('filesDeletedConfirmed'); el.className = 'privacy-pill deleted'; return; }
  const maxAt = o.expiresAt ? Date.parse(o.expiresAt) : (Date.now() + 24 * 3600000);
  const rem = maxAt - Date.now();
  el.textContent = rem <= 30000 ? t('fileDeletesSoon') : fmt('fileDeletesAfterPrint', { time: formatCountdownMs(rem) });
  el.className = 'privacy-pill';
}

function showOrderCard(body, fromSubmit = false) {
  currentOrder = body; saveOrderSession(body); showView('status');
  const st = body.status || 'Pending';
  $('tokenNo').textContent = '#' + String(body.tokenNo || 0).padStart(3, '0');
  $('statusPrice').textContent = '₹' + fmtMoney(body.price);
  $('statusBadge').textContent = statusBadgeLabel(st); $('statusBadge').className = 'badge ' + st;
  $('statusTitle').textContent = t('sent'); $('pollNetNote').classList.add('hidden');
  updateStatusCopy(st, body.rejectedReason); renderBill(body); renderUpi(body); renderCounterAssignment(body); renderPrivacyStatus(body);
  if (privacyTimer) clearInterval(privacyTimer);
  privacyTimer = setInterval(() => { if (currentOrder) renderPrivacyStatus(currentOrder); }, 30000);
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
    renderBill(currentOrder); renderUpi(currentOrder); renderCounterAssignment(currentOrder); renderPrivacyStatus(currentOrder);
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
  if (privacyTimer) clearInterval(privacyTimer);
  pollTimer = null; privacyTimer = null; currentOrder = null; pendingUpload = null;
  renderCounterAssignment(null);
  renderPrivacyStatus(null);
  try { sessionStorage.removeItem(storeKey()); } catch {}
  $('upiPay').classList.add('hidden'); $('billLine').textContent = ''; $('pollNetNote').classList.add('hidden');
  $('file').value = ''; setProgress(false); clearCart(); finishingSel.clear(); renderCart(); renderFinishing(); msg(''); showView('form');
}

function updateItemLive(idx) {
  const it = cart[idx]; if (!it) return;
  const priceEl = document.querySelector(`[data-item-price="${idx}"]`); if (priceEl) priceEl.textContent = '₹' + fmtMoney(itemPrice(it));
  const sumEl = document.querySelector(`[data-item-summary="${idx}"]`); if (sumEl) sumEl.textContent = itemSummaryText(it);
  const rangeErrEl = document.querySelector(`[data-range-err="${idx}"]`); if (rangeErrEl) rangeErrEl.classList.toggle('hidden', !it.rangeError);
  const colourErrEl = document.querySelector(`[data-colour-err="${idx}"]`); if (colourErrEl) colourErrEl.classList.toggle('hidden', !it.colourRangeError);
  const colourInp = document.querySelector(`input[data-field="colourPages"][data-idx="${idx}"]`); if (colourInp) colourInp.classList.toggle('invalid', !!it.colourRangeError);
  const rangeInp = document.querySelector(`input[data-field="pageRange"][data-idx="${idx}"]`); if (rangeInp) rangeInp.classList.toggle('invalid', !!it.rangeError);
  const allBtn = document.querySelector(`button[data-range-all="${idx}"]`); if (allBtn) allBtn.classList.toggle('on', !String(it.pageRange || '').trim());
  updatePrice();
}

// ---------- Built-in photo editor (Cropper.js 1.6.2, MIT, vendored offline) ----------
const PE_MAX_EDGE = 4096;
let peState = null;

function peNode(id) { return document.getElementById(id); }

function ensurePhotoEditor() {
  if (peNode('photoEditor')) return peNode('photoEditor');
  const root = document.createElement('div');
  root.id = 'photoEditor';
  root.className = 'photo-editor hidden';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.innerHTML = `
    <div class="pe-backdrop" data-pe-close></div>
    <div class="pe-sheet">
      <div class="pe-head">
        <b data-pe-i18n="editorTitle"></b>
        <button type="button" class="pe-x" data-pe-close aria-label="Close">×</button>
      </div>
      <div class="pe-stage" id="peStage"></div>
      <div class="pe-tools">
        <button type="button" class="pe-tool" data-pe-act="rotateL" data-pe-aria="editorRotateL">⟲</button>
        <button type="button" class="pe-tool" data-pe-act="rotateR" data-pe-aria="editorRotateR">⟳</button>
        <button type="button" class="pe-tool" data-pe-act="flipH" data-pe-aria="editorFlipH">⇆</button>
        <button type="button" class="pe-tool" data-pe-act="flipV" data-pe-aria="editorFlipV">⇅</button>
        <button type="button" class="pe-tool" data-pe-act="zoomIn" data-pe-aria="editorZoomIn">＋</button>
        <button type="button" class="pe-tool" data-pe-act="zoomOut" data-pe-aria="editorZoomOut">−</button>
        <button type="button" class="pe-tool" data-pe-act="reset" data-pe-aria="editorReset">↺</button>
      </div>
      <div class="pe-sliders">
        <label><span data-pe-i18n="editorBrightness"></span><input id="peBrightness" type="range" min="50" max="150" step="1" value="100"></label>
        <label><span data-pe-i18n="editorContrast"></span><input id="peContrast" type="range" min="50" max="150" step="1" value="100"></label>
      </div>
      <div class="pe-actions">
        <button type="button" class="ghost" data-pe-close data-pe-i18n="editorCancel"></button>
        <button type="button" class="send" id="peApply" data-pe-i18n="editorApply"></button>
      </div>
    </div>`;
  document.body.appendChild(root);
  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-pe-close]')) return closePhotoEditor();
    const act = e.target.closest('[data-pe-act]');
    if (act) peAction(act.dataset.peAct);
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closePhotoEditor();
  });
  peNode('peApply').addEventListener('click', applyPhotoEditor);
  peNode('peBrightness').addEventListener('input', pePreviewTone);
  peNode('peContrast').addEventListener('input', pePreviewTone);
  return root;
}

function peFillText() {
  const root = peNode('photoEditor');
  if (!root) return;
  root.querySelectorAll('[data-pe-i18n]').forEach((el) => { el.textContent = t(el.dataset.peI18n); });
  root.querySelectorAll('[data-pe-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.peAria)); });
}

function pePreviewTone() {
  const stage = peNode('peStage');
  if (!stage) return;
  const b = Number(peNode('peBrightness').value) || 100;
  const c = Number(peNode('peContrast').value) || 100;
  const container = stage.querySelector('.cropper-container');
  if (container) container.style.filter = b === 100 && c === 100 ? '' : `brightness(${b}%) contrast(${c}%)`;
}

function peAction(act) {
  const st = peState;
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
    peNode('peBrightness').value = 100;
    peNode('peContrast').value = 100;
    pePreviewTone();
  }
}

function openPhotoEditor(idx, onApply, maxBytes) {
  const it = cart[idx];
  if (!it || !it.isImage) return;
  ensurePhotoEditor();
  if (peState) closePhotoEditor();
  peFillText();
  const stage = peNode('peStage');
  peNode('peBrightness').value = 100;
  peNode('peContrast').value = 100;
  stage.innerHTML = '';
  const img = document.createElement('img');
  img.alt = '';
  stage.appendChild(img);
  const state = {
    url: URL.createObjectURL(it.file),
    cropper: null,
    onApply,
    maxBytes,
    itType: it.file.type,
    fileName: it.file.name,
  };
  peState = state;
  img.onload = () => {
    if (peState !== state) return;
    state.cropper = new Cropper(img, {
      viewMode: 1,
      dragMode: 'move',
      autoCropArea: 0.9,
      background: false,
      checkOrientation: true,
      responsive: true,
      toggleDragModeOnDblclick: false,
    });
  };
  img.onerror = () => {
    if (peState !== state) return;
    msg(t('editorFailed'), 'bad');
    closePhotoEditor();
  };
  img.src = state.url;
  peNode('photoEditor').classList.remove('hidden');
  document.body.classList.add('pe-open');
  peNode('peApply').focus();
}

function closePhotoEditor() {
  const st = peState;
  peState = null;
  if (st) {
    try { if (st.cropper) st.cropper.destroy(); } catch {}
    if (st.url) URL.revokeObjectURL(st.url);
  }
  const root = peNode('photoEditor');
  if (root) root.classList.add('hidden');
  const stage = peNode('peStage');
  if (stage) stage.innerHTML = '';
  document.body.classList.remove('pe-open');
}

function peCanvasBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), type, quality));
}

function peApplyTone(canvas, brightness, contrast) {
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

async function peExportBlob(canvas, srcType, maxBytes) {
  const preferPng = /png|gif|webp/i.test(srcType || '');
  let blob = await peCanvasBlob(canvas, preferPng ? 'image/png' : 'image/jpeg', 0.92);
  if (blob && blob.size <= maxBytes) return blob;
  const flat = document.createElement('canvas');
  flat.width = canvas.width;
  flat.height = canvas.height;
  const fctx = flat.getContext('2d');
  fctx.fillStyle = '#ffffff';
  fctx.fillRect(0, 0, flat.width, flat.height);
  fctx.drawImage(canvas, 0, 0);
  let q = 0.9;
  blob = await peCanvasBlob(flat, 'image/jpeg', q);
  while (blob && blob.size > maxBytes && q > 0.6) {
    q -= 0.1;
    blob = await peCanvasBlob(flat, 'image/jpeg', q);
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
    blob = await peCanvasBlob(current, 'image/jpeg', 0.85);
  }
  return blob;
}

async function applyPhotoEditor() {
  const st = peState;
  if (!st || !st.cropper) return;
  const btn = peNode('peApply');
  if (btn) { btn.disabled = true; btn.textContent = t('editorWorking'); }
  try {
    const canvas = st.cropper.getCroppedCanvas({ maxWidth: PE_MAX_EDGE, maxHeight: PE_MAX_EDGE, imageSmoothingEnabled: true, imageSmoothingQuality: 'high' });
    if (!canvas || !canvas.width || !canvas.height) throw new Error('empty canvas');
    peApplyTone(canvas, Number(peNode('peBrightness').value) || 100, Number(peNode('peContrast').value) || 100);
    const blob = await peExportBlob(canvas, st.itType, st.maxBytes);
    if (!blob) throw new Error('no blob');
    const ext = blob.type === 'image/png' ? 'png' : 'jpg';
    const base = String(st.fileName || 'photo').replace(/\.[^.]+$/, '') || 'photo';
    const file = new File([blob], `${base}-edited.${ext}`, { type: blob.type, lastModified: Date.now() });
    const apply = st.onApply;
    closePhotoEditor();
    if (apply) apply(file, blob);
  } catch {
    msg(t('editorFailed'), 'bad');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = t('editorApply'); }
  }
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
if ($('finishingBox')) {
  $('finishingBox').addEventListener('change', (e) => {
    const inp = e.target.closest('input[data-finish]');
    if (!inp) return;
    pendingUpload = null;
    if (inp.checked) finishingSel.add(inp.dataset.finish);
    else finishingSel.delete(inp.dataset.finish);
    updatePrice();
  });
}
$('file').addEventListener('change', () => { addFiles($('file').files); $('file').value = ''; });
$('fileList').addEventListener('input', (e) => {
  const inp = e.target.closest('input[data-field]'); if (!inp) return;
  const idx = parseInt(inp.dataset.idx, 10), it = cart[idx]; if (!it) return;
  pendingUpload = null;
  if (inp.dataset.field === 'pageRange') {
    it.pageRange = inp.value;
    const parsed = parsePageRange(it.pageRange, it.pages);
    it.rangeError = parsed.ok ? '' : parsed.error;
    it.colourRangeError = colourRangeError(it);
    return updateItemLive(idx);
  }
  if (inp.dataset.field === 'colourPages') {
    it.colourPages = inp.value;
    it.colourRangeError = colourRangeError(it);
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
  const editPhotoBtn = e.target.closest('button[data-edit-photo]');
  if (editPhotoBtn) {
    const idx = parseInt(editPhotoBtn.dataset.editPhoto, 10);
    return openPhotoEditor(idx, (file, blob) => {
      const it = cart[idx];
      if (!it) return;
      if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
      it.file = file;
      it.ext = (file.name.split('.').pop() || '').toLowerCase();
      it.previewUrl = URL.createObjectURL(blob);
      it.previewOpen = true;
      pendingUpload = null;
      renderCart();
    }, MAX_FILE_BYTES);
  }
});
$('sendBtn').addEventListener('click', send);
$('retryBtn').addEventListener('click', () => { if (retryHandler) retryHandler(); });
$('errorBackBtn').addEventListener('click', () => { setProgress(false); showView('form'); });
$('refreshStatusBtn').addEventListener('click', pollStatus);
let cloudReceiptInstance = null;
function openCloudReceipt() {
  if (!currentOrder || !window.PrintSmartReceipt || !$('receiptModal') || !$('receiptPrinterMount')) return;
  if (cloudReceiptInstance) { cloudReceiptInstance.destroy(); cloudReceiptInstance = null; }
  const rawItems = Array.isArray(currentOrder.items) && currentOrder.items.length ? currentOrder.items : [currentOrder];
  const items = rawItems.map((it) => ({
    name: `${it.file || currentOrder.file || 'Print'} (${it.colour || 'B/W'})`,
    quantity: Number(it.copies) || 1,
    price: (Number(it.price) || 0) / Math.max(1, Number(it.copies) || 1),
    lineTotal: Number(it.price) || 0,
  }));
  const finishing = Array.isArray(currentOrder.finishing)
    ? currentOrder.finishing.map((f) => ({ id: f.id, label: f.id, price: Number(f.price) || 0 }))
    : [];
  $('receiptModal').classList.remove('hidden');
  cloudReceiptInstance = window.PrintSmartReceipt.mount($('receiptPrinterMount'), {
    store: currentOrder.shopName || shop.name || 'PrintSmart Arena',
    address: currentOrder.branchName || '',
    counter: currentOrder.assignedCounterName || currentOrder.counterLabel || '',
    date: currentOrder.created ? new Date(currentOrder.created).toLocaleString() : new Date().toLocaleString(),
    orderNumber: String(currentOrder.tokenNo || 0).padStart(3, '0'),
    paymentMethod: 'Counter',
    items,
    finishing,
    totalOverride: Number(currentOrder.price || currentOrder.totalPrice) || 0,
    currency: '₹',
    autoPrint: true,
    labels: {
      pullToTear: t('receiptPullHint'),
      footerNote: t('receiptFooter'),
    },
  });
}
function closeCloudReceipt() {
  if ($('receiptModal')) $('receiptModal').classList.add('hidden');
  if (cloudReceiptInstance) { cloudReceiptInstance.destroy(); cloudReceiptInstance = null; }
}
$('viewReceiptBtn')?.addEventListener('click', openCloudReceipt);
$('receiptModalClose')?.addEventListener('click', closeCloudReceipt);
$('receiptModalDone')?.addEventListener('click', closeCloudReceipt);
$('receiptModal')?.addEventListener('click', (e) => { if (e.target === $('receiptModal')) closeCloudReceipt(); });
$('receiptPrintBtn')?.addEventListener('click', () => {
  document.body.classList.add('psr-printing-now');
  window.print();
  setTimeout(() => document.body.classList.remove('psr-printing-now'), 500);
});
window.addEventListener('online', () => {
  const errEl = $('errorCard');
  if (errEl && !errEl.classList.contains('hidden') && retryHandler && !isSending) {
    setTimeout(() => {
      if ($('errorCard') && !$('errorCard').classList.contains('hidden') && retryHandler && !isSending) retryHandler();
    }, 600);
  }
  if (currentOrder && pollTimer) pollStatus();
});
$('newOrder').addEventListener('click', () => {
  const active = currentOrder && !['Done', 'Rejected'].includes(currentOrder.status);
  if (active && !confirm(t('newOrderConfirm'))) return;
  resetForm();
});

applyLang();
loadShop();
