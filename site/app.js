// print.arenaai.in download portal: YAML feed parser, channel switcher, 3-way i18n, video chapters, and install checklist.
'use strict';

const FEEDS = {
  stable: 'updates/printsmart-arena/latest.yml',
  beta: 'updates/printsmart-arena/beta.yml',
};

const LANG_KEY = 'psa_site_lang';
const CHECKLIST_KEY = 'psa_install_checklist';

function fmtSize(bytes) {
  const n = Number(bytes);
  if (!n || !Number.isFinite(n) || n <= 0) return '—';
  return (n / 1024 / 1024).toFixed(1) + ' MB';
}

function parseFeedYaml(text) {
  if (!text || typeof text !== 'string') return null;
  const clean = text.replace(/\r\n/g, '\n');

  const versionMatch = /^version:\s*['"]?([^\s'"]+)['"]?/m.exec(clean);
  const urlMatch = /^\s*-\s*url:\s*['"]?([^\n'"]+)['"]?/m.exec(clean)
    || /^path:\s*['"]?([^\n'"]+)['"]?/m.exec(clean);
  const sizeMatch = /^\s*size:\s*(\d+)/m.exec(clean);
  const shaMatch = /^\s*sha512:\s*['"]?([A-Za-z0-9+/=_-]+)['"]?/m.exec(clean);
  const dateMatch = /^releaseDate:\s*['"]?([^'"\n]+)['"]?/m.exec(clean);

  const version = versionMatch ? versionMatch[1].trim() : '';
  const rawFile = urlMatch ? urlMatch[1].trim() : '';

  if (!version || !rawFile || rawFile.includes('..') || /[\\/]/.test(rawFile) || rawFile === '.') {
    return null;
  }

  return {
    version,
    file: rawFile,
    size: sizeMatch ? Number(sizeMatch[1]) : 0,
    sha512: shaMatch ? shaMatch[1].trim() : '',
    releaseDate: dateMatch ? dateMatch[1].trim() : '',
  };
}

const PORTAL_I18N = {
  hi: {
    onlinePill: 'Server Online',
    officialRelease: 'Official desktop release · print.arenaai.in',
    heroTitle: 'PrintSmart Arena Desktop',
    heroLede: 'Windows 10/11 · 64-bit · EN / हिंदी / తెలుగు · QR upload → Approve = Print',
    dlHeading: 'Windows ke liye Download',
    dlSub: 'Windows 10 / Windows 11 · 64-bit (x64) · NSIS Installer',
    channelStable: 'Stable',
    channelBeta: 'Beta',
    lblVersion: 'Version:',
    lblSize: 'Size:',
    lblChannel: 'Channel:',
    lblUpdated: 'Updated:',
    lblSha: 'SHA-512:',
    dlBtnText: 'Download PrintSmart Arena',
    dlChecking: 'Installer check ho raha hai…',
    dlReady: 'Download ready. Install karke 2-minute wizard poora karo.',
    dlMissing: 'Installer download is page par abhi taiyaar ho raha hai — button abhi kaam nahi karega. Turant setup ke liye neeche WhatsApp support par message karein.',
    dlUnsignedTip: 'App abhi code-signed nahi hai → Windows SmartScreen warning aa sakti hai. Neeche 4-step visual guide dekho.',
    ssStripTitle: 'Blue screen aaye to ghabrayein nahi — sirf 2 click:',
    ssStep1: 'Pehle chhote “More info” link par click karein',
    ssStep2: 'Phir “Run anyway” button dabayein — installer start ho jayega',
    ssStripMore: 'Photo guide dekhein ↓',
    setupEyebrow: 'Setup Guide',
    setupTitle: 'Apne counter par PrintSmart setup karein',
    step1Title: 'Download + SmartScreen allow',
    step1Desc: '.exe run karo. Blue SmartScreen dikhe to More info → Run anyway dabao. Antivirus roke to Allow / Restore karo.',
    step2Title: '2-Minute Wizard',
    step2Desc: 'Shop name, B/W-Colour rate, B/W + Colour printers chuno, Test Print dabao. QR poster print karo.',
    step3Title: 'Counter par lagao',
    step3Desc: 'QR poster chipkao. Customer scan karega, PDF/photo bhejega, Rush Mode ya Khata ke saath Approve = Print.',
    secGuideEyebrow: 'Visual Security Guide',
    secGuideTitle: 'SmartScreen, Antivirus aur Firewall (4 easy steps)',
    secGuideDesc: 'Pehli baar unsigned .exe chalane par Windows yeh 4 screen dikha sakta hai. Darne ki baat nahi — bas highlighted button dabao.',
    vg1Title: '1. SmartScreen: "More info" dabao',
    vg1Desc: '"Windows protected your PC" blue box aaye to Don\'t run mat dabao — chhote "More info" link par click karo.',
    vg2Title: '2. SmartScreen: "Run anyway" dabao',
    vg2Desc: 'Ab neeche naya button khulega. "Run anyway" dabao — installer turant start ho jayega.',
    vg3Title: '3. Windows Defender / Antivirus',
    vg3Desc: 'Agar Defender file block kare to Protection history mein jakar "Allow on device" ya "Restore" chuno.',
    vg4Title: '4. Windows Firewall (QR Upload)',
    vg4Desc: 'Customer phone Wi-Fi par connect ho sake isliye "Private networks" tick karke "Allow access" dabao.',
    guideFilmTitle: 'Setup guide film — 2 minute mein counter ready',
    guideFilmSub: 'Download, wizard, QR poster — phir customer scan, ek bada Approve, print bahar. Step by step, bilkul aise hi hoga.',
    guideFilmPlay: 'Guide film dekho',
    guideFilmLangNote: 'Hindi chunne par Hindi guide film chalegi; English aur Telugu par English guide film.',
    videoEyebrow: 'Film dekho',
    videoTitle: 'PrintSmart 59 Second Mein',
    videoDesc: 'QR scan se lekar Approve, UPI aur Khata tak — poora counter flow ek chhote film mein.',
    videoPosterTitle: 'PrintSmart film',
    videoPosterSub: 'WhatsApp file-hunting band · QR upload · Ek bada Approve · 0% UPI cost · Khata ready',
    videoPlayText: 'Film dekho (0:59)',
    videoDuration: '0:59 · Hindi film',
    videoLangNote: 'Hindi chunne par Hindi film chalegi; English aur Telugu par English film.',
    checklistEyebrow: 'First-Install Checklist',
    checklistTitle: 'Shop ready check (auto-saved)',
    checklistDesc: 'Install karne ke baad yeh 5 cheezein tick karo — aapke browser mein save rahegi.',
    chk1: 'SmartScreen allow karke app install kiya (More info → Run anyway)',
    chk2: 'Settings → Test Print se B/W aur Colour printer check kiya',
    chk3: 'Phone se QR scan karke ek sample PDF/photo upload test kiya',
    chk4: 'Exam Rush Mode aur keyboard shortcuts (Enter / K / R / W) dekhe',
    chk5: 'Customer token board ke liye /display screen open karke check ki',
    chkReset: 'Checklist reset karo',
    helpEyebrow: 'Troubleshooting & Help',
    helpTitle: 'Aam sawal aur support',
    helpDesc: 'WhatsApp support EN/हिंदी/తెలుగు · remote setup help.',
    help1Title: 'Customer phone connect nahi ho raha?',
    help1Desc: '1) Phone aur PC same Wi-Fi par ho (ya Cloud QR use karo). 2) Windows Firewall mein "Allow access" dabao. 3) App header mein customer link phone browser par khol ke test karo.',
    help2Title: 'Printer print nahi kar raha?',
    help2Desc: 'Windows Settings → Printers mein printer Online dikhe. App → Settings → Printer & Alerts mein B/W aur Colour printer chuno aur Test Print dabao.',
    relEyebrow: 'Releases',
    relTitle: 'Version history',
    relDesc: 'Latest build isi page par. Installed app mein auto-update apne aap hota hai.',
    supportNote: 'Support number app ke andar "Call support" button par milega. Setup help WhatsApp par milti hai.',
    backHome: '← Home par wapas',
  },
  en: {
    onlinePill: 'Server Online',
    officialRelease: 'Official desktop release · print.arenaai.in',
    heroTitle: 'PrintSmart Arena Desktop',
    heroLede: 'Windows 10/11 · 64-bit · EN / हिंदी / తెలుగు · QR upload → Approve = Print',
    dlHeading: 'Download for Windows',
    dlSub: 'Windows 10 / Windows 11 · 64-bit (x64) · NSIS Installer',
    channelStable: 'Stable',
    channelBeta: 'Beta',
    lblVersion: 'Version:',
    lblSize: 'Size:',
    lblChannel: 'Channel:',
    lblUpdated: 'Updated:',
    lblSha: 'SHA-512:',
    dlBtnText: 'Download PrintSmart Arena',
    dlChecking: 'Checking installer feed…',
    dlReady: 'Download ready. Run the installer and finish the 2-minute wizard.',
    dlMissing: 'The installer download is still being prepared on this page — the button will not work yet. For immediate setup, message WhatsApp support below.',
    dlUnsignedTip: 'The installer is currently unsigned → Windows SmartScreen may appear. Follow the 4-step visual guide below.',
    ssStripTitle: 'If the blue screen appears, do not worry — just 2 clicks:',
    ssStep1: 'First click the small “More info” link',
    ssStep2: 'Then click “Run anyway” — the installer will start',
    ssStripMore: 'See photo guide ↓',
    setupEyebrow: 'Setup Guide',
    setupTitle: 'Set up PrintSmart at your counter',
    step1Title: 'Download + allow SmartScreen',
    step1Desc: 'Run the .exe. On the blue SmartScreen prompt click More info → Run anyway. If antivirus blocks it, choose Allow / Restore.',
    step2Title: '2-Minute Wizard',
    step2Desc: 'Enter shop name, B/W & Colour rates, pick B/W + Colour printers, hit Test Print, and print your QR poster.',
    step3Title: 'Place on counter',
    step3Desc: 'Stick the QR poster on your counter. Customers scan and send files; manage queue with Rush Mode, Khata, and Approve = Print.',
    secGuideEyebrow: 'Visual Security Guide',
    secGuideTitle: 'SmartScreen, Antivirus & Firewall (4 visual steps)',
    secGuideDesc: 'First-time launch of an unsigned Windows installer may show these prompts. Click the highlighted button shown in each card.',
    vg1Title: '1. SmartScreen: Click "More info"',
    vg1Desc: 'When the blue "Windows protected your PC" screen shows up, click the small "More info" link instead of Don\'t run.',
    vg2Title: '2. SmartScreen: Click "Run anyway"',
    vg2Desc: 'The hidden "Run anyway" button appears at the bottom right. Click it to launch setup.',
    vg3Title: '3. Windows Defender / Antivirus',
    vg3Desc: 'If Defender flags the installer, open Protection history and choose "Allow on device" or "Restore".',
    vg4Title: '4. Windows Firewall (LAN QR Upload)',
    vg4Desc: 'To let customer phones reach your counter PC over shop Wi-Fi, keep "Private networks" checked and click "Allow access".',
    guideFilmTitle: 'Setup guide film — counter ready in 2 minutes',
    guideFilmSub: 'Download, wizard, QR poster — then customer scans, one big Approve, print comes out. Step by step, exactly like this.',
    guideFilmPlay: 'Watch the guide film',
    guideFilmLangNote: 'Hindi plays the Hindi guide film; English and Telugu play the English guide film.',
    videoEyebrow: 'Watch the film',
    videoTitle: 'PrintSmart in 59 Seconds',
    videoDesc: 'From QR scan to Approve, UPI and Khata — the full counter flow in one short film.',
    videoPosterTitle: 'The PrintSmart film',
    videoPosterSub: 'No WhatsApp file-hunting · QR upload · One big Approve · 0% UPI cost · Khata ready',
    videoPlayText: 'Watch the film (0:59)',
    videoDuration: '0:59 · English film',
    videoLangNote: 'Hindi plays the Hindi film; English and Telugu play the English film.',
    checklistEyebrow: 'First-Install Checklist',
    checklistTitle: 'Shop readiness check (auto-saved)',
    checklistDesc: 'Verify these 5 milestones right after installing. Progress is saved automatically in your browser.',
    chk1: 'Bypassed SmartScreen and completed setup (More info → Run anyway)',
    chk2: 'Verified B/W and Colour printers via Settings → Test Print',
    chk3: 'Scanned the QR poster from a phone and sent a test PDF/photo',
    chk4: 'Tested Exam Rush Mode and counter shortcuts (Enter / K / R / W)',
    chk5: 'Opened /display to verify the live customer token board',
    chkReset: 'Reset checklist',
    helpEyebrow: 'Troubleshooting & Help',
    helpTitle: 'Common questions & support',
    helpDesc: 'WhatsApp support EN/हिंदी/తెలుగు · remote setup help.',
    help1Title: 'Customer phone not connecting?',
    help1Desc: '1) Keep phone and PC on the same Wi-Fi (or use Cloud QR). 2) Click "Allow access" in Windows Firewall. 3) Open the header customer link in the phone browser to test.',
    help2Title: 'Printer not printing?',
    help2Desc: 'Confirm the printer is Online in Windows Settings → Printers. Pick separate B/W & Colour printers in App → Settings → Printer & Alerts and run Test Print.',
    relEyebrow: 'Releases',
    relTitle: 'Version history',
    relDesc: 'Latest installer is served here. Installed desktop apps auto-update silently in the background.',
    supportNote: 'Find the support phone number inside the app via "Call support". Setup help is available on WhatsApp.',
    backHome: '← Back to Home',
  },
  te: {
    onlinePill: 'సర్వర్ ఆన్‌లైన్',
    officialRelease: 'అధికారిక డెస్క్‌టాప్ రిలీజ్ · print.arenaai.in',
    heroTitle: 'PrintSmart Arena Desktop',
    heroLede: 'Windows 10/11 · 64-bit · EN / हिंदी / తెలుగు · QR అప్‌లోడ్ → Approve = Print',
    dlHeading: 'Windows కోసం డౌన్‌లోడ్',
    dlSub: 'Windows 10 / Windows 11 · 64-bit (x64) · NSIS ఇన్‌స్టాలర్',
    channelStable: 'స్టేబుల్',
    channelBeta: 'బీటా',
    lblVersion: 'వెర్షన్:',
    lblSize: 'సైజు:',
    lblChannel: 'ఛానల్:',
    lblUpdated: 'అప్‌డేట్:',
    lblSha: 'SHA-512:',
    dlBtnText: 'PrintSmart Arena డౌన్‌లోడ్',
    dlChecking: 'ఇన్‌స్టాలర్ వివరాలు తనిఖీ అవుతున్నాయి…',
    dlReady: 'డౌన్‌లోడ్ సిద్ధంగా ఉంది. ఇన్‌స్టాల్ చేసి 2-నిమిషాల విజార్డ్ పూర్తి చేయండి.',
    dlMissing: 'ఇన్‌స్టాలర్ డౌన్‌లోడ్ ఈ పేజీలో ఇంకా సిద్ధమవుతోంది — బటన్ ఇంకా పనిచేయదు. వెంటనే సెటప్ కోసం క్రింద WhatsApp సపోర్ట్‌కు మెసేజ్ చేయండి.',
    dlUnsignedTip: 'యాప్ ఇంకా code-signed కాదు → Windows SmartScreen రావచ్చు. క్రింద 4-దశల విజువల్ గైడ్ చూడండి.',
    ssStripTitle: 'నీలి స్క్రీన్ వస్తే భయపడకండి — కేవలం 2 క్లిక్‌లు:',
    ssStep1: 'ముందు చిన్న “More info” లింక్ నొక్కండి',
    ssStep2: 'తర్వాత “Run anyway” నొక్కండి — ఇన్‌స్టాలర్ మొదలవుతుంది',
    ssStripMore: 'ఫోటో గైడ్ చూడండి ↓',
    setupEyebrow: 'సెటప్ గైడ్',
    setupTitle: 'మీ కౌంటర్‌లో PrintSmart సెటప్ చేయండి',
    step1Title: 'డౌన్‌లోడ్ + SmartScreen అనుమతి',
    step1Desc: '.exe రన్ చేయండి. నీలి SmartScreen వస్తే More info → Run anyway నొక్కండి. యాంటీవైరస్ ఆపితే Allow / Restore చేయండి.',
    step2Title: '2-నిమిషాల విజార్డ్',
    step2Desc: 'షాప్ పేరు, B/W-Colour ధరలు, ప్రింటర్లు ఎంచుకుని Test Print నొక్కండి. QR పోస్టర్ ప్రింట్ చేయండి.',
    step3Title: 'కౌంటర్‌లో ఉంచండి',
    step3Desc: 'QR పోస్టర్ అంటించండి. కస్టమర్లు స్కాన్ చేసి ఫైల్ పంపిస్తారు; Rush Mode & ఖాతాతో Approve = Print.',
    secGuideEyebrow: 'విజువల్ సెక్యూరిటీ గైడ్',
    secGuideTitle: 'SmartScreen, యాంటీవైరస్ & ఫైర్‌వాల్ (4 సులభ దశలు)',
    secGuideDesc: 'మొదటిసారి ఇన్‌స్టాలర్ రన్ చేసినప్పుడు Windows ఈ స్క్రీన్లు చూపవచ్చు. హైలైట్ చేసిన బటన్ నొక్కండి.',
    vg1Title: '1. SmartScreen: "More info" నొక్కండి',
    vg1Desc: '"Windows protected your PC" నీలి బాక్స్ వస్తే చిన్న "More info" లింక్ పై క్లిక్ చేయండి.',
    vg2Title: '2. SmartScreen: "Run anyway" నొక్కండి',
    vg2Desc: 'క్రింద కొత్త బటన్ వస్తుంది. సెటప్ ప్రారంభించడానికి "Run anyway" నొక్కండి.',
    vg3Title: '3. Windows Defender / యాంటీవైరస్',
    vg3Desc: 'Defender బ్లాక్ చేస్తే Protection history లోకి వెళ్లి "Allow on device" లేదా "Restore" ఎంచుకోండి.',
    vg4Title: '4. Windows Firewall (QR అప్‌లోడ్)',
    vg4Desc: 'కస్టమర్ ఫోన్లు షాప్ Wi-Fi ద్వారా కనెక్ట్ కావడానికి "Private networks" టిక్ చేసి "Allow access" నొక్కండి.',
    guideFilmTitle: 'సెటప్ గైడ్ ఫిల్మ్ — 2 నిమిషాల్లో కౌంటర్ సిద్ధం',
    guideFilmSub: 'Download, wizard, QR poster — తర్వాత customer scan, ఒక పెద్ద Approve, print బయటకు. Step by step, సరిగ్గా ఇలాగే.',
    guideFilmPlay: 'గైడ్ ఫిల్మ్ చూడండి',
    guideFilmLangNote: 'Hindi ఎంచుకుంటే Hindi guide film; English మరియు Telugu కు English guide film.',
    videoEyebrow: 'ఫిల్మ్ చూడండి',
    videoTitle: '59 సెకన్లలో PrintSmart',
    videoDesc: 'QR స్కాన్ నుండి Approve, UPI మరియు ఖాతా వరకు — పూర్తి కౌంటర్ ప్రక్రియ ఒక చిన్న ఫిల్మ్‌లో.',
    videoPosterTitle: 'PrintSmart ఫిల్మ్',
    videoPosterSub: 'WhatsApp ఫైల్ వెతకడం ఆపండి · QR అప్‌లోడ్ · ఒక పెద్ద Approve · 0% UPI ఖర్చు · ఖాతా సిద్ధం',
    videoPlayText: 'ఫిల్మ్ చూడండి (0:59)',
    videoDuration: '0:59 · English film',
    videoLangNote: 'Hindi ఎంచుకుంటే Hindi ఫిల్మ్; English మరియు Telugu కు English ఫిల్మ్.',
    checklistEyebrow: 'మొదటి ఇన్‌స్టాల్ చెక్‌లిస్ట్',
    checklistTitle: 'షాప్ సిద్ధత తనిఖీ (ఆటో-సేవ్)',
    checklistDesc: 'ఇన్‌స్టాల్ చేసిన తర్వాత ఈ 5 అంశాలను టిక్ చేయండి — మీ బ్రౌజర్‌లో సేవ్ అవుతాయి.',
    chk1: 'SmartScreen అనుమతించి ఇన్‌స్టాల్ పూర్తి చేశాను (More info → Run anyway)',
    chk2: 'Settings → Test Print ద్వారా B/W & Colour ప్రింటర్లు పరీక్షించాను',
    chk3: 'ఫోన్‌తో QR స్కాన్ చేసి టెస్ట్ PDF/ఫోటో అప్‌లోడ్ చేశాను',
    chk4: 'Exam Rush Mode & కీబోర్డ్ షార్ట్‌కట్లు (Enter / K / R / W) చూశాను',
    chk5: 'కస్టమర్ టోకెన్ బోర్డు కోసం /display స్క్రీన్ ఓపెన్ చేసి చూశాను',
    chkReset: 'చెక్‌లిస్ట్ రీసెట్ చేయండి',
    helpEyebrow: 'సహాయం & ట్రబుల్‌షూటింగ్',
    helpTitle: 'సాధారణ ప్రశ్నలు & సపోర్ట్',
    helpDesc: 'WhatsApp సపోర్ట్ EN/हिंदी/తెలుగు · రిమోట్ సెటప్ సహాయం.',
    help1Title: 'కస్టమర్ ఫోన్ కనెక్ట్ కావడం లేదా?',
    help1Desc: '1) ఫోన్ మరియు PC ఒకే Wi-Fi లో ఉండాలి (లేదా Cloud QR వాడండి). 2) Windows Firewall లో "Allow access" నొక్కండి. 3) హెడర్ లింక్ ఫోన్ బ్రౌజర్‌లో తెరిచి టెస్ట్ చేయండి.',
    help2Title: 'ప్రింటర్ ప్రింట్ చేయడం లేదా?',
    help2Desc: 'Windows Settings → Printers లో Online లో ఉందో చూడండి. యాప్ Settings → Printer & Alerts లో ప్రింటర్లు ఎంచుకుని Test Print నొక్కండి.',
    relEyebrow: 'రిలీజ్‌లు',
    relTitle: 'వెర్షన్ హిస్టరీ',
    relDesc: 'తాజా బిల్డ్ ఇక్కడే ఉంటుంది. ఇన్‌స్టాల్ చేసిన యాప్‌లో ఆటో-అప్‌డేట్ జరుగుతుంది.',
    supportNote: 'యాప్‌లోని "Call support" బటన్ ద్వారా సపోర్ట్ నంబర్ పొందండి. పైలట్ షాపులకు కౌంటర్ వద్దే డెమో ఇస్తారు.',
    backHome: '← హోమ్‌కు వెళ్ళండి',
  },
};

const VIDEO_CHAPTERS = {
  '0:00': {
    hi: '0:00 — WhatsApp par file dhundhna band karo: bheed, pen drive, galat file.',
    en: '0:00 — Stop hunting files on WhatsApp: crowd, pen drive, wrong file.',
    te: '0:00 — WhatsApp లో ఫైల్ వెతకడం ఆపండి: రద్దీ, పెన్ డ్రైవ్, తప్పు ఫైల్.',
  },
  '0:10': {
    hi: '0:10 — Customer shop QR scan karke apne phone se file upload karta hai.',
    en: '0:10 — The customer scans the shop QR and uploads from their own phone.',
    te: '0:10 — కస్టమర్ షాప్ QR స్కాన్ చేసి తన ఫోన్ నుండి ఫైల్ అప్‌లోడ్ చేస్తారు.',
  },
  '0:20': {
    hi: '0:20 — Pages aur amount auto. Ek bada Approve dabao, printing shuru.',
    en: '0:20 — Pages and amount come automatically. One big Approve, printing starts.',
    te: '0:20 — పేజీలు, మొత్తం ఆటోమేటిక్. ఒక పెద్ద Approve నొక్కండి, ప్రింటింగ్ మొదలు.',
  },
  '0:29': {
    hi: '0:29 — Paisa seedha aapke UPI mein, 0% UPI cost. File auto-delete, Khata ready.',
    en: '0:29 — Money direct to your UPI, 0% UPI cost. File auto-deletes, Khata ready.',
    te: '0:29 — డబ్బు నేరుగా మీ UPI కి, 0% UPI ఖర్చు. ఫైల్ ఆటో-డిలీట్, ఖాతా సిద్ధం.',
  },
  '0:39': {
    hi: '0:39 — ID duplex, B/W + colour splitter, passport grid, zyada counter ek queue.',
    en: '0:39 — ID duplex, B/W + colour splitter, passport grid, more counters one queue.',
    te: '0:39 — ID డ్యూప్లెక్స్, B/W + కలర్ స్ప్లిట్టర్, పాస్‌పోర్ట్ గ్రిడ్, ఎక్కువ కౌంటర్లు ఒక క్యూ.',
  },
  '0:49': {
    hi: '0:49 — 30 din free trial, phir ₹149/month. Waiting list WhatsApp par join karo.',
    en: '0:49 — 30 days free trial, then ₹149/month. Join the waiting list on WhatsApp.',
    te: '0:49 — 30 రోజులు ఫ్రీ ట్రయల్, తర్వాత ₹149/నెల. WhatsApp లో వెయిటింగ్ లిస్ట్ చేరండి.',
  },
};

let currentLang = 'hi';
let currentChannel = 'stable';
let lastFeedState = { status: 'loading', parsed: null };
let activeChapter = '0:00';

function readStoredLang() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved && PORTAL_I18N[saved]) return saved;
  } catch {}
  return 'hi';
}

function saveStoredLang(lang) {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {}
}

function t(key) {
  const dict = PORTAL_I18N[currentLang] || PORTAL_I18N.hi;
  return dict[key] || PORTAL_I18N.hi[key] || '';
}

function applyLanguage(lang) {
  currentLang = PORTAL_I18N[lang] ? lang : 'hi';
  saveStoredLang(currentLang);
  document.documentElement.lang = currentLang;

  document.querySelectorAll('[data-lang]').forEach((btn) => {
    const isOn = btn.dataset.lang === currentLang;
    btn.classList.toggle('on', isOn);
    btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
  });

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    const val = t(key);
    if (val) el.textContent = val;
  });

  updateDlNote();
  updateChapterCaption();
  if (window.__psSyncFilm) window.__psSyncFilm();
  if (window.__psSyncGuide) window.__psSyncGuide();
}

function updateDlNote() {
  const note = document.getElementById('dlNote');
  if (!note) return;
  if (lastFeedState.status === 'ready') {
    note.textContent = t('dlReady');
  } else if (lastFeedState.status === 'error') {
    note.textContent = t('dlMissing');
  } else {
    note.textContent = t('dlChecking');
  }
}

function updateChapterCaption() {
  const cap = document.getElementById('videoChapterCaption');
  if (!cap) return;
  const ch = VIDEO_CHAPTERS[activeChapter] || VIDEO_CHAPTERS['0:00'];
  cap.textContent = ch[currentLang] || ch.hi;
}

async function loadRelease(channel) {
  currentChannel = FEEDS[channel] ? channel : 'stable';
  lastFeedState = { status: 'loading', parsed: null };

  document.querySelectorAll('[data-channel]').forEach((btn) => {
    const isOn = btn.dataset.channel === currentChannel;
    btn.classList.toggle('on', isOn);
    btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
  });

  const versionEl = document.getElementById('dlVersion');
  const sizeEl = document.getElementById('dlSize');
  const dateEl = document.getElementById('dlDate');
  const channelEl = document.getElementById('dlChannelLabel');
  const shaEl = document.getElementById('dlSha');
  const btn = document.getElementById('dlBtn');
  const relVersion = document.getElementById('relVersion');

  if (channelEl) channelEl.textContent = currentChannel;
  updateDlNote();

  try {
    const res = await fetch(FEEDS[currentChannel], { cache: 'no-store' });
    if (!res.ok) throw new Error('no feed');
    const text = await res.text();
    const parsed = parseFeedYaml(text);
    if (!parsed) throw new Error('incomplete feed');

    lastFeedState = { status: 'ready', parsed };
    if (versionEl) versionEl.textContent = parsed.version;
    if (sizeEl) sizeEl.textContent = fmtSize(parsed.size);
    if (dateEl) dateEl.textContent = parsed.releaseDate ? new Date(parsed.releaseDate).toLocaleDateString('en-IN') : '—';
    if (relVersion) relVersion.textContent = 'v' + parsed.version;
    if (shaEl) {
      if (parsed.sha512) {
        const s = parsed.sha512;
        shaEl.textContent = s.length > 20 ? `${s.slice(0, 10)}…${s.slice(-6)}` : s;
        shaEl.title = `SHA-512: ${s}`;
      } else {
        shaEl.textContent = '—';
        shaEl.removeAttribute('title');
      }
    }
    if (btn) {
      btn.href = 'updates/printsmart-arena/' + encodeURIComponent(parsed.file);
      btn.removeAttribute('aria-disabled');
    }
    updateDlNote();
  } catch {
    lastFeedState = { status: 'error', parsed: null };
    if (versionEl) versionEl.textContent = 'coming soon';
    if (sizeEl) sizeEl.textContent = '—';
    if (dateEl) dateEl.textContent = '—';
    if (shaEl) {
      shaEl.textContent = '—';
      shaEl.removeAttribute('title');
    }
    if (relVersion) relVersion.textContent = 'coming soon';
    if (btn) {
      btn.setAttribute('aria-disabled', 'true');
      btn.href = '#';
    }
    updateDlNote();
  }
}

function initChecklist() {
  const root = document.getElementById('installChecklist');
  if (!root) return;

  const boxes = Array.from(root.querySelectorAll('input[type="checkbox"][data-check-id]'));
  const countEl = document.getElementById('checklistProgress');
  const resetBtn = document.getElementById('checklistResetBtn');

  let state = {};
  try {
    state = JSON.parse(localStorage.getItem(CHECKLIST_KEY) || '{}') || {};
  } catch {
    state = {};
  }

  function syncUi() {
    let done = 0;
    boxes.forEach((box) => {
      const checked = Boolean(state[box.dataset.checkId]);
      box.checked = checked;
      const item = box.closest('.chk-item');
      if (item) item.classList.toggle('done', checked);
      if (checked) done += 1;
    });
    if (countEl) countEl.textContent = `${done} / ${boxes.length}`;
  }

  function persist() {
    try {
      localStorage.setItem(CHECKLIST_KEY, JSON.stringify(state));
    } catch {}
  }

  boxes.forEach((box) => {
    box.addEventListener('change', () => {
      state[box.dataset.checkId] = box.checked;
      persist();
      syncUi();
    });
  });

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      state = {};
      persist();
      syncUi();
    });
  }

  syncUi();
}

function initVideoPlaceholder() {
  const card = document.getElementById('setupVideo');
  if (!card) return;
  const video = document.getElementById('guideVideo');
  const playBtn = document.getElementById('videoPlayBtn');
  const chapterBtns = Array.from(card.querySelectorAll('[data-chapter]'));
  const SRC = { hi: 'assets/printsmart-film-hi.mp4', en: 'assets/printsmart-film-en.mp4' };

  function filmForLang() { return currentLang === 'hi' ? SRC.hi : SRC.en; }
  function syncFilmSource() {
    if (!video) return;
    const want = filmForLang();
    if (video.dataset.src === want) return;
    const wasPlaying = !video.paused && !video.ended;
    const at = video.currentTime || 0;
    video.dataset.src = want;
    video.src = want;
    if (at > 0) {
      video.addEventListener('loadedmetadata', function once() {
        video.removeEventListener('loadedmetadata', once);
        try { video.currentTime = at; } catch {}
        if (wasPlaying) video.play().catch(() => {});
      });
    } else if (wasPlaying) {
      video.play().catch(() => {});
    }
  }
  window.__psSyncFilm = syncFilmSource;
  syncFilmSource();

  chapterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeChapter = btn.dataset.chapter || '0:00';
      chapterBtns.forEach((b) => b.classList.toggle('on', b === btn));
      updateChapterCaption();
      if (video) {
        video.currentTime = parseFloat(btn.dataset.seek || '0');
        video.play().catch(() => {});
      }
    });
  });

  if (playBtn && video) {
    playBtn.addEventListener('click', () => {
      video.scrollIntoView({ behavior: 'smooth', block: 'center' });
      video.play().catch(() => {});
    });
  }
  updateChapterCaption();
}


const GUIDE_CHAPTERS = [
  { en: [0, '0:00 Start', 'Setting up PrintSmart takes about two minutes. Here is exactly how.'],
    hi: [0, '0:00 शुरू', 'PrintSmart लगाना सिर्फ 2 मिनट का काम है। आइए देखते हैं कैसे।'],
    te: [0, '0:00 Start', 'PrintSmart setup ki about two minutes. Ela anedi ikkada chudandi.'] },
  { en: [6, '0:06 Step 1 · Download', 'Step 1: Open print.arenaai.in on your shop PC. Download and install PrintSmart.'],
    hi: [7, '0:07 कदम 1 · Download', 'कदम 1: दुकान के PC पर print.arenaai.in खोलिए। PrintSmart डाउनलोड और इंस्टॉल कीजिए।'],
    te: [6, '0:06 Step 1 · Download', 'Step 1: Shop PC lo print.arenaai.in open chesi PrintSmart download + install cheyandi.'] },
  { en: [15, '0:15 Step 2 · Wizard', 'Step 2: The wizard asks three things — shop name, printer, and your UPI ID.'],
    hi: [19, '0:19 कदम 2 · Wizard', 'कदम 2: विज़ार्ड सिर्फ तीन चीजें पूछता है — दुकान का नाम, प्रिंटर, UPI आईडी।'],
    te: [15, '0:15 Step 2 · Wizard', 'Step 2: Wizard moodu vishayale adugutundi — shop name, printer, UPI ID.'] },
  { en: [22, '0:22 Step 3 · QR poster', 'Step 3: Print the QR poster and stick it at your counter.'],
    hi: [29, '0:29 कदम 3 · QR poster', 'कदम 3: QR पोस्टर प्रिंट करके काउंटर पर चिपका दीजिए।'],
    te: [22, '0:22 Step 3 · QR poster', 'Step 3: QR poster print chesi counter lo antinchandi.'] },
  { en: [29, '0:29 Customer scans', 'Customer scans the QR, chooses the file, sends it. No WhatsApp hunting, no pen drive.'],
    hi: [40, '0:40 ग्राहक scan', 'ग्राहक QR स्कैन करता है, फाइल चुनकर भेज देता है। न WhatsApp ढूँढना, न पेन ड्राइव।'],
    te: [29, '0:29 Customer scans', 'Customer QR scan chesi file pampistaru. WhatsApp hunting ledu, pen drive ledu.'] },
  { en: [37, '0:37 Approve & print', 'File reaches your counter as a token. Tap one big Approve — printing starts.'],
    hi: [51, '0:51 Approve & print', 'फाइल टोकन बनकर काउंटर पर आती है। एक बड़ा Approve दबाइए — प्रिंट शुरू।'],
    te: [37, '0:37 Approve & print', 'File token ga counter ki vastundi. Okka pedda Approve nokkandi — print start.'] },
  { en: [45, '0:45 Khata', 'Every job goes into your Khata automatically. UPI payments, zero commission.'],
    hi: [62, '1:02 खाता', 'हर काम खाते में अपने आप लिख जाता है। UPI पेमेंट, जीरो कमीशन।'],
    te: [45, '0:45 Khata', 'Prati job Khata lo automatic ga rastundi. UPI payments, zero commission.'] },
  { en: [54, '0:54 Free trial', 'Free trial first, then ₹149/month. Join the waiting list on WhatsApp.'],
    hi: [73, '1:13 Free trial', 'पहले फ्री ट्रायल, फिर सिर्फ ₹149/महीना। WhatsApp पर वेटिंग लिस्ट जॉइन कीजिए।'],
    te: [54, '0:54 Free trial', 'Free trial first, tarvata ₹149/month. WhatsApp lo waiting list join cheyandi.'] },
];

function initSetupGuideFilm() {
  const video = document.getElementById('setupGuideVideo');
  const wrap = document.getElementById('guideChapters');
  if (!video || !wrap) return;
  const playBtn = document.getElementById('guideFilmPlayBtn');
  const cap = document.getElementById('guideChapterCaption');
  const dur = document.getElementById('guideFilmDuration');
  const SRC = {
    hi: ['assets/printsmart-setup-guide-hi.mp4', 'assets/printsmart-setup-guide-poster-hi.jpg', '1:23 · Hindi guide film'],
    en: ['assets/printsmart-setup-guide-en.mp4', 'assets/printsmart-setup-guide-poster.jpg', '1:01 · English guide film'],
  };
  let activeIdx = 0;
  const btns = GUIDE_CHAPTERS.map((ch, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chapter-pill' + (i === 0 ? ' on' : '');
    b.addEventListener('click', () => {
      activeIdx = i;
      btns.forEach((x, j) => x.classList.toggle('on', j === i));
      renderCaption();
      video.currentTime = ch[currentLang === 'hi' ? 'hi' : currentLang][0];
      video.play().catch(() => {});
    });
    wrap.appendChild(b);
    return b;
  });
  function renderCaption() {
    const lang = currentLang === 'hi' ? 'hi' : currentLang;
    btns.forEach((b, i) => { b.textContent = GUIDE_CHAPTERS[i][lang][1]; });
    if (cap) cap.textContent = GUIDE_CHAPTERS[activeIdx][lang][2];
  }
  function syncGuide() {
    const key = currentLang === 'hi' ? 'hi' : 'en';
    const [src, poster, label] = SRC[key];
    if (dur) dur.textContent = label;
    renderCaption();
    if (video.dataset.src === src) return;
    const wasPlaying = !video.paused && !video.ended;
    const at = video.currentTime || 0;
    video.dataset.src = src;
    video.poster = poster;
    video.src = src;
    if (at > 0) {
      video.addEventListener('loadedmetadata', function once() {
        video.removeEventListener('loadedmetadata', once);
        try { video.currentTime = Math.min(at, video.duration || at); } catch {}
        if (wasPlaying) video.play().catch(() => {});
      });
    } else if (wasPlaying) {
      video.play().catch(() => {});
    }
  }
  window.__psSyncGuide = syncGuide;
  syncGuide();
  if (playBtn) {
    playBtn.addEventListener('click', () => {
      video.scrollIntoView({ behavior: 'smooth', block: 'center' });
      video.play().catch(() => {});
    });
  }
}

function initPortal() {
  currentLang = readStoredLang();

  document.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyLanguage(btn.dataset.lang);
    });
  });

  document.querySelectorAll('[data-channel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      loadRelease(btn.dataset.channel);
    });
  });

  initChecklist();
  initVideoPlaceholder();
  initSetupGuideFilm();
  applyLanguage(currentLang);
  loadRelease('stable');
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPortal);
  } else {
    initPortal();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { parseFeedYaml, fmtSize };
}
