// Live Queue Display controller: polls /api/display every 3s, supports EN/HI/TE, and chimes on token advancement.
'use strict';

(() => {
  const DISPLAY_T = {
    en: {
      liveCounter: 'Live Counter Queue',
      chimeOn: 'Chime: ON',
      chimeOff: 'Chime: OFF',
      readyTitle: 'Ready for Pickup',
      printingTitle: 'Now Printing',
      waitingTitle: 'In Queue',
      emptyReady: 'No ready orders right now',
      emptyPrinting: 'Printer idle',
      emptyWaiting: 'Queue is clear — scan QR to print',
      readyAtCounter: 'Ready at counter',
      walkIn: 'Walk-in',
      pageSingular: 'page',
      pagePlural: 'pages',
      pageShort: 'p',
      qrKicker: 'No WhatsApp Needed',
      qrHeading: 'Scan QR to Send Files',
      qrCaption: 'Scan with any phone camera · Powered by PrintSmart Arena (arenaai.in)',
      qrStep1: '1. Scan QR with Phone Camera',
      qrStep2: '2. Pick PDF / Photo & Copies',
      qrStep3: '3. Watch Your Token Number Here',
    },
    hi: {
      liveCounter: 'लाइव काउंटर कतार',
      chimeOn: 'साउंड: चालू',
      chimeOff: 'साउंड: बंद',
      readyTitle: 'पिकअप के लिए तैयार',
      printingTitle: 'अभी प्रिंट हो रहा है',
      waitingTitle: 'कतार में',
      emptyReady: 'अभी कोई ऑर्डर तैयार नहीं',
      emptyPrinting: 'प्रिंटर खाली है',
      emptyWaiting: 'कतार खाली है — प्रिंट के लिए QR स्कैन करें',
      readyAtCounter: 'काउंटर पर तैयार',
      walkIn: 'वॉक-इन',
      pageSingular: 'पेज',
      pagePlural: 'पेज',
      pageShort: 'पेज',
      qrKicker: 'WhatsApp की ज़रूरत नहीं',
      qrHeading: 'फ़ाइल भेजने के लिए QR स्कैन करें',
      qrCaption: 'किसी भी फ़ोन कैमरे से स्कैन करें · PrintSmart Arena (arenaai.in)',
      qrStep1: '1. फ़ोन कैमरे से QR स्कैन करें',
      qrStep2: '2. PDF / फ़ोटो और कॉपी चुनें',
      qrStep3: '3. यहाँ अपना टोकन नंबर देखें',
    },
    te: {
      liveCounter: 'లైవ్ కౌంటర్ క్యూ',
      chimeOn: 'సౌండ్: ఆన్',
      chimeOff: 'సౌండ్: ఆఫ్',
      readyTitle: 'పికప్‌కు సిద్ధం',
      printingTitle: 'ఇప్పుడు ప్రింట్ అవుతోంది',
      waitingTitle: 'క్యూలో ఉంది',
      emptyReady: 'ప్రస్తుతం సిద్ధమైన ఆర్డర్లు లేవు',
      emptyPrinting: 'ప్రింటర్ ఖాళీగా ఉంది',
      emptyWaiting: 'క్యూ ఖాళీగా ఉంది — ప్రింట్ కోసం QR స్కాన్ చేయండి',
      readyAtCounter: 'కౌంటర్ వద్ద సిద్ధం',
      walkIn: 'వాక్-ఇన్',
      pageSingular: 'పేజీ',
      pagePlural: 'పేజీలు',
      pageShort: 'పే.',
      qrKicker: 'WhatsApp అవసరం లేదు',
      qrHeading: 'ఫైల్స్ పంపడానికి QR స్కాన్ చేయండి',
      qrCaption: 'ఏ ఫోన్ కెమెరాతోనైనా స్కాన్ చేయండి · PrintSmart Arena (arenaai.in)',
      qrStep1: '1. ఫోన్ కెమెరాతో QR స్కాన్ చేయండి',
      qrStep2: '2. PDF / ఫోటో & కాపీలు ఎంచుకోండి',
      qrStep3: '3. ఇక్కడ మీ టోకెన్ నంబర్ చూడండి',
    },
  };

  const shopNameEl = document.getElementById('shopName');
  const clockEl = document.getElementById('clock');
  const liveDotEl = document.getElementById('liveDot');
  const soundToggleEl = document.getElementById('soundToggle');
  const langSwitchEl = document.getElementById('displayLangSwitch');
  const readyGridEl = document.getElementById('readyGrid');
  const printingGridEl = document.getElementById('printingGrid');
  const waitingGridEl = document.getElementById('waitingGrid');
  const readyCountEl = document.getElementById('readyCount');
  const printingCountEl = document.getElementById('printingCount');
  const waitingCountEl = document.getElementById('waitingCount');
  const qrUrlTextEl = document.getElementById('qrUrlText');
  const bannerEl = document.getElementById('displayBanner');
  const counterLabelEl = document.getElementById('counterLabel');
  const upiBoxEl = document.getElementById('upiBox');
  const upiQrImgEl = document.getElementById('upiQrImg');
  const upiIdTextEl = document.getElementById('upiIdText');
  let soundUserToggled = false;

  let soundEnabled = true;
  let audioCtx = null;
  let initialized = false;
  let prevReadyTokens = new Set();
  let prevPrintingTokens = new Set();
  let lastData = null;

  function detectInitialLang() {
    try {
      const urlLang = new URLSearchParams(window.location.search).get('lang');
      if (urlLang && DISPLAY_T[urlLang]) return urlLang;
      const saved = window.localStorage.getItem('psa_display_lang');
      if (saved && DISPLAY_T[saved]) return saved;
    } catch {
      /* ignore storage errors */
    }
    return 'en';
  }

  let currentLang = detectInitialLang();

  function tr(key) {
    return (DISPLAY_T[currentLang] && DISPLAY_T[currentLang][key]) || DISPLAY_T.en[key] || key;
  }

  function syncSoundButton() {
    if (!soundToggleEl) return;
    soundToggleEl.textContent = soundEnabled ? tr('chimeOn') : tr('chimeOff');
    soundToggleEl.classList.toggle('on', soundEnabled);
  }

  function applyLanguage(lang, persist = true) {
    currentLang = DISPLAY_T[lang] ? lang : 'en';
    document.documentElement.lang = currentLang;
    if (persist) {
      try {
        window.localStorage.setItem('psa_display_lang', currentLang);
      } catch {
        /* ignore */
      }
    }
    if (langSwitchEl) {
      langSwitchEl.querySelectorAll('.lang-pill[data-lang]').forEach((btn) => {
        btn.classList.toggle('on', btn.dataset.lang === currentLang);
      });
    }
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const k = el.getAttribute('data-i18n');
      if (k) el.textContent = tr(k);
    });
    syncSoundButton();
    if (lastData) renderBoard(lastData);
  }

  function updateClock() {
    const now = new Date();
    clockEl.textContent = now.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }

  function ensureAudio() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      return audioCtx;
    } catch {
      return null;
    }
  }

  function playChime(kind) {
    if (!soundEnabled) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const notes = kind === 'ready' ? [587.33, 880] : [523.25, 659.25];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.13);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.13);
        gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.13 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.13 + 0.34);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.13);
        osc.stop(now + idx * 0.13 + 0.36);
      });
    } catch {
      /* ignore audio playback errors */
    }
  }

  if (soundToggleEl) {
    soundToggleEl.addEventListener('click', () => {
      soundUserToggled = true;
      soundEnabled = !soundEnabled;
      syncSoundButton();
      if (soundEnabled) {
        ensureAudio();
        playChime('ready');
      }
    });
  }

  if (langSwitchEl) {
    langSwitchEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.lang-pill[data-lang]');
      if (!btn) return;
      applyLanguage(btn.dataset.lang, true);
    });
  }

  function applyTheme(theme, darkMode) {
    const allowed = ['violet', 'blue', 'green', 'orange', 'pink'];
    const t = allowed.includes(theme) ? theme : 'violet';
    document.body.className = `theme-${t}${darkMode === false ? ' light' : ''}`;
  }

  function formatToken(n) {
    return n ? `#${n}` : '#--';
  }

  function renderTokenCards(container, list, variant, emptyText) {
    container.textContent = '';
    if (!Array.isArray(list) || !list.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-msg';
      empty.textContent = emptyText;
      container.appendChild(empty);
      return;
    }
    for (const item of list) {
      const card = document.createElement('div');
      card.className = `token-card ${variant}`;

      const num = document.createElement('div');
      num.className = 'token-num';
      num.textContent = formatToken(item.tokenNo);

      const name = document.createElement('div');
      name.className = 'token-name';
      name.textContent = item.customerName || tr('walkIn');

      const meta = document.createElement('div');
      meta.className = 'token-meta';
      const p = Number(item.totalPages) || 1;
      meta.textContent =
        variant === 'ready'
          ? tr('readyAtCounter')
          : `${p} ${p === 1 ? tr('pageSingular') : tr('pagePlural')}`;

      card.appendChild(num);
      card.appendChild(name);
      card.appendChild(meta);
      container.appendChild(card);
    }
  }

  function renderWaitingList(container, list) {
    container.textContent = '';
    if (!Array.isArray(list) || !list.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-msg';
      empty.textContent = tr('emptyWaiting');
      container.appendChild(empty);
      return;
    }
    for (const item of list) {
      const row = document.createElement('div');
      row.className = 'wait-row';

      const left = document.createElement('div');
      left.className = 'wait-left';

      const tok = document.createElement('span');
      tok.className = 'wait-tok';
      tok.textContent = formatToken(item.tokenNo);

      const name = document.createElement('span');
      name.className = 'wait-name';
      name.textContent = item.customerName || tr('walkIn');

      const pages = document.createElement('span');
      pages.className = 'wait-pages';
      const p = Number(item.totalPages) || 1;
      pages.textContent = `${p}${tr('pageShort')}`;

      left.appendChild(tok);
      left.appendChild(name);
      row.appendChild(left);
      row.appendChild(pages);
      container.appendChild(row);
    }
  }

  function renderBoard(data) {
    const ready = Array.isArray(data.ready) ? data.ready : [];
    const nowPrinting = Array.isArray(data.nowPrinting) ? data.nowPrinting : [];
    const waiting = Array.isArray(data.waiting) ? data.waiting : [];

    readyCountEl.textContent = String(ready.length);
    printingCountEl.textContent = String(nowPrinting.length);
    waitingCountEl.textContent = String(waiting.length);

    renderTokenCards(readyGridEl, ready, 'ready', tr('emptyReady'));
    renderTokenCards(printingGridEl, nowPrinting, 'printing', tr('emptyPrinting'));
    renderWaitingList(waitingGridEl, waiting);
  }

  async function refresh() {
    try {
      const res = await fetch('/api/display', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      lastData = data;

      liveDotEl.classList.remove('offline');
      shopNameEl.textContent = data.shopName || 'PrintSmart Arena';
      applyTheme(data.theme, data.darkMode);
      if (data.qrUrl) qrUrlTextEl.textContent = data.qrUrl;
      // Token TV options from shop settings (banner/chime/font/UPI/counter).
      if (bannerEl) {
        bannerEl.textContent = data.banner || '';
        bannerEl.classList.toggle('hidden', !data.banner);
      }
      if (counterLabelEl) {
        counterLabelEl.textContent = data.counterLabel || '';
        counterLabelEl.classList.toggle('hidden', !(data.counterLabel && data.counterLabel !== 'Main Counter'));
      }
      document.body.classList.toggle('font-large', data.fontScale === 'large');
      if (!soundUserToggled && typeof data.chime === 'boolean') {
        soundEnabled = data.chime;
        syncSoundButton();
      }
      if (upiBoxEl) {
        const showUpi = !!data.showUpi && !!(data.upiQrDataUrl || data.upiId);
        upiBoxEl.classList.toggle('hidden', !showUpi);
        if (showUpi) {
          if (upiQrImgEl) {
            upiQrImgEl.src = data.upiQrDataUrl || '';
            upiQrImgEl.classList.toggle('hidden', !data.upiQrDataUrl);
          }
          if (upiIdTextEl) upiIdTextEl.textContent = data.upiId || '';
        }
      }

      renderBoard(data);

      const ready = Array.isArray(data.ready) ? data.ready : [];
      const nowPrinting = Array.isArray(data.nowPrinting) ? data.nowPrinting : [];
      const nextReady = new Set(ready.map((r) => Number(r.tokenNo) || 0).filter(Boolean));
      const nextPrinting = new Set(nowPrinting.map((r) => Number(r.tokenNo) || 0).filter(Boolean));

      if (initialized) {
        const hasNewReady = [...nextReady].some((t) => !prevReadyTokens.has(t));
        const hasNewPrinting = [...nextPrinting].some((t) => !prevPrintingTokens.has(t));
        if (hasNewReady) playChime('ready');
        else if (hasNewPrinting) playChime('printing');
      }
      prevReadyTokens = nextReady;
      prevPrintingTokens = nextPrinting;
      initialized = true;
    } catch {
      liveDotEl.classList.add('offline');
    }
  }

  applyLanguage(currentLang, false);
  updateClock();
  setInterval(updateClock, 1000);
  refresh();
  setInterval(refresh, 3000);
})();
