// PrintSmart Arena customer multi-file upload & status tracker (P3: EN/HI/TE, Voice Guide, Scan Boost).
'use strict';

const $ = (id) => document.getElementById(id);

const T = {
  hi: {
    pageTitle: 'PrintSmart Arena — File bhejo, print karwao',
    sendTitle: 'File bhejo',
    yourName: 'Aapka naam',
    namePh: 'Naam',
    phone: 'Phone (optional)',
    phonePh: 'Sirf order ke liye',
    file: 'Files (PDF / PPT / Word / Photo)',
    fileHint: 'PDF, PPT/PPTX, DOC/DOCX, Photos · Shop Wi-Fi max 1 GB/file',
    copies: 'Copies',
    pages: 'Pages',
    pagesHint: 'PPT/Word me kitne page hain? Pata na ho to 1 rakho — counter par check ho jayega.',
    officeNote: 'Tip: PPT/Word file ko PDF bana kar bhejna sabse best hota hai.',
    bw: 'B/W',
    colour: 'Colour',
    rateFmt: 'B/W ₹{bw}/page · Colour ₹{colour}/page',
    price: 'Total Price',
    priceHint: 'Final price counter par confirm hoga.',
    send: 'Send to shop →',
    privacy: 'File print ke baad delete ho jayegi. Aapka phone number shop ke alawa kisi ko nahi dikhega.',
    newOrder: 'Naya order',
  newOrderConfirm: 'Purana order abhi chal raha hai. Naya order kholu?',
    refresh: 'Status check karo',
    trackOrder: 'Live Status ↗',
    backToUpload: 'Aur file bhejo →',
    footer: 'Payment counter par',
    chooseFile: 'Tap karke files chuno (1 ya zyada)',
    addMoreFiles: '+ Aur file jodo',
    shopClosed: 'Shop se connection nahi hai. Shop ke Wi-Fi me connect ho?',
    uploading: 'Upload ho raha hai…',
    sent: 'Order shop tak pahunch gaya!',
    pendingText: 'Shop ne order liya. Paisa counter par do, print ke baad file le lo.',
    approvedText: 'Print ho raha hai… thoda ruko.',
    printedText: 'Print ho gaya! Counter se apni copy le lo.',
    failedText: 'Printer me dikkat aayi. Shop wale ko dikhao.',
    rejectedText: 'Shop ne order mana kar diya. Naya order banao.',
    needFile: 'Kam se kam ek file chuno.',
    badSize: 'File 25 MB se badi hai',
    badTotalSize: 'Saari files milakar 55 MB se zyada hain. Thodi kam files bhejo.',
    tooManyFiles: 'Ek baar me max 20 files bhej sakte ho.',
    badType: 'Sirf PDF, PPT/PPTX, DOC/DOCX, ya Photo (JPG/PNG/WEBP/BMP/GIF) bhejo.',
    badName: 'Apna naam likho.',
    failed: 'Kuch gadbad hui. Dobara try karo.',
    errTooBig: 'File 25 MB se badi hai',
    errType: 'Sirf PDF, PPT/PPTX, DOC/DOCX ya Photo file bhejo.',
    errBroken: 'Koi file kharab lag rahi hai. Dusri file try karo.',
    errNoFile: 'Pehle file chuno.',
    errTrial: 'Abhi online upload band hai — counter par contact karo.',
    errRate: 'Bahut zyada uploads. 1 minute ruk kar try karo.',
    token: 'Token',
    upiPay: 'UPI se paisa bhejo',
    waReorderBtn: 'WhatsApp par dobara order karo',
    totalLabel: 'Kul bill',
    readingPdf: 'PDF padh rahe hain…',
    badPdf: 'PDF kharab ya password-locked hai — sahi PDF chuno',
    fixErrors: 'Pehle galat PDF hatao ya page range theek karo.',
    waitPdf: 'PDF pages count ho rahe hain, ek second ruko.',
    previewShow: 'Preview',
    previewHide: 'Hide',
    pageRange: 'Page range',
  colourPages: 'Colour pages (optional)',
  colourPagesPh: 'jaise 2, 5-6',
  finishBinding: 'Binding',
  finishLamination: 'Lamination',
  finishStaple: 'Stapling',
  finishPhotoPaper: 'Photo paper',
  finishingLabel: 'Finishing',
  bulkTier: 'Bulk rate',
    allPages: 'All',
    customRangePh: 'All (e.g. 1-5, 8)',
    badRange: 'Page range galat hai (e.g. 1-5, 8)',
    sides: 'Sides',
    oneSide: '1-Side',
    twoSide: '2-Side (Duplex)',
    perSheet: 'Per sheet',
    a4Fit: 'A4 Fit',
    noA4Fit: 'No A4 Fit',
    pgUnit: 'pg',
    sideUnit: 'sides',
    sheetUnit: 'sheets',
    duplexTag: 'duplex',
    cleanScan: 'Clean Doc / ID Scan',
    cleanScanTag: 'Scan Boost',
    cleanScanHint: 'ID card / notes ke liye B/W contrast boost',
    editPhoto: 'एडिट',
    editorTitle: 'फोटो एडिटर',
    editorRotateL: 'बाईं ओर घुमाएं',
    editorRotateR: 'दाईं ओर घुमाएं',
    editorFlipH: 'आड़ा पलटें',
    editorFlipV: 'खड़ा पलटें',
    editorZoomIn: 'ज़ूम इन',
    editorZoomOut: 'ज़ूम आउट',
    editorReset: 'रीसेट',
    editorBrightness: 'ब्राइटनेस',
    editorContrast: 'कंट्रास्ट',
    editorApply: 'लगाएं',
    editorCancel: 'रद्द',
    editorWorking: 'लगा रहे हैं…',
    editorFailed: 'फोटो एडिट नहीं हो पाई। दोबारा कोशिश करें।',
    voiceGuide: 'आवाज़ गाइड',
    voiceStop: 'Stop',
    voiceSpeakToken: 'Token suno',
    voiceUnsupported: 'Is browser me voice guide support nahi hai — neeche 1, 2, 3 steps follow karo.',
    voiceSpeaking: 'Step 1: Naam likho · Step 2: File chuno · Step 3: Send dabao',
    voiceGuideSpeech: 'Step 1: Apna naam likho. Step 2: File chuno — PDF, Word ya Photo. ID card ya photo ke liye Clean Doc Scan on karo. Step 3: Total price dekh kar Send to shop dabao.',
    voiceTokenSpeech: 'Order bhej diya gaya hai. Aapka token number {token} hai. Kul bill {price} rupaye hai. Counter par payment karein.',
    tooBigLan: 'File {size} hai — Shop Wi-Fi limit {limit} hai.',
    cancelUpload: 'Cancel',
    retry: 'Retry',
    uploadCancelled: 'Upload cancel kar diya.',
    uploadResuming: 'Jahan se ruka tha wahin se resume ho raha hai…',
    wifiDropRetry: 'Wi-Fi beech me ruk gaya. Retry dabao — wahin se resume hoga.',
    verifyingSha: 'File verify ho rahi hai…',
    duplicateBlocked: 'Order pehle hi bheja ja chuka hai.',
    uploadSpeedFmt: '{done} / {total} · {speed} MB/s',
    largePdfNote: 'Badi PDF ({size}): fast mode — Pages khud likho ya 1 rakho.',
    sending: 'Bhej rahe hain…',
    uploadingFile: 'Upload {cur}/{tot} ({pct}%)',
    statusUploading: 'Uploading',
    statusPending: 'Pending',
    statusApproved: 'Print ho raha',
    statusPrinted: 'Print Ready',
    statusDone: 'Complete',
    statusPrintFailed: 'Printer Error',
    statusNeedsReview: 'Counter par check',
    statusRejected: 'Rejected',
    needsReviewText: 'Print beech me ruk gaya. Counter par staff se confirm karein.',
    stepSent: 'Bheja',
    stepPrinting: 'Printing',
    stepReady: 'Ready',
    filesDeletedConfirmed: 'Files delete ho gayi ✓ (server se hatayi gayi)',
    fileDeletesAfterPrint: 'Files {time} me auto-delete ho jayengi',
    fileDeletesSoon: 'Files abhi auto-delete hone wali hain',
    assignedToFmt: 'Aapka order {counter} par gaya hai',
    noOrderTitle: 'Koi active order nahi mila',
    noOrderText: 'File bhejne ke baad yahan apna token number aur live print status dekh sakte ho.',
    filesLabel: 'files',
    wifiAutoRetry: 'Wi-Fi kamzor hai — phir se koshish ({a}/{max})…',
    pollOffline: 'Wi-Fi kamzor hai — status dobara check ho raha hai…',
    receiptBtn: 'Parchi',
    receiptTitle: 'Receipt / Parchi',
    receiptPrintBtn: 'Print / Save',
    receiptCloseBtn: 'Band karo',
    receiptPullHint: 'Neeche khinch kar faado',
    receiptFooter: 'Print ke baad files auto-delete · PrintSmart Arena',
  },
  en: {
    pageTitle: 'PrintSmart Arena — Send files, grab print',
    sendTitle: 'Send your files',
    yourName: 'Your name',
    namePh: 'Name',
    phone: 'Phone (optional)',
    phonePh: 'Only for this order',
    file: 'Files (PDF / PPT / Word / Photo)',
    fileHint: 'PDF, PPT/PPTX, DOC/DOCX, Photos · Shop Wi-Fi max 1 GB/file',
    copies: 'Copies',
    pages: 'Pages',
    pagesHint: 'How many pages in the PPT/Word? Not sure? Keep 1 — the shop will check.',
    officeNote: 'Tip: Sending PPT/Word exported as PDF prints fastest everywhere.',
    bw: 'B/W',
    colour: 'Colour',
    rateFmt: 'B/W ₹{bw}/page · Colour ₹{colour}/page',
    price: 'Total Price',
    priceHint: 'Final price is confirmed at the counter.',
    send: 'Send to shop →',
    privacy: 'Files are deleted after printing. Your phone number stays private.',
    newOrder: 'New order',
  newOrderConfirm: 'Your current order is still running. Start a new order?',
    refresh: 'Refresh status',
    trackOrder: 'Track Live ↗',
    backToUpload: 'Send another file →',
    footer: 'Pay at the counter',
    chooseFile: 'Tap to choose files (1 or more)',
    addMoreFiles: '+ Add more files',
    shopClosed: "Can't reach the shop. Connect to the shop's Wi-Fi?",
    uploading: 'Uploading…',
    sent: 'Order reached the shop!',
    pendingText: 'The shop has your order. Pay at the counter and collect the print.',
    approvedText: 'Printing… please wait.',
    printedText: 'Printed! Collect your copy at the counter.',
    failedText: 'Printer problem. Please show this to the shop.',
    rejectedText: 'The shop rejected this order. Please make a new one.',
    needFile: 'Choose at least one file first.',
    badSize: 'File is over 25 MB',
    badTotalSize: 'Total upload is over 55 MB. Please send fewer files at once.',
    tooManyFiles: 'Maximum 20 files per order.',
    badType: 'Only PDF, PPT/PPTX, DOC/DOCX, or Images (JPG/PNG/WEBP/BMP/GIF).',
    badName: 'Please enter your name.',
    failed: 'Something went wrong. Please try again.',
    errTooBig: 'File is over 25 MB',
    errType: 'Only PDF, PPT/PPTX, DOC/DOCX or Image files.',
    errBroken: 'A file looks broken or invalid. Try another one.',
    errNoFile: 'Choose a file first.',
    errTrial: 'Online uploads are paused right now — please ask at the counter.',
    errRate: 'Too many uploads. Please wait a minute and try again.',
    token: 'Token',
    upiPay: 'Pay with UPI',
    waReorderBtn: 'Order again on WhatsApp',
    totalLabel: 'Total bill',
    readingPdf: 'Reading PDF…',
    badPdf: 'PDF is corrupt or password-locked — choose a valid PDF',
    fixErrors: 'Please remove invalid PDFs or fix the page range first.',
    waitPdf: 'Still reading PDF pages, please wait a moment.',
    previewShow: 'Preview',
    previewHide: 'Hide',
    pageRange: 'Page range',
  colourPages: 'Colour pages (optional)',
  colourPagesPh: 'e.g. 2, 5-6',
  finishBinding: 'Binding',
  finishLamination: 'Lamination',
  finishStaple: 'Stapling',
  finishPhotoPaper: 'Photo paper',
  finishingLabel: 'Finishing',
  bulkTier: 'Bulk rate',
    allPages: 'All',
    customRangePh: 'All (e.g. 1-5, 8)',
    badRange: 'Invalid page range (e.g. 1-5, 8)',
    sides: 'Sides',
    oneSide: '1-Side',
    twoSide: '2-Side (Duplex)',
    perSheet: 'Per sheet',
    a4Fit: 'A4 Fit',
    noA4Fit: 'No A4 Fit',
    pgUnit: 'pg',
    sideUnit: 'sides',
    sheetUnit: 'sheets',
    duplexTag: 'duplex',
    cleanScan: 'Clean Doc / ID Scan',
    cleanScanTag: 'Scan Boost',
    cleanScanHint: 'High-contrast B/W look for IDs & notes',
    editPhoto: 'Edit',
    editorTitle: 'Photo Editor',
    editorRotateL: 'Rotate left',
    editorRotateR: 'Rotate right',
    editorFlipH: 'Flip horizontal',
    editorFlipV: 'Flip vertical',
    editorZoomIn: 'Zoom in',
    editorZoomOut: 'Zoom out',
    editorReset: 'Reset',
    editorBrightness: 'Brightness',
    editorContrast: 'Contrast',
    editorApply: 'Apply',
    editorCancel: 'Cancel',
    editorWorking: 'Applying…',
    editorFailed: 'Could not edit this photo. Please try again.',
    voiceGuide: 'Voice Guide',
    voiceStop: 'Stop',
    voiceSpeakToken: 'Speak Token',
    voiceUnsupported: 'Voice guide is not supported in this browser — follow steps 1, 2, 3 below.',
    voiceSpeaking: 'Step 1: Enter name · Step 2: Pick files · Step 3: Tap Send to shop',
    voiceGuideSpeech: 'Step 1: Enter your name. Step 2: Tap to choose your PDF, document, or photo. For ID cards or photos, turn on Clean Doc Scan. Step 3: Check the total rupees and tap Send to shop.',
    voiceTokenSpeech: 'Order sent. Your token number is {token}. Total amount is {price} rupees. Please pay at the counter.',
    statusUploading: 'Uploading',
    statusPending: 'Pending',
    statusApproved: 'Printing',
    statusPrinted: 'Ready',
    statusDone: 'Collected',
    statusPrintFailed: 'Printer Issue',
    statusNeedsReview: 'Check at Counter',
    statusRejected: 'Rejected',
    needsReviewText: 'Print was interrupted. Please confirm with staff at the counter.',
    stepSent: 'Sent',
    stepPrinting: 'Printing',
    stepReady: 'Ready',
    filesDeletedConfirmed: 'Files deleted ✓ (removed from shop)',
    fileDeletesAfterPrint: 'Files auto-delete in {time} (privacy protection)',
    fileDeletesSoon: 'Files scheduled for auto-delete now',
    assignedToFmt: 'Sent to {counter}',
    noOrderTitle: 'No active order found',
    noOrderText: 'Send your files first to see your live token number and print progress here.',
    filesLabel: 'files',
    tooBigLan: 'File is {size} — Shop Wi-Fi limit is {limit}.',
    cancelUpload: 'Cancel',
    retry: 'Retry',
    uploadCancelled: 'Upload cancelled.',
    uploadResuming: 'Resuming from saved progress…',
    wifiDropRetry: 'Wi-Fi dropped mid-upload. Tap Retry to resume from saved progress.',
    verifyingSha: 'Verifying complete file…',
    duplicateBlocked: 'Order already received — showing your token.',
    uploadSpeedFmt: '{done} / {total} · {speed} MB/s',
    largePdfNote: 'Large PDF ({size}): fast mode — enter page count or keep 1.',
    sending: 'Sending…',
    uploadingFile: 'Uploading {cur}/{tot} ({pct}%)',
    wifiAutoRetry: 'Slow Wi-Fi — auto-retrying ({a}/{max})…',
    pollOffline: 'Weak Wi-Fi — rechecking status automatically…',
    receiptBtn: 'Receipt',
    receiptTitle: 'Receipt / Parchi',
    receiptPrintBtn: 'Print / Save',
    receiptCloseBtn: 'Close',
    receiptPullHint: 'Pull to tear',
    receiptFooter: 'Files auto-delete after print · PrintSmart Arena',
  },
  te: {
    pageTitle: 'PrintSmart Arena — ఫైల్ పంపండి, ప్రింట్ తీసుకోండి',
    sendTitle: 'ఫైల్స్ పంపండి',
    yourName: 'మీ పేరు',
    namePh: 'పేరు',
    phone: 'ఫోన్ (ఐచ్ఛికం)',
    phonePh: 'ఆర్డర్ కోసం మాత్రమే',
    file: 'ఫైల్స్ (PDF / PPT / Word / Photo)',
    fileHint: 'PDF, PPT/PPTX, DOC/DOCX, ఫోటోలు · షాప్ Wi-Fi గరిష్టంగా 1 GB/ఫైల్',
    copies: 'కాపీలు',
    pages: 'పేజీలు',
    pagesHint: 'PPT/Word లో ఎన్ని పేజీలు ఉన్నాయో తెలియకపోతే 1 ఉంచండి — కౌంటర్‌లో చెక్ చేస్తారు.',
    officeNote: 'చిట్కా: PPT/Word ను PDF గా మార్చి పంపితే వేగంగా ప్రింట్ అవుతుంది.',
    bw: 'B/W',
    colour: 'కలర్',
    rateFmt: 'B/W ₹{bw}/పేజీ · కలర్ ₹{colour}/పేజీ',
    price: 'మొత్తం ధర',
    priceHint: 'తుది ధర కౌంటర్‌లో నిర్ధారించబడుతుంది.',
    send: 'షాప్‌కు పంపండి →',
    privacy: 'ప్రింట్ పూర్తయ్యాక ఫైల్స్ తొలగించబడతాయి. మీ ఫోన్ నంబర్ గోప్యంగా ఉంటుంది.',
    newOrder: 'కొత్త ఆర్డర్',
  newOrderConfirm: 'మీ ప్రస్తుత ఆర్డర్ ఇంకా నడుస్తోంది. కొత్త ఆర్డర్ తెరవాలా?',
    refresh: 'స్టేటస్ చెక్ చేయండి',
    trackOrder: 'లైవ్ స్టేటస్ ↗',
    backToUpload: 'మరో ఫైల్ పంపండి →',
    footer: 'కౌంటర్ వద్ద చెల్లించండి',
    chooseFile: 'ఫైల్స్ ఎంచుకోవడానికి ట్యాప్ చేయండి (1 లేదా ఎక్కువ)',
    addMoreFiles: '+ మరిన్ని ఫైల్స్ కలపండి',
    shopClosed: 'షాప్‌తో కనెక్షన్ కాలేదు. షాప్ Wi-Fi లో ఉన్నారా?',
    uploading: 'అప్‌లోడ్ అవుతోంది…',
    sent: 'ఆర్డర్ షాప్‌కు చేరింది!',
    pendingText: 'షాప్ మీ ఆర్డర్ తీసుకుంది. కౌంటర్‌లో చెల్లించి ప్రింట్ తీసుకోండి.',
    approvedText: 'ప్రింట్ అవుతోంది… దయచేసి వేచి ఉండండి.',
    printedText: 'ప్రింట్ పూర్తయింది! కౌంటర్ నుండి మీ కాపీ తీసుకోండి.',
    failedText: 'ప్రింటర్ సమస్య వచ్చింది. దయచేసి షాప్ వారికి చూపించండి.',
    rejectedText: 'షాప్ ఈ ఆర్డర్‌ను రద్దు చేసింది. కొత్త ఆర్డర్ చేయండి.',
    needFile: 'కనీసం ఒక ఫైల్ ఎంచుకోండి.',
    badSize: 'ఫైల్ 25 MB కంటే పెద్దదిగా ఉంది',
    badTotalSize: 'మొత్తం ఫైల్స్ 55 MB మించాయి. తక్కువ ఫైల్స్ పంపండి.',
    tooManyFiles: 'ఒకసారి గరిష్టంగా 20 ఫైల్స్ మాత్రమే పంపగలరు.',
    badType: 'కేవలం PDF, PPT/PPTX, DOC/DOCX లేదా ఫోటో (JPG/PNG/WEBP/BMP/GIF) పంపండి.',
    badName: 'దయచేసి మీ పేరు రాయండి.',
    failed: 'ఏదో లోపం జరిగింది. మళ్లీ ప్రయత్నించండి.',
    errTooBig: 'ఫైల్ 25 MB కంటే పెద్దది',
    errType: 'కేవలం PDF, PPT/PPTX, DOC/DOCX లేదా ఫోటో ఫైల్స్ మాత్రమే.',
    errBroken: 'ఫైల్ పాడైనట్టు ఉంది. వేరే ఫైల్ ప్రయత్నించండి.',
    errNoFile: 'ముందుగా ఫైల్ ఎంచుకోండి.',
    errTrial: 'ఆన్‌లైన్ అప్‌లోడ్ తాత్కాలికంగా ఆపబడింది — కౌంటర్‌లో అడగండి.',
    errRate: 'చాలా ఎక్కువ అప్‌లోడ్లు అయ్యాయి. 1 నిమిషం ఆగి ప్రయత్నించండి.',
    token: 'టోకెన్',
    upiPay: 'UPI తో చెల్లించండి',
    waReorderBtn: 'WhatsAppలో మళ్లీ ఆర్డర్ చేయండి',
    totalLabel: 'మొత్తం బిల్',
    readingPdf: 'PDF చదువుతోంది…',
    badPdf: 'PDF పాడైంది లేదా పాస్‌వర్డ్ లాక్ ఉంది — సరైన PDF ఎంచుకోండి',
    fixErrors: 'ముందుగా తప్పు PDF తొలగించండి లేదా పేజీ రేంజ్ సరిచేయండి.',
    waitPdf: 'PDF పేజీలు లెక్కిస్తున్నాము, ఒక్క క్షణం ఆగండి.',
    previewShow: 'ప్రివ్యూ',
    previewHide: 'దాచు',
    pageRange: 'పేజీ రేంజ్',
  colourPages: 'కలర్ పేజీలు (ఐచ్ఛికం)',
  colourPagesPh: 'ఉదా. 2, 5-6',
  finishBinding: 'బైండింగ్',
  finishLamination: 'లామినేషన్',
  finishStaple: 'స్టేపులింగ్',
  finishPhotoPaper: 'ఫోటో పేపర్',
  finishingLabel: 'ఫినిషింగ్',
  bulkTier: 'బల్క్ రేటు',
    allPages: 'అన్నీ',
    customRangePh: 'అన్నీ (ఉదా. 1-5, 8)',
    badRange: 'పేజీ రేంజ్ తప్పుగా ఉంది (ఉదా. 1-5, 8)',
    sides: 'వైపులు',
    oneSide: '1-వైపు',
    twoSide: '2-వైపులా (డ్యూప్లెక్స్)',
    perSheet: 'షీట్‌కు',
    a4Fit: 'A4 ఫిట్',
    noA4Fit: 'A4 ఫిట్ లేదు',
    pgUnit: 'పేజీ',
    sideUnit: 'సైడ్లు',
    sheetUnit: 'షీట్లు',
    duplexTag: 'డ్యూప్లెక్స్',
    cleanScan: 'క్లీన్ డాక్ / ఐడీ స్కాన్',
    cleanScanTag: 'స్కాన్ బూస్ట్',
    cleanScanHint: 'ఐడీ కార్డు / నోట్స్ కోసం స్పష్టమైన B/W కాంట్రాస్ట్',
    editPhoto: 'ఎడిట్',
    editorTitle: 'ఫోటో ఎడిటర్',
    editorRotateL: 'ఎడమవైపు తిప్పండి',
    editorRotateR: 'కుడివైపు తిప్పండి',
    editorFlipH: 'అడ్డంగా తిప్పండి',
    editorFlipV: 'నిలువుగా తిప్పండి',
    editorZoomIn: 'జూమ్ ఇన్',
    editorZoomOut: 'జూమ్ అవుట్',
    editorReset: 'రీసెట్',
    editorBrightness: 'బ్రైట్‌నెస్',
    editorContrast: 'కాంట్రాస్ట్',
    editorApply: 'అప్లై',
    editorCancel: 'రద్దు',
    editorWorking: 'అప్లై అవుతోంది…',
    editorFailed: 'ఫోటో ఎడిట్ కాలేదు. మళ్లీ ప్రయత్నించండి.',
    voiceGuide: 'వాయిస్ గైడ్',
    voiceStop: 'ఆపండి',
    voiceSpeakToken: 'టోకెన్ వినండి',
    voiceUnsupported: 'ఈ బ్రౌజర్‌లో వాయిస్ గైడ్ సపోర్ట్ లేదు — క్రింది 1, 2, 3 స్టెప్పులు చూడండి.',
    voiceSpeaking: 'స్టెప్ 1: పేరు రాయండి · స్టెప్ 2: ఫైల్స్ ఎంచుకోండి · స్టెప్ 3: పంపండి నొక్కండి',
    voiceGuideSpeech: 'స్టెప్ 1: మీ పేరు రాయండి. స్టెప్ 2: ఫైల్స్ ఎంచుకోండి — PDF, డాక్యుమెంట్ లేదా ఫోటో. ఐడీ కార్డు లేదా ఫోటో కోసం క్లీన్ డాక్ స్కాన్ ఆన్ చేయండి. స్టెప్ 3: మొత్తం ధర చూసి షాప్‌కు పంపండి బటన్ నొక్కండి.',
    voiceTokenSpeech: 'మీ ఆర్డర్ పంపబడింది. మీ టోకెన్ నంబర్ {token}. మొత్తం ధర {price} రూపాయలు. దయచేసి కౌంటర్‌లో చెల్లించండి.',
    statusUploading: 'అప్‌లోడ్',
    statusPending: 'పెండింగ్',
    statusApproved: 'ప్రింటింగ్',
    statusPrinted: 'రెడీ',
    statusDone: 'తీసుకున్నారు',
    statusPrintFailed: 'ప్రింటర్ ఎర్రర్',
    statusNeedsReview: 'కౌంటర్‌లో చెక్ చేయండి',
    statusRejected: 'రద్దు',
    needsReviewText: 'ప్రింట్ మధ్యలో ఆగిపోయింది. దయచేసి కౌంటర్‌లో సిబ్బందితో నిర్ధారించండి.',
    stepSent: 'పంపబడింది',
    stepPrinting: 'ప్రింటింగ్',
    stepReady: 'రెడీ',
    filesDeletedConfirmed: 'ఫైల్స్ తొలగించబడ్డాయి ✓ (షాప్ నుండి తీసివేయబడ్డాయి)',
    fileDeletesAfterPrint: 'ఫైల్స్ {time} లో ఆటో-డిలీట్ అవుతాయి',
    fileDeletesSoon: 'ఫైల్స్ త్వరలో ఆటో-డిలీట్ అవుతాయి',
    assignedToFmt: 'మీ ఆర్డర్ {counter} కు పంపబడింది',
    noOrderTitle: 'యాక్టివ్ ఆర్డర్ కనబడలేదు',
    noOrderText: 'ఫైల్ పంపిన తర్వాత ఇక్కడ మీ టోకెన్ నంబర్ మరియు లైవ్ ప్రింట్ స్టేటస్ చూడవచ్చు.',
    filesLabel: 'ఫైల్స్',
    tooBigLan: 'ఫైల్ {size} ఉంది — షాప్ Wi-Fi పరిమితి {limit}.',
    cancelUpload: 'రద్దు',
    retry: 'మళ్లీ Retry',
    uploadCancelled: 'అప్‌లోడ్ రద్దు చేయబడింది.',
    uploadResuming: 'ఆగిన చోటు నుండే కొనసాగుతోంది…',
    wifiDropRetry: 'మధ్యలో Wi-Fi నిలిచింది. ఆగిన చోటు నుండి కొనసాగడానికి Retry నొక్కండి.',
    verifyingSha: 'పూర్తి ఫైల్ వెరిఫై అవుతోంది…',
    duplicateBlocked: 'ఆర్డర్ ఇప్పటికే పంపబడింది — మీ టోకెన్ చూపిస్తున్నాము.',
    uploadSpeedFmt: '{done} / {total} · {speed} MB/s',
    largePdfNote: 'పెద్ద PDF ({size}): ఫాస్ట్ మోడ్ — పేజీల సంఖ్య రాయండి లేదా 1 ఉంచండి.',
    sending: 'పంపుతున్నాము…',
    uploadingFile: 'అప్‌లోడ్ {cur}/{tot} ({pct}%)',
    wifiAutoRetry: 'Wi-Fi మందగించింది — మళ్లీ ప్రయత్నిస్తున్నాము ({a}/{max})…',
    pollOffline: 'సిగ్నల్ బలహీనంగా ఉంది — స్టేటస్ చెక్ చేస్తున్నాము…',
    receiptBtn: 'రసీదు',
    receiptTitle: 'రసీదు / పర్చీ',
    receiptPrintBtn: 'ప్రింట్ / సేవ్',
    receiptCloseBtn: 'మూసివేయి',
    receiptPullHint: 'కిందకు లాగి చీల్చండి',
    receiptFooter: 'ప్రింట్ తర్వాత ఫైల్స్ ఆటో-డిలీట్ · PrintSmart Arena',
  },
};

const ORDER_STORE_KEY = 'psa_active_order';
const LANG_STORE_KEY = 'psa_lang';
const VALID_THEMES = ['violet', 'blue', 'green', 'orange', 'pink'];
const ALLOWED_EXT = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'ppt', 'pptx', 'doc', 'docx'];
const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'];
const OFFICE_EXT = ['ppt', 'pptx', 'doc', 'docx'];
const SINGLE_SHOT_FILE_BYTES = 25 * 1024 * 1024;
const SINGLE_SHOT_TOTAL_BYTES = 55 * 1024 * 1024;
const DEFAULT_LAN_MAX_BYTES = 1024 * 1024 * 1024;
const DEFAULT_CHUNK_BYTES = 4 * 1024 * 1024;
const CHUNK_STALL_MS = 35000;
const CHUNK_MAX_ATTEMPTS = 4;
const SMALL_MAX_ATTEMPTS = 3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let shopLoaded = false;
let autoResumeArmed = false;
let pendingSmallOrder = null;

function maxLanBytes() {
  return Number(shop.maxLanBytes) > 0 ? Number(shop.maxLanBytes) : DEFAULT_LAN_MAX_BYTES;
}

function fmtBytes(n) {
  const b = Number(n) || 0;
  if (b >= 1024 * 1024 * 1024) return (b / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  if (b >= 1024 * 1024) return (b / (1024 * 1024)).toFixed(1) + ' MB';
  return Math.max(1, Math.round(b / 1024)) + ' KB';
}

function makeUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return 'u-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

// Streaming pure-JS SHA-256 so 1 GB LAN files verify checksum using only 4 MB slices (zero OOM).
const SHA_K = new Uint32Array([
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2,
]);
function createSha256() {
  const h = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const w = new Uint32Array(64);
  const block = new Uint8Array(64);
  let blockLen = 0, totalLen = 0;
  function compress(src, off) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = (src[off + i * 4] << 24) | (src[off + i * 4 + 1] << 16) | (src[off + i * 4 + 2] << 8) | src[off + i * 4 + 3];
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
    for (let i = 0; i < 64; i += 1) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + SHA_K[i] + w[i]) | 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
    h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + hh) | 0;
  }
  return {
    update(bytes) {
      let i = 0;
      totalLen += bytes.length;
      if (blockLen > 0) {
        const take = Math.min(64 - blockLen, bytes.length);
        block.set(bytes.subarray(0, take), blockLen);
        blockLen += take;
        i += take;
        if (blockLen === 64) { compress(block, 0); blockLen = 0; }
      }
      while (i + 64 <= bytes.length) { compress(bytes, i); i += 64; }
      if (i < bytes.length) { block.set(bytes.subarray(i), 0); blockLen = bytes.length - i; }
    },
    digestHex() {
      const pad = new Uint8Array(blockLen < 56 ? 64 : 128);
      pad.set(block.subarray(0, blockLen), 0);
      pad[blockLen] = 0x80;
      const bitLen = totalLen * 8;
      const hiBits = Math.floor(bitLen / 0x100000000);
      const loBits = bitLen >>> 0;
      const dv = new DataView(pad.buffer);
      dv.setUint32(pad.length - 8, hiBits, false);
      dv.setUint32(pad.length - 4, loBits, false);
      for (let off = 0; off < pad.length; off += 64) compress(pad, off);
      return Array.from(h).map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
    },
  };
}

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

let shop = { name: 'Print Shop', bw: 2, colour: 10, theme: 'violet', finishing: {}, tiers: {} };
let finishingSel = new Set();
let cart = [];
let currentOrder = null;
let pollTimer = null;
let pdfJsPromise = null;
let voiceAutoConfirm = false;
let isSpeaking = false;
let voiceToastTimer = null;

function loadPdfJs() {
  if (!pdfJsPromise) {
    pdfJsPromise = import('/vendor/pdf.min.mjs').then((lib) => {
      if (lib && lib.GlobalWorkerOptions) {
        lib.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs';
      }
      return lib;
    });
  }
  return pdfJsPromise;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function clampInt(val, min, max, fallback) {
  const n = parseInt(val, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function fmtMoney(n) {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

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
    const a = parseInt(m[1], 10);
    const b = m[2] !== undefined ? parseInt(m[2], 10) : a;
    if (a < 1 || b < 1 || a > b || b > max) return { ok: false, error: 'badRange' };
    for (let p = a; p <= b; p += 1) {
      set.add(p);
      if (set.size > 2000) return { ok: false, error: 'badRange' };
    }
  }
  return { ok: true, pages: Array.from(set).sort((x, y) => x - y), normalized: raw };
}

function itemCalc(it) {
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

function itemPrice(it) {
  return itemCalc(it).price;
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

function totalPrice() {
  return Math.round(cart.reduce((s, it) => s + itemPrice(it), 0) * 100) / 100;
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
  box.innerHTML = rows.length
    ? rows.map(([id, label]) => `<label class="finish-check"><input type="checkbox" data-finish="${id}" ${finishingSel.has(id) ? 'checked' : ''}> <span>${label}</span> <b>₹${fmtMoney(prices[id])}</b></label>`).join('')
    : '';
  box.classList.toggle('hidden', !rows.length);
  updatePrice();
}

function finishingTotal() {
  const prices = shop.finishing || {};
  let sum = 0;
  for (const id of finishingSel) sum += Number(prices[id]) || 0;
  return Math.round(sum * 100) / 100;
}

if ($('finishingBox')) {
  $('finishingBox').addEventListener('change', (e) => {
    const inp = e.target.closest('input[data-finish]');
    if (!inp) return;
    if (inp.checked) finishingSel.add(inp.dataset.finish);
    else finishingSel.delete(inp.dataset.finish);
    updatePrice();
  });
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
  voiceToastTimer = setTimeout(() => {
    el.classList.add('hidden');
  }, 7000);
}

function setSpeakingUi(active) {
  isSpeaking = active;
  const btn = $('voiceGuideBtn');
  if (btn) {
    btn.classList.toggle('speaking', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  }
  const lbl = $('voiceGuideLabel');
  if (lbl) lbl.textContent = active ? t('voiceStop') : t('voiceGuide');
}

function stopSpeech() {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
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
  const speech = fmt('voiceTokenSpeech', { token: tokenSpoken, price: priceSpoken });
  speakText(speech, 'statusVoiceToast', `#${String(o.tokenNo || 0).padStart(3, '0')} · ₹${priceSpoken}`);
}

function applyLang() {
  document.documentElement.lang = lang === 'te' ? 'te' : lang === 'hi' ? 'hi' : 'en';
  document.title = t('pageTitle');
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key && t(key)) el.textContent = t(key);
  });
  if ($('customer')) $('customer').placeholder = t('namePh');
  if ($('phone')) $('phone').placeholder = t('phonePh');
  document.querySelectorAll('.lang-pill[data-lang]').forEach((btn) => {
    const active = btn.dataset.lang === lang;
    btn.classList.toggle('on', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  if ($('shopRates')) {
    $('shopRates').textContent = fmt('rateFmt', { bw: fmtMoney(shop.bw), colour: fmtMoney(shop.colour) });
  }
  if ($('voiceGuideLabel')) {
    $('voiceGuideLabel').textContent = isSpeaking ? t('voiceStop') : t('voiceGuide');
  }
  if (peNode('photoEditor')) peFillText();
  if ($('fileLabel')) {
    $('fileLabel').textContent = cart.length ? `${t('addMoreFiles')} (${cart.length})` : t('chooseFile');
  }
  if ($('fileList')) renderCart();
  if (currentOrder) {
    $('statusBadge').textContent = statusBadgeLabel(currentOrder.status || 'Pending');
    const map = {
      Pending: 'pendingText',
      Approved: 'approvedText',
      PrintFailed: 'failedText',
      needs_review: 'needsReviewText',
      Printed: 'printedText',
      Done: 'printedText',
      Rejected: 'rejectedText',
    };
    $('statusText').textContent = t(map[currentOrder.status] || 'pendingText');
    renderBill(currentOrder);
    if (shop.upiId && currentOrder.price > 0) renderUpi(currentOrder);
    renderCounterAssignment(currentOrder);
    renderPrivacyStatus(currentOrder);
  }
}

function updatePrice() {
  if (!$('price')) return;
  const total = Math.round((totalPrice() + finishingTotal()) * 100) / 100;
  $('price').textContent = '₹' + fmtMoney(total);
  const bd = $('priceBreakdown');
  if (!bd) return;
  if (!cart.length) {
    bd.classList.add('hidden');
    bd.textContent = '';
    return;
  }
  let totalSides = 0;
  let totalSheets = 0;
  for (const it of cart) {
    const c = itemCalc(it);
    totalSides += c.totalSides;
    totalSheets += c.sheets;
  }
  const finishBit = finishingSel.size ? ` · ${esc(t('finishingLabel'))} ₹${fmtMoney(finishingTotal())}` : '';
  bd.innerHTML = `<span>${cart.length} ${esc(t('filesLabel'))} · ${totalSides} ${esc(t('sideUnit'))} · ${totalSheets} ${esc(t('sheetUnit'))}${finishBit}</span><b>₹${fmtMoney(total)}</b>`;
  bd.classList.remove('hidden');
}

function msg(text, kind = '') {
  const el = $('msg');
  if (!el) return;
  el.textContent = text || '';
  el.className = 'msg ' + kind;
}

function plainError(serverError, status) {
  if (status === 402) return t('errTrial');
  if (status === 429) return t('errRate');
  const e = String(serverError || '');
  if (/plan khatam/i.test(e)) return t('errTrial');
  if (/zyada requests|rate/i.test(e)) return t('errRate');
  if (/25 MB|60 MB|too big|large/i.test(e)) return t('errTooBig');
  if (/allowed|PDF, PPT/i.test(e)) return t('errType');
  if (/broken|valid document/i.test(e)) return t('errBroken');
  if (/page range/i.test(e)) return t('badRange');
  if (/choose a file/i.test(e)) return t('errNoFile');
  return t('failed');
}

async function loadShop() {
  try {
    const r = await fetch('/api/shop');
    if (r.ok) {
      shop = await r.json();
      shopLoaded = true;
    }
    renderFinishing();
  } catch {}
  const theme = VALID_THEMES.includes(shop.theme) ? shop.theme : 'violet';
  const mode = shop.dark === false ? 'light' : 'dark';
  document.body.className = `${mode} theme-${theme}`;
  if ($('shopName')) $('shopName').textContent = shop.name || 'Print Shop';
  if ($('shopRates')) $('shopRates').textContent = fmt('rateFmt', { bw: fmtMoney(shop.bw), colour: fmtMoney(shop.colour) });
  if ($('fileList')) renderCart();
  if (currentOrder) renderUpi(currentOrder);
}

async function renderPdfCanvas(idx) {
  const it = cart[idx];
  const canvas = document.querySelector(`canvas[data-pdf-canvas="${idx}"]`);
  if (!it || !it.pdfDoc || !it.previewOpen || !canvas) return;
  try {
    if (it.renderTask) it.renderTask.cancel();
  } catch {}
  try {
    const pageNum = clampInt(it.previewPage, 1, it.pdfDoc.numPages, 1);
    it.previewPage = pageNum;
    const page = await it.pdfDoc.getPage(pageNum);
    if (!cart.includes(it) || !it.previewOpen) return;
    const vp1 = page.getViewport({ scale: 1 });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetCssWidth = Math.min(260, Math.max(160, vp1.width));
    const scale = (targetCssWidth * dpr) / vp1.width;
    const vp = page.getViewport({ scale });
    canvas.width = Math.max(1, Math.floor(vp.width));
    canvas.height = Math.max(1, Math.floor(vp.height));
    canvas.style.width = Math.round(vp.width / dpr) + 'px';
    canvas.style.height = Math.round(vp.height / dpr) + 'px';
    const ctx = canvas.getContext('2d');
    it.renderTask = page.render({ canvasContext: ctx, viewport: vp });
    await it.renderTask.promise;
  } catch (err) {
    if (err && err.name === 'RenderingCancelledException') return;
  }
}

async function inspectPdf(it) {
  let task = null;
  try {
    if (it.file.size > SINGLE_SHOT_FILE_BYTES) {
      const head = new Uint8Array(await it.file.slice(0, 16).arrayBuffer());
      const sig = String.fromCharCode(...head.slice(0, 5));
      if (!cart.includes(it)) return;
      it.pdfLoading = false;
      if (sig !== '%PDF-') {
        it.pdfError = 'badPdf';
      } else {
        it.pdfError = '';
        it.largePdf = true;
      }
      renderCart();
      return;
    }
    const bytes = new Uint8Array(await it.file.arrayBuffer());
    const pdfjs = await loadPdfJs();
    task = pdfjs.getDocument({ data: bytes });
    it.pdfTask = task;
    const doc = await task.promise;
    if (!cart.includes(it)) {
      try { task.destroy(); } catch {}
      return;
    }
    it.pdfDoc = doc;
    it.pdfLoading = false;
    it.pdfError = '';
    it.detectedPages = doc.numPages;
    it.pages = doc.numPages;
    it.previewPage = 1;
    if (cart.length === 1) it.previewOpen = true;
    const parsed = parsePageRange(it.pageRange, it.pages);
    it.rangeError = parsed.ok ? '' : parsed.error;
    renderCart();
  } catch {
    if (!cart.includes(it)) return;
    it.pdfLoading = false;
    it.pdfError = 'badPdf';
    renderCart();
  }
}

function renderCart() {
  const list = $('fileList');
  const box = $('fileBox');
  if (!list || !box) return;
  box.classList.toggle('has-file', cart.length > 0);
  $('fileLabel').textContent = cart.length ? `${t('addMoreFiles')} (${cart.length})` : t('chooseFile');
  list.classList.toggle('hidden', cart.length === 0);
  if ($('pagesHint')) $('pagesHint').classList.toggle('hidden', !cart.some((it) => it.isOffice));
  if ($('officeNote')) $('officeNote').classList.toggle('hidden', !cart.some((it) => it.isOffice));

  list.innerHTML = cart
    .map((it, idx) => {
      const calc = itemCalc(it);
      const hasErr = !!it.pdfError;
      const metaSub = it.pdfLoading
        ? `${(it.file.size / 1024 / 1024).toFixed(1)} MB · ${esc(t('readingPdf'))}`
        : `${(it.file.size / 1024 / 1024).toFixed(1)} MB${it.detectedPages ? ` · ${it.detectedPages}p` : ''}`;
      const previewBtn = (it.isPdf && it.pdfDoc) || (it.isImage && it.previewUrl)
        ? `<button type="button" class="pdf-toggle" data-pdf-toggle="${idx}">${esc(it.previewOpen ? t('previewHide') : t('previewShow'))}</button>`
        : '';
      const previewBox = it.isPdf && it.pdfDoc && it.previewOpen
        ? `<div class="pdf-preview">
            <canvas class="pdf-canvas" data-pdf-canvas="${idx}"></canvas>
            <div class="pdf-nav">
              <button type="button" data-pdf-prev="${idx}" ${it.previewPage <= 1 ? 'disabled' : ''}>‹</button>
              <span>${it.previewPage} / ${it.detectedPages}</span>
              <button type="button" data-pdf-next="${idx}" ${it.previewPage >= it.detectedPages ? 'disabled' : ''}>›</button>
            </div>
          </div>`
        : it.isImage && it.previewUrl && it.previewOpen
          ? `<div class="pdf-preview"><img class="img-preview-img${it.photoEnhance ? ' scan-boost' : ''}" src="${it.previewUrl}" alt=""></div>`
          : '';
      const rangeModeAll = !String(it.pageRange || '').trim();
      const scanRow = it.isImage
        ? `<div class="scan-row">
            <div class="scan-actions">
              <button type="button" class="p2-chip scan-pill edit-pill" data-edit-photo="${idx}">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                <span>${esc(t('editPhoto'))}</span>
              </button>
              <button type="button" class="p2-chip scan-pill${it.photoEnhance ? ' on' : ''}" data-photo-enhance="${idx}" aria-pressed="${it.photoEnhance ? 'true' : 'false'}">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 4.3L18 9l-4.1 1.7L12 15l-1.9-4.3L6 9l4.1-1.7L12 3z"/><path d="M5 19l1-2 1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/></svg>
                <span>${esc(t('cleanScan'))}</span>
              </button>
            </div>
            <span class="scan-hint">${esc(t('cleanScanHint'))}</span>
          </div>`
        : '';

      return `<div class="cart-item${hasErr ? ' has-err' : ''}" data-idx="${idx}">
        <div class="cart-head">
          ${it.previewUrl ? `<img class="cart-thumb${it.photoEnhance ? ' scan-boost' : ''}" src="${it.previewUrl}" alt="">` : `<div class="cart-ext">${esc(it.ext)}</div>`}
          <div class="cart-meta">
            <b>${esc(it.file.name)}</b>
            <small>${metaSub}</small>
          </div>
          ${previewBtn}
          <div class="cart-price" data-item-price="${idx}">₹${fmtMoney(calc.price)}</div>
          <button type="button" class="cart-rm" data-rm="${idx}" aria-label="Remove">×</button>
        </div>
        ${hasErr ? `<div class="cart-err">${esc(t(it.pdfError))}</div>` : `${previewBox}
        <div class="cart-controls">
          <label>${esc(t('copies'))}<input type="number" min="1" max="500" inputmode="numeric" data-field="copies" data-idx="${idx}" value="${it.copies}"></label>
          <label>${esc(t('pages'))}<input type="number" min="1" max="2000" inputmode="numeric" data-field="pages" data-idx="${idx}" value="${it.pages}" ${it.detectedPages ? 'readonly' : ''}></label>
          <div class="cart-seg">
            <button type="button" data-col="bw" data-idx="${idx}" class="${it.colour === 'bw' ? 'on' : ''}">${esc(t('bw'))}</button>
            <button type="button" data-col="colour" data-idx="${idx}" class="${it.colour === 'colour' ? 'on' : ''}">${esc(t('colour'))}</button>
          </div>
        </div>
        <div class="p2-opts">
          ${scanRow}
          <div class="p2-row">
            <span class="p2-lbl">${esc(t('pageRange'))}</span>
            <div class="p2-range-wrap">
              <button type="button" class="p2-chip p2-fit${rangeModeAll ? ' on' : ''}" data-range-all="${idx}">${esc(t('allPages'))}</button>
              <input type="text" data-field="pageRange" data-idx="${idx}" class="${it.rangeError ? 'invalid' : ''}" value="${esc(it.pageRange)}" placeholder="${esc(t('customRangePh'))}">
            </div>
          </div>
          <div class="range-err${it.rangeError ? '' : ' hidden'}" data-range-err="${idx}">${esc(t('badRange'))}</div>
          ${it.isPdf && it.colour === 'bw' ? `<div class="p2-row">
            <span class="p2-lbl">${esc(t('colourPages'))}</span>
            <input type="text" data-field="colourPages" data-idx="${idx}" value="${esc(it.colourPages || '')}" placeholder="${esc(t('colourPagesPh'))}">
          </div>` : ''}
          <div class="p2-row">
            <span class="p2-lbl">${esc(t('sides'))}</span>
            <div class="p2-chip-row">
              <button type="button" class="p2-chip${!it.duplex ? ' on' : ''}" data-duplex="0" data-idx="${idx}">${esc(t('oneSide'))}</button>
              <button type="button" class="p2-chip${it.duplex ? ' on' : ''}" data-duplex="1" data-idx="${idx}">${esc(t('twoSide'))}</button>
            </div>
          </div>
          <div class="p2-row">
            <span class="p2-lbl">${esc(t('perSheet'))}</span>
            <div class="p2-chip-row">
              <button type="button" class="p2-chip${it.pagesPerSheet === 1 ? ' on' : ''}" data-pps="1" data-idx="${idx}">1/${esc(t('pgUnit'))}</button>
              <button type="button" class="p2-chip${it.pagesPerSheet === 2 ? ' on' : ''}" data-pps="2" data-idx="${idx}">2/${esc(t('pgUnit'))}</button>
              <button type="button" class="p2-chip${it.pagesPerSheet === 4 ? ' on' : ''}" data-pps="4" data-idx="${idx}">4/${esc(t('pgUnit'))}</button>
            </div>
            <button type="button" class="p2-chip p2-fit${it.fitA4 ? ' on' : ''}" data-fita4="${idx}">${esc(t('a4Fit'))}</button>
          </div>
          <div class="p2-summary" data-item-summary="${idx}">${esc(itemSummaryText(it))}</div>
        </div>`}
      </div>`;
    })
    .join('');

  updatePrice();
  cart.forEach((it, idx) => {
    if (it.isPdf && it.pdfDoc && it.previewOpen) renderPdfCanvas(idx);
  });
}

function addFiles(fileList) {
  msg('');
  activeUploadState = null;
  const maxFile = maxLanBytes();
  const limitLabel = fmtBytes(maxFile);
  for (const f of Array.from(fileList || [])) {
    if (cart.length >= 20) {
      msg(t('tooManyFiles'), 'bad');
      break;
    }
    const ext = (f.name.split('.').pop() || '').toLowerCase();
    if (!ALLOWED_EXT.includes(ext)) {
      msg(t('badType'), 'bad');
      continue;
    }
    if (f.size <= 0) {
      msg(t('errBroken'), 'bad');
      continue;
    }
    if (f.size > maxFile) {
      msg(fmt('tooBigLan', { size: fmtBytes(f.size), limit: limitLabel }), 'bad');
      continue;
    }
    const isImage = IMAGE_EXT.includes(ext);
    const isOffice = OFFICE_EXT.includes(ext);
    const isPdf = ext === 'pdf';
    const item = {
      file: f,
      ext,
      isPdf,
      isImage,
      isOffice,
      previewUrl: isImage ? URL.createObjectURL(f) : '',
      copies: 1,
      pages: 1,
      colour: 'bw',
      pageRange: '',
      colourPages: '',
      rangeError: '',
      duplex: false,
      pagesPerSheet: 1,
      fitA4: true,
      photoEnhance: false,
      detectedPages: null,
      pdfLoading: isPdf,
      pdfError: '',
      pdfDoc: null,
      previewOpen: false,
      previewPage: 1,
      renderTask: null,
    };
    cart.push(item);
    if (isPdf) inspectPdf(item);
  }
  renderCart();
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
  const el = $('billLine');
  if (!el) return;
  if (Array.isArray(o.items) && o.items.length > 0) {
    const rows = o.items
      .map((it) => `<div><span>${esc(it.file)} (${esc(formatBillOpts(it))})</span><b>₹${fmtMoney(it.price)}</b></div>`)
      .join('');
    el.innerHTML = `<div class="bill-items">${rows}</div>${o.items.length > 1 ? `<div class="bill-total"><span>${esc(t('totalLabel'))}</span><b>₹${fmtMoney(o.price)}</b></div>` : ''}`;
    return;
  }
  el.textContent = `₹${fmtMoney(o.price)} (${formatBillOpts(o)})`;
}

function renderUpi(o) {
  const a = $('upiPay');
  if (!a) return;
  // Customer reorder on the shop's own WhatsApp (wa.me official link).
  // Only shown when the shop has set its WhatsApp number in Settings.
  const wa = $('waReorder');
  if (wa) {
    const digits = String(shop.whatsapp || '').replace(/\D+/g, '');
    if (digits.length >= 10 && o.status !== 'Rejected') {
      const summary = o.file || (Array.isArray(o.items) && o.items[0] ? o.items[0].file : '');
      const msgText = `${t('waReorderBtn')}: Token #${String(o.tokenNo || 0).padStart(3, '0')} — ${summary} · ₹${fmtMoney(o.price)}`;
      wa.href = `https://wa.me/${digits.length === 10 ? '91' + digits : digits}?text=${encodeURIComponent(msgText)}`;
      wa.textContent = t('waReorderBtn');
      wa.classList.remove('hidden');
    } else {
      wa.classList.add('hidden');
    }
  }
  if (!shop.upiId || !(o.price > 0) || o.status === 'Rejected') {
    a.classList.add('hidden');
    return;
  }
  const params = new URLSearchParams({
    pa: shop.upiId,
    pn: shop.name || 'Print Shop',
    am: fmtMoney(o.price),
    cu: 'INR',
    tn: `Print ${'#' + String(o.tokenNo || 0).padStart(3, '0')}`,
  });
  a.href = 'upi://pay?' + params.toString();
  a.textContent = t('upiPay') + ' ₹' + fmtMoney(o.price);
  a.classList.remove('hidden');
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

function renderPrivacyStatus(o) {
  const el = $('filePrivacyNote');
  if (!el) return;
  if (!o) {
    el.classList.add('hidden');
    el.textContent = '';
    return;
  }
  if (o.fileDeleted) {
    el.textContent = t('filesDeletedConfirmed');
    el.className = 'privacy-pill deleted';
    return;
  }
  const finished = ['Printed', 'Done', 'Rejected'].includes(o.status);
  const finAt = o.deleteAfterPrintAt ? Date.parse(o.deleteAfterPrintAt) : (o.finishedAt ? Date.parse(o.finishedAt) + 3600000 : 0);
  const maxAt = o.expiresAt ? Date.parse(o.expiresAt) : ((Date.parse(o.created || '') || Date.now()) + 24 * 3600000);
  const targetMs = finished && finAt ? finAt : maxAt;
  const rem = targetMs - Date.now();
  el.textContent = rem <= 30000 ? t('fileDeletesSoon') : fmt('fileDeletesAfterPrint', { time: formatCountdownMs(rem) });
  el.className = 'privacy-pill';
}

function showOrderCard(body, fromSubmit = false) {
  currentOrder = body;
  if (fromSubmit) {
    finishingSel = new Set();
    renderFinishing();
  }
  try {
    sessionStorage.setItem(ORDER_STORE_KEY, JSON.stringify({
      id: body.id,
      token: body.token,
      tokenNo: body.tokenNo,
      price: body.price,
      rate: body.rate,
      copies: body.copies,
      pages: body.pages,
      colour: body.colour,
      items: body.items,
      fileCount: body.fileCount,
      status: body.status || 'Pending',
    }));
  } catch {}
  if ($('formCard')) $('formCard').classList.add('hidden');
  if ($('emptyStatusCard')) $('emptyStatusCard').classList.add('hidden');
  if ($('statusCard')) $('statusCard').classList.remove('hidden');
  $('tokenNo').textContent = '#' + String(body.tokenNo || 0).padStart(3, '0');
  $('statusPrice').textContent = '₹' + fmtMoney(body.price);
  const st = body.status || 'Pending';
  $('statusBadge').textContent = statusBadgeLabel(st);
  $('statusBadge').className = 'badge ' + st;
  updateStatusStepper(st);
  $('statusTitle').textContent = t('sent');
  const stTextMap = { Pending: 'pendingText', Approved: 'approvedText', PrintFailed: 'failedText', needs_review: 'needsReviewText', Printed: 'printedText', Done: 'printedText', Rejected: 'rejectedText' };
  $('statusText').textContent = t(stTextMap[st] || 'pendingText');
  if ($('pollNetNote')) $('pollNetNote').classList.add('hidden');
  if ($('trackLink') && body.id && body.token) {
    $('trackLink').href = `/status.html?id=${encodeURIComponent(body.id)}&token=${encodeURIComponent(body.token)}`;
  }
  renderBill(body);
  renderUpi(body);
  renderCounterAssignment(body);
  renderPrivacyStatus(body);
  if (privacyTimer) clearInterval(privacyTimer);
  privacyTimer = setInterval(() => { if (currentOrder) renderPrivacyStatus(currentOrder); }, 30000);
  if (fromSubmit && voiceAutoConfirm) {
    speakOrderToken(body);
  }
  if (pollTimer) clearInterval(pollTimer);
  pollStatus();
  pollTimer = setInterval(pollStatus, 4000);
}

let activeUploadState = null;
let lastSubmittedSig = '';
let lastSubmittedOrder = null;

function setLanProgress(visible, opts = {}) {
  const wrap = $('progressWrap');
  if (!wrap) return;
  wrap.classList.toggle('hidden', !visible);
  if (!visible) return;
  const pct = Math.max(0, Math.min(100, Math.round(Number(opts.pct) || 0)));
  if ($('progressText')) $('progressText').textContent = opts.text || t('uploading');
  if ($('progressPct')) $('progressPct').textContent = `${pct}%`;
  if ($('progressFill')) $('progressFill').style.width = `${pct}%`;
  if ($('progressSpeed')) $('progressSpeed').textContent = opts.speedText || '';
  if ($('cancelUploadBtn')) $('cancelUploadBtn').classList.toggle('hidden', opts.showCancel === false);
  if ($('retryUploadBtn')) $('retryUploadBtn').classList.toggle('hidden', !opts.showRetry);
}

function buildItemMeta(it) {
  return Object.assign({
    copies: it.copies,
    pages: it.pages,
    colour: it.colour,
    pageRange: String(it.pageRange || '').trim(),
    colourPages: it.colour === 'bw' ? String(it.colourPages || '').trim() : '',
    duplex: !!it.duplex,
    pagesPerSheet: it.pagesPerSheet,
    fitA4: !!it.fitA4,
    photoEnhance: !!it.photoEnhance,
  }, it.detectedPages ? { detectedPages: it.detectedPages } : {});
}

function cartSignature(customer, phone) {
  return [
    customer,
    phone,
    ...cart.map((it) => `${it.file.name}:${it.file.size}:${it.file.lastModified}:${it.copies}:${it.pages}:${it.colour}:${it.pageRange}:${it.colourPages || ''}:${it.duplex ? 1 : 0}:${it.pagesPerSheet}:${it.fitA4 ? 1 : 0}`),
  ].join('|');
}

function putChunkXhr(url, uploadToken, chunkBlob, onProgress, st) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let stallTimer = null;
    let stalled = false;
    const clearStall = () => { if (stallTimer) { clearTimeout(stallTimer); stallTimer = null; } };
    const armStall = () => {
      clearStall();
      stallTimer = setTimeout(() => {
        stalled = true;
        try { xhr.abort(); } catch {}
      }, CHUNK_STALL_MS);
    };
    if (st) st.xhr = xhr;
    xhr.open('PUT', url, true);
    xhr.setRequestHeader('x-upload-token', uploadToken);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.timeout = 120000;
    xhr.upload.onprogress = (ev) => {
      armStall();
      if (ev.lengthComputable && onProgress) onProgress(ev.loaded);
    };
    xhr.onload = () => {
      clearStall();
      let body = {};
      try { body = JSON.parse(xhr.responseText || '{}'); } catch {}
      resolve({ status: xhr.status, ok: xhr.status >= 200 && xhr.status < 300, body });
    };
    xhr.onerror = () => {
      clearStall();
      const err = new Error('network');
      err.retryable = true;
      reject(err);
    };
    xhr.ontimeout = () => {
      clearStall();
      const err = new Error('timeout');
      err.retryable = true;
      reject(err);
    };
    xhr.onabort = () => {
      clearStall();
      if (stalled && !(st && st.aborted)) {
        const err = new Error('stalled');
        err.retryable = true;
        return reject(err);
      }
      reject(new Error('aborted'));
    };
    armStall();
    xhr.send(chunkBlob);
  });
}

async function putChunkWithRetry(entry, offset, chunkBlob, onProgress, st, basePct) {
  let lastErr = null;
  for (let a = 0; a < CHUNK_MAX_ATTEMPTS; a += 1) {
    if (st && st.aborted) throw new Error('aborted');
    if (a > 0) {
      setLanProgress(true, {
        pct: basePct,
        text: fmt('wifiAutoRetry', { a: a + 1, max: CHUNK_MAX_ATTEMPTS }),
        showCancel: true,
        showRetry: false,
      });
      await sleep(Math.min(5000, 800 * Math.pow(2, a - 1)));
      if (st && st.aborted) throw new Error('aborted');
    }
    try {
      const res = await putChunkXhr(
        `/api/upload/${entry.uploadId}/chunk?offset=${offset}`,
        entry.uploadToken,
        chunkBlob,
        onProgress,
        st,
      );
      if (res.ok || res.status === 409) return res;
      const err = new Error(res.body.error || `HTTP ${res.status}`);
      err.status = res.status;
      err.retryable = res.status === 408 || res.status === 429 || res.status >= 500;
      if (!err.retryable) throw err;
      lastErr = err;
    } catch (err) {
      if (err && err.message === 'aborted') throw err;
      lastErr = err;
      if (!err || !err.retryable) throw err;
      // Check if chunk partially/fully landed on PC before dropping
      const srv = await fetch(`/api/upload/${entry.uploadId}`, {
        headers: { 'x-upload-token': entry.uploadToken },
      }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      if (srv && typeof srv.receivedBytes === 'number' && srv.receivedBytes > offset) {
        return { status: 409, ok: false, body: { receivedBytes: srv.receivedBytes } };
      }
    }
  }
  throw lastErr || new Error('network');
}

async function uploadCartChunked(customer, phone) {
  const sig = cartSignature(customer, phone);
  if (!activeUploadState || activeUploadState.sig !== sig) {
    activeUploadState = {
      sig,
      aborted: false,
      xhr: null,
      idx: 0,
      items: cart.map((it) => ({ it, idempotencyKey: makeUuid(), uploadId: '', uploadToken: '' })),
    };
  }
  const st = activeUploadState;
  st.aborted = false;
  const totalCartBytes = cart.reduce((s, it) => s + it.file.size, 0);
  let completedFilesBytes = 0;
  for (let i = 0; i < st.idx; i += 1) completedFilesBytes += st.items[i].it.file.size;
  let lastOrder = null;

  for (let i = st.idx; i < st.items.length; i += 1) {
    st.idx = i;
    const entry = st.items[i];
    const it = entry.it;
    const itemMeta = buildItemMeta(it);

    let session = null;
    if (entry.uploadId && entry.uploadToken) {
      const rSt = await fetch(`/api/upload/${entry.uploadId}`, {
        headers: { 'x-upload-token': entry.uploadToken },
      }).catch(() => null);
      if (rSt && rSt.ok) session = await rSt.json().catch(() => null);
    }
    if (!session) {
      const initRes = await fetch('/api/upload/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': entry.idempotencyKey },
        body: JSON.stringify({
          fileName: it.file.name,
          sizeBytes: it.file.size,
          idempotencyKey: entry.idempotencyKey,
          customer,
          phone,
          item: itemMeta,
        }),
      });
      const initBody = await initRes.json().catch(() => ({}));
      if (!initRes.ok) {
        const err = new Error(initBody.error || `HTTP ${initRes.status}`);
        err.status = initRes.status;
        throw err;
      }
      session = initBody;
      entry.uploadId = session.uploadId;
      entry.uploadToken = session.uploadToken;
    }

    if (session.completedOrder) {
      lastOrder = session.completedOrder;
      completedFilesBytes += it.file.size;
      continue;
    }

    const chunkSize = Number(session.chunkSize) || DEFAULT_CHUNK_BYTES;
    let offset = Number(session.receivedBytes) || 0;
    const hasher = createSha256();
    if (offset > 0) {
      setLanProgress(true, {
        pct: Math.round(((completedFilesBytes + offset) / Math.max(1, totalCartBytes)) * 100),
        text: t('uploadResuming'),
        showCancel: true,
        showRetry: false,
      });
      for (let hOff = 0; hOff < offset; hOff += chunkSize) {
        if (st.aborted) throw new Error('aborted');
        const slice = new Uint8Array(await it.file.slice(hOff, Math.min(offset, hOff + chunkSize)).arrayBuffer());
        hasher.update(slice);
      }
    }

    const tStart = performance.now();
    const startOffset = offset;
    while (offset < it.file.size) {
      if (st.aborted) throw new Error('aborted');
      const end = Math.min(it.file.size, offset + chunkSize);
      const blob = it.file.slice(offset, end);
      const bytesBuf = new Uint8Array(await blob.arrayBuffer());
      const basePct = ((completedFilesBytes + offset) / Math.max(1, totalCartBytes)) * 100;
      const chunkRes = await putChunkWithRetry(
        entry,
        offset,
        blob,
        (loaded) => {
          const sentNow = completedFilesBytes + offset + loaded;
          const pct = (sentNow / Math.max(1, totalCartBytes)) * 100;
          const sec = Math.max(0.15, (performance.now() - tStart) / 1000);
          const speed = ((offset + loaded - startOffset) / 1048576 / sec).toFixed(1);
          setLanProgress(true, {
            pct,
            text: fmt('uploadingFile', { cur: i + 1, tot: st.items.length, pct: Math.round(pct) }),
            speedText: fmt('uploadSpeedFmt', { done: fmtBytes(sentNow), total: fmtBytes(totalCartBytes), speed }),
            showCancel: true,
            showRetry: false,
          });
        },
        st,
        basePct
      );
      if (chunkRes.status === 409 && typeof chunkRes.body.receivedBytes === 'number') {
        const srvOff = chunkRes.body.receivedBytes;
        if (srvOff >= offset) {
          hasher.update(bytesBuf.subarray(0, Math.min(bytesBuf.length, srvOff - offset)));
          offset = srvOff;
        } else {
          // Server has fewer bytes than expected; restart from server offset cleanly.
          offset = srvOff;
        }
        continue;
      }
      if (!chunkRes.ok) {
        const err = new Error(chunkRes.body.error || `HTTP ${chunkRes.status}`);
        err.status = chunkRes.status;
        throw err;
      }
      hasher.update(bytesBuf);
      offset = chunkRes.body.receivedBytes;
    }

    setLanProgress(true, {
      pct: Math.round(((completedFilesBytes + it.file.size) / Math.max(1, totalCartBytes)) * 100),
      text: t('verifyingSha'),
      speedText: '',
      showCancel: false,
      showRetry: false,
    });
    const finalSha = hasher.digestHex();
    let compRes = null;
    let compBody = {};
    for (let a = 0; a < 3; a += 1) {
      if (st.aborted) throw new Error('aborted');
      try {
        compRes = await fetch(`/api/upload/${entry.uploadId}/complete`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-upload-token': entry.uploadToken,
            'Idempotency-Key': entry.idempotencyKey,
          },
          body: JSON.stringify({ sha256: finalSha }),
        });
        compBody = await compRes.json().catch(() => ({}));
        if (compRes.ok || (compRes.status < 500 && compRes.status !== 408 && compRes.status !== 429)) break;
      } catch (err) {
        if (a === 2) throw err;
      }
      await sleep(800 * (a + 1));
    }
    if (!compRes || !compRes.ok) {
      const status = compRes ? compRes.status : 0;
      const err = new Error(compBody.error || (status ? `HTTP ${status}` : 'network'));
      if (status) err.status = status;
      throw err;
    }
    lastOrder = compBody;
    completedFilesBytes += it.file.size;
  }
  activeUploadState = null;
  return lastOrder;
}

function postSmallOrderXhr(fd, idempKey, totalBytes) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let stallTimer = null;
    let stalled = false;
    const clearStall = () => { if (stallTimer) { clearTimeout(stallTimer); stallTimer = null; } };
    const armStall = () => {
      clearStall();
      stallTimer = setTimeout(() => {
        stalled = true;
        try { xhr.abort(); } catch {}
      }, CHUNK_STALL_MS);
    };
    xhr.open('POST', '/api/orders', true);
    xhr.setRequestHeader('Idempotency-Key', idempKey);
    xhr.timeout = 120000;
    xhr.upload.onprogress = (ev) => {
      armStall();
      const tot = ev.lengthComputable && ev.total > 0 ? ev.total : totalBytes;
      const pct = tot > 0 ? Math.min(95, Math.round((ev.loaded / tot) * 100)) : 30;
      setLanProgress(true, { pct, text: t('uploading'), showCancel: false, showRetry: false });
    };
    xhr.onload = () => {
      clearStall();
      let body = {};
      try { body = JSON.parse(xhr.responseText || '{}'); } catch {}
      resolve({ status: xhr.status, ok: xhr.status >= 200 && xhr.status < 300, body });
    };
    xhr.onerror = () => {
      clearStall();
      const err = new Error('network');
      err.retryable = true;
      reject(err);
    };
    xhr.ontimeout = () => {
      clearStall();
      const err = new Error('timeout');
      err.retryable = true;
      reject(err);
    };
    xhr.onabort = () => {
      clearStall();
      const err = new Error(stalled ? 'stalled' : 'aborted');
      err.retryable = stalled;
      reject(err);
    };
    armStall();
    xhr.send(fd);
  });
}

async function postSmallOrderWithRetry(fdFactory, idempKey, totalBytes) {
  let lastErr = null;
  for (let a = 0; a < SMALL_MAX_ATTEMPTS; a += 1) {
    if (a > 0) {
      setLanProgress(true, {
        pct: 10,
        text: fmt('wifiAutoRetry', { a: a + 1, max: SMALL_MAX_ATTEMPTS }),
        showCancel: false,
        showRetry: false,
      });
      await sleep(900 * a);
    }
    try {
      const res = await postSmallOrderXhr(fdFactory(), idempKey, totalBytes);
      if (res.ok) return res.body;
      const err = new Error(res.body.error || `HTTP ${res.status}`);
      err.status = res.status;
      err.retryable = res.status === 408 || res.status === 429 || res.status >= 500;
      if (!err.retryable) throw err;
      lastErr = err;
    } catch (err) {
      lastErr = err;
      if (!err || !err.retryable) throw err;
    }
  }
  throw lastErr || new Error('network');
}

async function cancelActiveUpload() {
  autoResumeArmed = false;
  if (!activeUploadState) return;
  activeUploadState.aborted = true;
  try { if (activeUploadState.xhr) activeUploadState.xhr.abort(); } catch {}
  for (const entry of activeUploadState.items || []) {
    if (entry.uploadId && entry.uploadToken) {
      fetch(`/api/upload/${entry.uploadId}`, {
        method: 'DELETE',
        headers: { 'x-upload-token': entry.uploadToken },
      }).catch(() => {});
    }
  }
  activeUploadState = null;
  setLanProgress(false);
  $('sendBtn').disabled = false;
  msg(t('uploadCancelled'));
}

async function send() {
  if (!cart.length) return msg(t('needFile'), 'bad');
  if (cart.some((it) => it.pdfLoading)) return msg(t('waitPdf'), 'bad');
  if (cart.some((it) => it.pdfError || it.rangeError)) return msg(t('fixErrors'), 'bad');
  const customer = $('customer').value.trim();
  const phone = $('phone').value.trim();
  if (!customer) return msg(t('badName'), 'bad');

  const sig = cartSignature(customer, phone);
  if (lastSubmittedSig && lastSubmittedSig === sig && lastSubmittedOrder) {
    msg(t('duplicateBlocked'));
    showOrderCard(lastSubmittedOrder, false);
    return;
  }

  const totalBytes = cart.reduce((s, it) => s + it.file.size, 0);
  const needsChunked = totalBytes > SINGLE_SHOT_TOTAL_BYTES || cart.some((it) => it.file.size > SINGLE_SHOT_FILE_BYTES);

  $('sendBtn').disabled = true;
  autoResumeArmed = false;
  msg('');
  if (needsChunked) {
    try {
      const order = await uploadCartChunked(customer, phone);
      lastSubmittedSig = sig;
      lastSubmittedOrder = order;
      pendingSmallOrder = null;
      autoResumeArmed = false;
      setLanProgress(false);
      showOrderCard(order, true);
    } catch (err) {
      if (err && err.message === 'aborted') return;
      const isNet = !err?.status || err.status >= 500 || err.status === 408 || err.status === 429;
      autoResumeArmed = isNet;
      setLanProgress(true, {
        pct: 0,
        text: isNet ? t('wifiDropRetry') : plainError(err.message, err.status),
        showCancel: true,
        showRetry: isNet,
      });
      msg(isNet ? t('wifiDropRetry') : plainError(err.message, err.status), 'bad');
    } finally {
      $('sendBtn').disabled = false;
    }
    return;
  }

  if (!pendingSmallOrder || pendingSmallOrder.sig !== sig) {
    pendingSmallOrder = { sig, key: makeUuid() };
  }
  const makeFd = () => {
    const fd = new FormData();
    fd.append('customer', customer);
    fd.append('phone', phone);
    fd.append('finishing', JSON.stringify([...finishingSel]));
    fd.append('items', JSON.stringify(cart.map(buildItemMeta)));
    for (const it of cart) fd.append('file', it.file);
    return fd;
  };

  setLanProgress(true, { pct: 5, text: t('uploading'), showCancel: false, showRetry: false });
  try {
    const body = await postSmallOrderWithRetry(makeFd, pendingSmallOrder.key, totalBytes);
    lastSubmittedSig = sig;
    lastSubmittedOrder = body;
    pendingSmallOrder = null;
    autoResumeArmed = false;
    setLanProgress(false);
    showOrderCard(body, true);
  } catch (err) {
    const isNet = !err?.status || err.status >= 500 || err.status === 408 || err.status === 429;
    autoResumeArmed = isNet;
    if (isNet) {
      setLanProgress(true, { pct: 0, text: t('wifiDropRetry'), showCancel: false, showRetry: true });
      msg(t('wifiDropRetry'), 'bad');
    } else {
      setLanProgress(false);
      msg(plainError(err.message, err.status), 'bad');
    }
  } finally {
    $('sendBtn').disabled = false;
  }
}

async function pollStatus() {
  if (!currentOrder || !currentOrder.id || !currentOrder.token) return;
  try {
    const r = await fetch(`/api/orders/${currentOrder.id}?token=${encodeURIComponent(currentOrder.token)}`);
    if (r.status === 404) {
      if ($('pollNetNote')) $('pollNetNote').classList.add('hidden');
      resetForm();
      return;
    }
    if (!r.ok) {
      if ($('pollNetNote')) {
        $('pollNetNote').textContent = t('pollOffline');
        $('pollNetNote').classList.remove('hidden');
      }
      return;
    }
    if ($('pollNetNote')) $('pollNetNote').classList.add('hidden');
    const o = await r.json();
    currentOrder.price = o.price;
    currentOrder.rate = o.rate;
    currentOrder.copies = o.copies;
    currentOrder.pages = o.pages;
    currentOrder.colour = o.colour;
    currentOrder.items = o.items;
    currentOrder.status = o.status;
    currentOrder.assignedCounterId = o.assignedCounterId || '';
    currentOrder.assignedCounterName = o.assignedCounterName || '';
    currentOrder.assignedPrinterLabel = o.assignedPrinterLabel || '';
    currentOrder.fileDeleted = !!o.fileDeleted;
    currentOrder.finishedAt = o.finishedAt || currentOrder.finishedAt || '';
    currentOrder.expiresAt = o.expiresAt || currentOrder.expiresAt || '';
    currentOrder.deleteAfterPrintAt = o.deleteAfterPrintAt || currentOrder.deleteAfterPrintAt || '';
    if (o.tokenNo) currentOrder.tokenNo = o.tokenNo;
    $('tokenNo').textContent = '#' + String(currentOrder.tokenNo || 0).padStart(3, '0');
    $('statusBadge').textContent = statusBadgeLabel(o.status);
    $('statusBadge').className = 'badge ' + o.status;
    updateStatusStepper(o.status);
    $('statusPrice').textContent = '₹' + fmtMoney(o.price);
    renderBill(o);
    renderUpi(currentOrder);
    renderCounterAssignment(currentOrder);
    renderPrivacyStatus(currentOrder);
    const map = {
      Pending: ['pendingText', false],
      Approved: ['approvedText', false],
      PrintFailed: ['failedText', false],
      needs_review: ['needsReviewText', false],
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
  } catch {
    if ($('pollNetNote')) {
      $('pollNetNote').textContent = t('pollOffline');
      $('pollNetNote').classList.remove('hidden');
    }
  }
}

function disposeItem(it) {
  if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
  if (it.renderTask) try { it.renderTask.cancel(); } catch {}
  if (it.pdfTask) try { it.pdfTask.destroy(); } catch {}
}

function clearCart() {
  for (const it of cart) disposeItem(it);
  cart = [];
}

function resetForm() {
  if (pollTimer) clearInterval(pollTimer);
  if (privacyTimer) clearInterval(privacyTimer);
  pollTimer = null;
  privacyTimer = null;
  currentOrder = null;
  renderCounterAssignment(null);
  renderPrivacyStatus(null);
  if ($('pollNetNote')) $('pollNetNote').classList.add('hidden');
  activeUploadState = null;
  pendingSmallOrder = null;
  autoResumeArmed = false;
  lastSubmittedSig = '';
  lastSubmittedOrder = null;
  setLanProgress(false);
  try {
    sessionStorage.removeItem(ORDER_STORE_KEY);
  } catch {}
  if ($('statusPageRoot')) {
    if ($('statusCard')) $('statusCard').classList.add('hidden');
    if ($('emptyStatusCard')) $('emptyStatusCard').classList.remove('hidden');
    return;
  }
  $('statusCard').classList.add('hidden');
  $('formCard').classList.remove('hidden');
  $('upiPay').classList.add('hidden');
  if ($('waReorder')) $('waReorder').classList.add('hidden');
  $('billLine').textContent = '';
  $('file').value = '';
  clearCart();
  renderCart();
  msg('');
}

function updateItemLive(idx) {
  const it = cart[idx];
  if (!it) return;
  const priceEl = document.querySelector(`[data-item-price="${idx}"]`);
  if (priceEl) priceEl.textContent = '₹' + fmtMoney(itemPrice(it));
  const sumEl = document.querySelector(`[data-item-summary="${idx}"]`);
  if (sumEl) sumEl.textContent = itemSummaryText(it);
  const rangeErrEl = document.querySelector(`[data-range-err="${idx}"]`);
  if (rangeErrEl) rangeErrEl.classList.toggle('hidden', !it.rangeError);
  const rangeInp = document.querySelector(`input[data-field="pageRange"][data-idx="${idx}"]`);
  if (rangeInp) rangeInp.classList.toggle('invalid', !!it.rangeError);
  const colourInp = document.querySelector(`input[data-field="colourPages"][data-idx="${idx}"]`);
  if (colourInp) {
    const cp = parsePageRange(it.colourPages || '', it.pages);
    const base = parsePageRange(it.pageRange, it.pages);
    const baseSet = new Set(base.ok && base.pages ? base.pages : Array.from({ length: it.pages }, (_, k) => k + 1));
    const bad = !!(String(it.colourPages || '').trim() && (!cp.ok || (cp.pages || []).some((pg) => !baseSet.has(pg))));
    colourInp.classList.toggle('invalid', bad);
  }
  const allBtn = document.querySelector(`button[data-range-all="${idx}"]`);
  if (allBtn) allBtn.classList.toggle('on', !String(it.pageRange || '').trim());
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

if ($('langSwitch')) {
  $('langSwitch').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-lang]');
    if (!btn || !T[btn.dataset.lang]) return;
    lang = btn.dataset.lang;
    try { localStorage.setItem(LANG_STORE_KEY, lang); } catch {}
    stopSpeech();
    applyLang();
  });
}

if ($('voiceGuideBtn')) {
  $('voiceGuideBtn').addEventListener('click', () => {
    if (isSpeaking) {
      stopSpeech();
      return;
    }
    voiceAutoConfirm = true;
    speakText(t('voiceGuideSpeech'), 'voiceToast', t('voiceSpeaking'));
  });
}

if ($('speakTokenBtn')) {
  $('speakTokenBtn').addEventListener('click', () => {
    if (currentOrder) speakOrderToken(currentOrder);
  });
}

if ($('refreshStatusBtn')) {
  $('refreshStatusBtn').addEventListener('click', pollStatus);
}

if ($('file')) {
  $('file').addEventListener('change', () => {
    addFiles($('file').files);
    $('file').value = '';
  });
}

if ($('fileList')) {
  $('fileList').addEventListener('input', (e) => {
    const inp = e.target.closest('input[data-field]');
    if (!inp) return;
    const idx = parseInt(inp.dataset.idx, 10);
    const it = cart[idx];
    if (!it) return;
    if (inp.dataset.field === 'pageRange') {
      it.pageRange = inp.value;
      const parsed = parsePageRange(it.pageRange, it.pages);
      it.rangeError = parsed.ok ? '' : parsed.error;
      updateItemLive(idx);
      return;
    }
    if (inp.dataset.field === 'colourPages') {
      it.colourPages = inp.value;
      updateItemLive(idx);
      return;
    }
    const max = inp.dataset.field === 'copies' ? 500 : 2000;
    it[inp.dataset.field] = clampInt(inp.value, 1, max, 1);
    const parsed = parsePageRange(it.pageRange, it.pages);
    it.rangeError = parsed.ok ? '' : parsed.error;
    updateItemLive(idx);
  });

  $('fileList').addEventListener('change', (e) => {
    const inp = e.target.closest('input[data-field]');
    if (!inp || inp.dataset.field === 'pageRange') return;
    const idx = parseInt(inp.dataset.idx, 10);
    const it = cart[idx];
    if (!it) return;
    inp.value = it[inp.dataset.field];
  });

  $('fileList').addEventListener('click', (e) => {
    const rm = e.target.closest('button[data-rm]');
    if (rm) {
      const idx = parseInt(rm.dataset.rm, 10);
      const removed = cart.splice(idx, 1)[0];
      if (removed) disposeItem(removed);
      return renderCart();
    }
    const colBtn = e.target.closest('button[data-col]');
    if (colBtn) {
      const it = cart[parseInt(colBtn.dataset.idx, 10)];
      if (!it) return;
      it.colour = colBtn.dataset.col;
      return renderCart();
    }
    const tog = e.target.closest('button[data-pdf-toggle]');
    if (tog) {
      const it = cart[parseInt(tog.dataset.pdfToggle, 10)];
      if (!it) return;
      it.previewOpen = !it.previewOpen;
      return renderCart();
    }
    const prev = e.target.closest('button[data-pdf-prev]');
    if (prev) {
      const it = cart[parseInt(prev.dataset.pdfPrev, 10)];
      if (!it || it.previewPage <= 1) return;
      it.previewPage -= 1;
      return renderCart();
    }
    const next = e.target.closest('button[data-pdf-next]');
    if (next) {
      const it = cart[parseInt(next.dataset.pdfNext, 10)];
      if (!it || it.previewPage >= it.detectedPages) return;
      it.previewPage += 1;
      return renderCart();
    }
    const allBtn = e.target.closest('button[data-range-all]');
    if (allBtn) {
      const it = cart[parseInt(allBtn.dataset.rangeAll, 10)];
      if (!it) return;
      it.pageRange = '';
      it.rangeError = '';
      return renderCart();
    }
    const dup = e.target.closest('button[data-duplex]');
    if (dup) {
      const it = cart[parseInt(dup.dataset.idx, 10)];
      if (!it) return;
      it.duplex = dup.dataset.duplex === '1';
      return renderCart();
    }
    const pps = e.target.closest('button[data-pps]');
    if (pps) {
      const it = cart[parseInt(pps.dataset.idx, 10)];
      if (!it) return;
      it.pagesPerSheet = clampInt(pps.dataset.pps, 1, 4, 1);
      return renderCart();
    }
    const fit = e.target.closest('button[data-fita4]');
    if (fit) {
      const it = cart[parseInt(fit.dataset.fita4, 10)];
      if (!it) return;
      it.fitA4 = !it.fitA4;
      return renderCart();
    }
    const scanBtn = e.target.closest('button[data-photo-enhance]');
    if (scanBtn) {
      const it = cart[parseInt(scanBtn.dataset.photoEnhance, 10)];
      if (!it) return;
      it.photoEnhance = !it.photoEnhance;
      return renderCart();
    }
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
        activeUploadState = null;
        renderCart();
      }, maxLanBytes());
    }
  });
}

if ($('sendBtn')) $('sendBtn').addEventListener('click', send);
if ($('cancelUploadBtn')) $('cancelUploadBtn').addEventListener('click', cancelActiveUpload);
if ($('retryUploadBtn')) $('retryUploadBtn').addEventListener('click', send);
let custReceiptInstance = null;
function openCustomerReceipt() {
  if (!currentOrder || !window.PrintSmartReceipt || !$('receiptModal') || !$('receiptPrinterMount')) return;
  if (custReceiptInstance) { custReceiptInstance.destroy(); custReceiptInstance = null; }
  const rawItems = Array.isArray(currentOrder.items) && currentOrder.items.length ? currentOrder.items : [currentOrder];
  const items = rawItems.map((it) => ({
    name: `${it.file || currentOrder.file || 'Print'} (${it.colour || currentOrder.colour || 'B/W'})`,
    quantity: Number(it.copies) || 1,
    price: (Number(it.price) || 0) / Math.max(1, Number(it.copies) || 1),
    lineTotal: Number(it.price) || 0,
  }));
  const finishing = Array.isArray(currentOrder.finishing)
    ? currentOrder.finishing.map((f) => ({ id: f.id, label: f.id, price: Number(f.price) || 0 }))
    : [];
  $('receiptModal').classList.remove('hidden');
  custReceiptInstance = window.PrintSmartReceipt.mount($('receiptPrinterMount'), {
    store: currentOrder.shopName || shop.name || 'PrintSmart Arena',
    address: currentOrder.customer || 'Walk-in',
    counter: currentOrder.assignedCounterName || '',
    date: currentOrder.created ? new Date(currentOrder.created).toLocaleString() : new Date().toLocaleString(),
    orderNumber: String(currentOrder.tokenNo || 0).padStart(3, '0'),
    paymentMethod: currentOrder.paymentMethod || 'Counter',
    items,
    finishing,
    totalOverride: Number(currentOrder.price) || 0,
    currency: '₹',
    autoPrint: true,
    labels: {
      pullToTear: t('receiptPullHint'),
      footerNote: t('receiptFooter'),
    },
  });
}
function closeCustomerReceipt() {
  if ($('receiptModal')) $('receiptModal').classList.add('hidden');
  if (custReceiptInstance) { custReceiptInstance.destroy(); custReceiptInstance = null; }
}
if ($('viewReceiptBtn')) $('viewReceiptBtn').addEventListener('click', openCustomerReceipt);
if ($('receiptModalClose')) $('receiptModalClose').addEventListener('click', closeCustomerReceipt);
if ($('receiptModalDone')) $('receiptModalDone').addEventListener('click', closeCustomerReceipt);
if ($('receiptModal')) $('receiptModal').addEventListener('click', (e) => { if (e.target === $('receiptModal')) closeCustomerReceipt(); });
if ($('receiptPrintBtn')) $('receiptPrintBtn').addEventListener('click', () => {
  document.body.classList.add('psr-printing-now');
  window.print();
  setTimeout(() => document.body.classList.remove('psr-printing-now'), 500);
});
window.addEventListener('online', () => {
  if (!shopLoaded) loadShop();
  if (autoResumeArmed && $('sendBtn') && !$('sendBtn').disabled && cart.length) {
    autoResumeArmed = false;
    setTimeout(() => {
      if ($('sendBtn') && !$('sendBtn').disabled && cart.length) send();
    }, 600);
  }
  if (currentOrder && pollTimer) pollStatus();
});
if ($('newOrder')) $('newOrder').addEventListener('click', () => {
  const active = currentOrder && !['Done', 'Rejected'].includes(currentOrder.status);
  if (active && !confirm(t('newOrderConfirm'))) return;
  resetForm();
});

applyLang();
loadShop().then(() => {
  const qs = new URLSearchParams(location.search);
  const qId = (qs.get('id') || '').trim();
  const qTok = (qs.get('token') || '').trim();
  if (qId && qTok) {
    showOrderCard({ id: qId, token: qTok, tokenNo: 0, price: 0, status: 'Pending' });
    return;
  }
  try {
    const saved = JSON.parse(sessionStorage.getItem(ORDER_STORE_KEY) || 'null');
    if (saved && saved.id && saved.token) {
      showOrderCard(saved);
      return;
    }
  } catch {}
  if ($('statusPageRoot')) {
    if ($('statusCard')) $('statusCard').classList.add('hidden');
    if ($('emptyStatusCard')) $('emptyStatusCard').classList.remove('hidden');
  }
});
