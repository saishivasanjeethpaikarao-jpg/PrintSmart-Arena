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
    dlMissing: 'Is channel par installer abhi publish nahi hua. Stable channel try karo ya thodi der baad check karo.',
    dlUnsignedTip: 'App abhi code-signed nahi hai → Windows SmartScreen warning aa sakti hai. Neeche 4-step visual guide dekho.',
    setupEyebrow: 'Setup Guide',
    setupTitle: '2 minute mein install kaise karein',
    step1Title: 'Download + SmartScreen allow',
    step1Desc: '.exe run karo. Blue SmartScreen dikhe to More info → Run anyway dabao. Antivirus roke to Allow / Restore karo.',
    step2Title: '2-Minute Wizard',
    step2Desc: 'Shop name, B/W-Colour rate, B/W + Colour printers chuno, Test Print dabao. Gen-Z QR poster print karo.',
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
    videoEyebrow: 'Video Walkthrough',
    videoTitle: '2-Minute Setup Demo',
    videoDesc: 'Download se lekar pehle QR print tak ka poora flow ek chhote video mein.',
    videoPosterTitle: '2-Minute Shop Setup Walkthrough',
    videoPosterSub: 'SmartScreen · Setup Wizard · Gen-Z QR Studio · Rush Mode & Khata',
    videoPlayText: 'Demo dekho (2:10)',
    videoNoSrc: 'Video walkthrough jald upload hoga — abhi neeche visual guide aur checklist follow karo.',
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
    relTitle: 'Version history (P0–P4)',
    relDesc: 'Latest build isi page par. Installed app mein auto-update apne aap hota hai.',
    supportNote: 'Support number app ke andar "Call support" button par milega. Pilot shops ke liye counter par hi setup demo milta hai.',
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
    dlMissing: 'No installer published on this channel yet. Switch to Stable or check back shortly.',
    dlUnsignedTip: 'The installer is currently unsigned → Windows SmartScreen may appear. Follow the 4-step visual guide below.',
    setupEyebrow: 'Setup Guide',
    setupTitle: 'How to install in 2 minutes',
    step1Title: 'Download + allow SmartScreen',
    step1Desc: 'Run the .exe. On the blue SmartScreen prompt click More info → Run anyway. If antivirus blocks it, choose Allow / Restore.',
    step2Title: '2-Minute Wizard',
    step2Desc: 'Enter shop name, B/W & Colour rates, pick B/W + Colour printers, hit Test Print, and print your Gen-Z QR poster.',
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
    videoEyebrow: 'Video Walkthrough',
    videoTitle: '2-Minute Setup Demo',
    videoDesc: 'Watch the complete flow from download to your first counter QR print.',
    videoPosterTitle: '2-Minute Shop Setup Walkthrough',
    videoPosterSub: 'SmartScreen · Setup Wizard · Gen-Z QR Studio · Rush Mode & Khata',
    videoPlayText: 'Watch demo (2:10)',
    videoNoSrc: 'Video walkthrough coming soon — use the 4 visual cards and checklist below right now.',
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
    relTitle: 'Version history (P0–P4)',
    relDesc: 'Latest installer is served here. Installed desktop apps auto-update silently in the background.',
    supportNote: 'Find the support phone number inside the app via "Call support". On-counter demo setup is available for pilot shops.',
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
    dlMissing: 'ఈ ఛానల్‌లో ఇన్‌స్టాలర్ ఇంకా పబ్లిష్ కాలేదు. Stable ఛానల్ ప్రయత్నించండి.',
    dlUnsignedTip: 'యాప్ ఇంకా code-signed కాదు → Windows SmartScreen రావచ్చు. క్రింద 4-దశల విజువల్ గైడ్ చూడండి.',
    setupEyebrow: 'సెటప్ గైడ్',
    setupTitle: '2 నిమిషాల్లో ఇన్‌స్టాల్ చేయడం ఎలా',
    step1Title: 'డౌన్‌లోడ్ + SmartScreen అనుమతి',
    step1Desc: '.exe రన్ చేయండి. నీలి SmartScreen వస్తే More info → Run anyway నొక్కండి. యాంటీవైరస్ ఆపితే Allow / Restore చేయండి.',
    step2Title: '2-నిమిషాల విజార్డ్',
    step2Desc: 'షాప్ పేరు, B/W-Colour ధరలు, ప్రింటర్లు ఎంచుకుని Test Print నొక్కండి. Gen-Z QR పోస్టర్ ప్రింట్ చేయండి.',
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
    videoEyebrow: 'వీడియో గైడ్',
    videoTitle: '2-నిమిషాల సెటప్ డెమో',
    videoDesc: 'డౌన్‌లోడ్ నుండి మొదటి కౌంటర్ QR ప్రింట్ వరకు పూర్తి ప్రక్రియ.',
    videoPosterTitle: '2-నిమిషాల షాప్ సెటప్ డెమో',
    videoPosterSub: 'SmartScreen · సెటప్ విజార్డ్ · Gen-Z QR Studio · Rush Mode & ఖాతా',
    videoPlayText: 'డెమో చూడండి (2:10)',
    videoNoSrc: 'వీడియో త్వరలో అప్‌లోడ్ అవుతుంది — ఇప్పుడు క్రింది విజువల్ గైడ్ మరియు చెక్‌లిస్ట్ వాడండి.',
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
    relTitle: 'వెర్షన్ హిస్టరీ (P0–P4)',
    relDesc: 'తాజా బిల్డ్ ఇక్కడే ఉంటుంది. ఇన్‌స్టాల్ చేసిన యాప్‌లో ఆటో-అప్‌డేట్ జరుగుతుంది.',
    supportNote: 'యాప్‌లోని "Call support" బటన్ ద్వారా సపోర్ట్ నంబర్ పొందండి. పైలట్ షాపులకు కౌంటర్ వద్దే డెమో ఇస్తారు.',
    backHome: '← హోమ్‌కు వెళ్ళండి',
  },
};

const VIDEO_CHAPTERS = {
  '0:00': {
    hi: '0:00 — Installer download karo aur SmartScreen par More info → Run anyway dabao.',
    en: '0:00 — Download the NSIS installer and approve SmartScreen (More info → Run anyway).',
    te: '0:00 — ఇన్‌స్టాలర్ డౌన్‌లోడ్ చేసి SmartScreen లో More info → Run anyway నొక్కండి.',
  },
  '0:40': {
    hi: '0:40 — 2-Min Wizard: Shop name, B/W-Colour rate, B/W + Colour printers aur Test Print.',
    en: '0:40 — 2-Min Wizard: Shop name, B/W-Colour rates, dual printer selection & Test Print.',
    te: '0:40 — 2-నిమిషాల విజార్డ్: షాప్ పేరు, ధరలు, B/W & Colour ప్రింటర్లు మరియు Test Print.',
  },
  '1:20': {
    hi: '1:20 — Gen-Z QR Poster Studio: 9 themes (Neon, Brutal, Campus, Hologram), custom eyes aur A4 print.',
    en: '1:20 — Gen-Z QR Poster Studio: 9 templates, QR dot/eye styles, center badge & instant A4 print.',
    te: '1:20 — Gen-Z QR పోస్టర్ స్టూడియో: 9 టెంప్లేట్లు, QR స్టైల్స్ మరియు A4 పోస్టర్ ప్రింట్.',
  },
  '1:50': {
    hi: '1:50 — Exam Rush Mode, Khata Credit Book, WhatsApp alerts aur live /display token board.',
    en: '1:50 — Exam Rush Mode, Khata Credit Book, WhatsApp alerts & live /display token board.',
    te: '1:50 — Exam Rush Mode, ఖాతా క్రెడిట్ బుక్, WhatsApp అలర్ట్‌లు మరియు /display టోకెన్ బోర్డు.',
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

  const stage = card.querySelector('.video-stage');
  const playBtn = document.getElementById('videoPlayBtn');
  const statusEl = document.getElementById('videoStatusMsg');
  const chapterBtns = Array.from(card.querySelectorAll('[data-chapter]'));

  chapterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeChapter = btn.dataset.chapter || '0:00';
      chapterBtns.forEach((b) => b.classList.toggle('on', b === btn));
      updateChapterCaption();
    });
  });

  if (playBtn && stage) {
    playBtn.addEventListener('click', () => {
      const rawUrl = (stage.getAttribute('data-video-url') || '').trim();
      if (!rawUrl) {
        if (statusEl) {
          statusEl.textContent = t('videoNoSrc');
          statusEl.classList.remove('hidden');
        }
        return;
      }
      if (/youtube\.com|youtu\.be/i.test(rawUrl)) {
        const iframe = document.createElement('iframe');
        iframe.src = rawUrl;
        iframe.title = 'PrintSmart Arena 2-Minute Setup Walkthrough';
        iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
        iframe.allowFullscreen = true;
        iframe.className = 'video-embed';
        stage.innerHTML = '';
        stage.appendChild(iframe);
      } else {
        const video = document.createElement('video');
        video.src = rawUrl;
        video.controls = true;
        video.autoplay = true;
        video.playsInline = true;
        video.className = 'video-embed';
        stage.innerHTML = '';
        stage.appendChild(video);
      }
    });
  }

  updateChapterCaption();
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
