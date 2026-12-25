// PrintSmart Arena — Interactive Thermal Receipt Printer (Vanilla JS, zero deps, CSP-safe)
'use strict';

(function (global) {
  const TEAR_PX = 74;
  const HOLD_RATIO = 0.24;
  const REST_Y = 26;
  const REST_R = -2.2;
  const LINES = 21;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // Stepped thermal motor curve: one line, a brief breath, then the next line.
  const feed = (() => {
    const at = [0];
    const times = [0];
    const weight = Array.from(
      { length: LINES },
      (_, i) => 1 + ((i * 7) % 5) * 0.13 + (i === 4 || i === 11 || i === 16 ? 0.9 : 0)
    );
    const sum = weight.reduce((a, b) => a + b, 0);
    let t = 0;
    weight.forEach((w, i) => {
      at.push((i + 1) / LINES, (i + 1) / LINES);
      times.push((t + Math.min(0.62, w * 0.6)) / sum, i === LINES - 1 ? 1 : (t + w) / sum);
      t += w;
    });
    return { at, times };
  })();

  function sampleFeed(progress) {
    const p = clamp(progress, 0, 1);
    for (let i = 1; i < feed.times.length; i += 1) {
      if (p <= feed.times[i]) {
        const t0 = feed.times[i - 1];
        const t1 = feed.times[i];
        const a0 = feed.at[i - 1];
        const a1 = feed.at[i];
        if (t1 <= t0) return a1;
        return a0 + (a1 - a0) * ((p - t0) / (t1 - t0));
      }
    }
    return 1;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function fmtMoney(currency, val) {
    const n = Number(val) || 0;
    const rounded = Math.round(n * 100) / 100;
    return `${currency}${rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(2)}`;
  }

  function fmtPlain(val) {
    const n = Number(val) || 0;
    return n % 1 === 0 ? `${n}.00` : n.toFixed(2);
  }

  function buildBarcode(svg, seedText) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const seed = [...String(seedText || '001')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7);
    const widths = [1.3, 2.6, 1.3, 3.2, 0, 2];
    for (let i = 0; i < 55; i += 1) {
      const w = widths[(i * 13 + seed + ((i * i) % 7)) % 6];
      if (!w) continue;
      const rect = document.createElementNS(SVG_NS, 'rect');
      rect.setAttribute('x', String(i * 4));
      rect.setAttribute('y', '0');
      rect.setAttribute('width', String(w));
      rect.setAttribute('height', '34');
      rect.setAttribute('fill', '#262420');
      svg.appendChild(rect);
    }
  }

  function prefersReducedMotion() {
    try {
      return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch {
      return false;
    }
  }

  const DEFAULT_LABELS = {
    total: 'Total',
    ready: 'Ready',
    printing: 'Printing',
    pullToTear: 'Pull to tear',
    thankYou: 'Thank you',
    printBtn: 'Print receipt',
    tearBtn: 'Tear off',
    replayBtn: 'New receipt',
    orderLabel: 'Token',
    paymentLabel: 'Payment',
    refundLabel: 'Refund',
    finishingLabel: 'Finishing',
    footerNote: 'Files auto-delete after print · PrintSmart Arena',
  };

  function mount(container, initialOptions = {}) {
    if (!container) return null;
    while (container.firstChild) container.removeChild(container.firstChild);

    let opts = Object.assign(
      {
        store: 'Sharma Xerox & Print',
        address: 'Counter 1',
        counter: '',
        date: '',
        orderNumber: '018',
        paymentMethod: 'Counter',
        message: '',
        items: [],
        finishing: [],
        refundAmount: 0,
        currency: '₹',
        autoPrint: false,
        presets: null, // optional demo toggle buttons: [{ id, label, active, onClick }]
        labels: {},
        onPrint: null,
        onTear: null,
      },
      initialOptions
    );

    const labels = () => Object.assign({}, DEFAULT_LABELS, opts.labels || {});
    let phase = 'idle';
    let fed = 0;
    let tx = 0;
    let ty = 0;
    let rot = 0;
    let opacity = 1;
    let animFrame = 0;
    let settleFrame = 0;
    let autoTimer = 0;
    let observer = null;
    let autoStarted = false;
    let drag = null;
    let destroyed = false;

    const root = el('div', 'psr-root is-idle');
    const chassis = el('div', 'psr-chassis');
    const screen = el('div', 'psr-screen');
    const screenLeft = el('div');
    const totalLbl = el('p', 'psr-total-label');
    const totalVal = el('p', 'psr-total-val');
    screenLeft.append(totalLbl, totalVal);

    const statusEl = el('p', 'psr-status');
    statusEl.setAttribute('role', 'status');
    const statusText = document.createTextNode('');
    const led = el('span', 'psr-led');
    led.setAttribute('aria-hidden', 'true');
    statusEl.append(statusText, led);
    screen.append(screenLeft, statusEl);
    chassis.appendChild(screen);

    const optionsRow = el('div', 'psr-options');
    chassis.appendChild(optionsRow);

    const actionBtn = el('button', 'psr-action');
    actionBtn.type = 'button';
    chassis.appendChild(actionBtn);

    const slot = el('div', 'psr-slot');
    slot.setAttribute('aria-hidden', 'true');
    const stub = el('span', 'psr-stub');
    slot.appendChild(stub);
    chassis.appendChild(slot);

    const paperClip = el('div', 'psr-paper-clip');
    const paperWrap = el('div', 'psr-paper-wrap');
    paperWrap.setAttribute('role', 'group');
    const paperShadow = el('div', 'psr-paper-shadow');
    const rollTail = el('span', 'psr-roll-tail');
    rollTail.setAttribute('aria-hidden', 'true');
    const paper = el('div', 'psr-paper');
    paperShadow.append(rollTail, paper);
    paperWrap.appendChild(paperShadow);
    const slotShadow = el('span', 'psr-slot-shadow');
    slotShadow.setAttribute('aria-hidden', 'true');
    paperClip.append(paperWrap, slotShadow);

    root.append(chassis, paperClip);
    container.appendChild(root);

    function applyTransform() {
      const fPct = ((fed - 1) * 100).toFixed(2);
      paperWrap.style.transform = `translate(${tx.toFixed(2)}px, calc(${fPct}% + ${ty.toFixed(2)}px)) rotate(${rot.toFixed(2)}deg)`;
      paperWrap.style.opacity = String(opacity);
    }

    function updatePhaseClasses() {
      root.classList.remove('is-idle', 'is-printing', 'is-printed', 'is-torn', 'is-leaving', 'is-cut');
      root.classList.add(`is-${phase}`);
      if (phase === 'torn' || phase === 'leaving') root.classList.add('is-cut');
      const lb = labels();
      const sMap = {
        idle: lb.ready,
        printing: lb.printing,
        printed: lb.pullToTear,
        torn: lb.thankYou,
        leaving: lb.ready,
      };
      const aMap = {
        idle: lb.printBtn,
        printing: lb.printing,
        printed: lb.tearBtn,
        torn: lb.replayBtn,
        leaving: lb.replayBtn,
      };
      statusText.nodeValue = sMap[phase] || lb.ready;
      actionBtn.textContent = aMap[phase] || lb.printBtn;
      actionBtn.setAttribute('aria-disabled', phase === 'printing' || phase === 'leaving' ? 'true' : 'false');
      paperWrap.setAttribute('aria-hidden', phase === 'printed' || phase === 'torn' ? 'false' : 'true');
      optionsRow.querySelectorAll('button').forEach((b) => {
        b.disabled = phase !== 'idle';
      });
    }

    function computeTotal() {
      const itemSum = (opts.items || []).reduce((s, it) => s + (Number(it.price) || 0) * (Number(it.quantity) || 1), 0);
      const finSum = (opts.finishing || []).reduce((s, f) => s + (Number(f.price) || 0), 0);
      const direct = Number(opts.totalOverride);
      return Number.isFinite(direct) && direct >= 0 ? direct : Math.max(0, itemSum + finSum);
    }

    function renderPresets() {
      while (optionsRow.firstChild) optionsRow.removeChild(optionsRow.firstChild);
      if (!Array.isArray(opts.presets) || !opts.presets.length) {
        optionsRow.style.display = 'none';
        return;
      }
      optionsRow.style.display = 'flex';
      opts.presets.forEach((p) => {
        const b = el('button', `psr-opt-btn${p.active ? ' is-active' : ''}`, p.label);
        b.type = 'button';
        b.setAttribute('aria-pressed', p.active ? 'true' : 'false');
        b.disabled = phase !== 'idle';
        b.addEventListener('click', () => {
          if (phase !== 'idle') return;
          if (typeof p.onClick === 'function') p.onClick();
        });
        optionsRow.appendChild(b);
      });
    }

    function renderPaper() {
      const lb = labels();
      const total = computeTotal();
      totalLbl.textContent = lb.total;
      totalVal.textContent = fmtMoney(opts.currency, total);
      paperWrap.setAttribute('aria-label', `Receipt from ${opts.store || 'PrintSmart Arena'}`);

      while (paper.firstChild) paper.removeChild(paper.firstChild);
      paper.appendChild(el('p', 'psr-store', opts.store || 'PrintSmart Arena'));
      const subParts = [opts.address, opts.counter].filter(Boolean);
      if (subParts.length) paper.appendChild(el('p', 'psr-sub', subParts.join(' · ')));

      paper.appendChild(el('div', 'psr-rule'));
      const ordRow = el('p', 'psr-row');
      const ordNum = String(opts.orderNumber || '001').replace(/^#/, '');
      ordRow.append(
        el('span', 'psr-row-name', `${lb.orderLabel} #${ordNum}`),
        el('span', 'psr-num', opts.paymentMethod ? String(opts.paymentMethod).toUpperCase() : '')
      );
      paper.appendChild(ordRow);
      if (opts.date) paper.appendChild(el('p', 'psr-sub', opts.date));

      paper.appendChild(el('div', 'psr-rule'));
      const items = Array.isArray(opts.items) && opts.items.length
        ? opts.items
        : [{ name: 'Print job', quantity: 1, price: total }];
      items.forEach((it) => {
        const qty = Number(it.quantity) || 1;
        const unit = Number(it.price) || 0;
        const row = el('p', 'psr-row');
        const label = it.rawLabel ? String(it.name || '') : `${qty} × ${it.name || 'File'}`;
        row.append(
          el('span', 'psr-row-name', label),
          el('span', 'psr-num', fmtPlain(it.lineTotal !== undefined ? it.lineTotal : unit * qty))
        );
        paper.appendChild(row);
      });

      if (Array.isArray(opts.finishing) && opts.finishing.length) {
        paper.appendChild(el('div', 'psr-rule'));
        opts.finishing.forEach((f) => {
          const row = el('p', 'psr-row');
          row.append(
            el('span', 'psr-row-name', f.label || f.id || lb.finishingLabel),
            el('span', 'psr-num', fmtPlain(f.price))
          );
          paper.appendChild(row);
        });
      }

      if (Number(opts.refundAmount) > 0) {
        const row = el('p', 'psr-row');
        row.append(
          el('span', 'psr-row-name', lb.refundLabel),
          el('span', 'psr-num', '-' + fmtPlain(opts.refundAmount))
        );
        paper.appendChild(row);
      }

      paper.appendChild(el('div', 'psr-rule'));
      const totRow = el('p', 'psr-row psr-total-row');
      totRow.append(el('span', '', lb.total), el('span', 'psr-num', fmtMoney(opts.currency, total)));
      paper.appendChild(totRow);

      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('viewBox', '0 0 220 34');
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.setAttribute('class', 'psr-barcode');
      svg.setAttribute('aria-hidden', 'true');
      buildBarcode(svg, ordNum);
      paper.appendChild(svg);

      paper.appendChild(el('p', 'psr-msg', opts.message || lb.footerNote));
    }

    function stopAnims() {
      if (animFrame) { cancelAnimationFrame(animFrame); animFrame = 0; }
      if (settleFrame) { cancelAnimationFrame(settleFrame); settleFrame = 0; }
    }

    function springTo(targetX, targetY, targetR, durationMs = 340) {
      if (settleFrame) cancelAnimationFrame(settleFrame);
      if (prefersReducedMotion()) {
        tx = targetX;
        ty = targetY;
        rot = targetR;
        applyTransform();
        return;
      }
      const sx = tx;
      const sy = ty;
      const sr = rot;
      const t0 = performance.now();
      const easeOutBack = (t) => {
        const c1 = 1.45;
        const c3 = c1 + 1;
        return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
      };
      const step = (now) => {
        if (destroyed) return;
        const p = clamp((now - t0) / durationMs, 0, 1);
        const e = easeOutBack(p);
        tx = sx + (targetX - sx) * e;
        ty = sy + (targetY - sy) * e;
        rot = sr + (targetR - sr) * e;
        applyTransform();
        if (p < 1) settleFrame = requestAnimationFrame(step);
        else settleFrame = 0;
      };
      settleFrame = requestAnimationFrame(step);
    }

    function print() {
      if (phase !== 'idle' || destroyed) return;
      if (typeof opts.onPrint === 'function') opts.onPrint(computeTotal());
      if (prefersReducedMotion()) {
        fed = 1;
        phase = 'printed';
        applyTransform();
        updatePhaseClasses();
        return;
      }
      stopAnims();
      phase = 'printing';
      fed = 0;
      tx = 0;
      ty = 0;
      rot = 0;
      opacity = 1;
      updatePhaseClasses();
      const t0 = performance.now();
      const dur = 2100;
      const step = (now) => {
        if (destroyed || phase !== 'printing') return;
        const p = clamp((now - t0) / dur, 0, 1);
        fed = sampleFeed(p);
        applyTransform();
        if (p < 1) animFrame = requestAnimationFrame(step);
        else {
          animFrame = 0;
          phase = 'printed';
          updatePhaseClasses();
        }
      };
      animFrame = requestAnimationFrame(step);
    }

    function tear() {
      if (phase !== 'printed' || destroyed) return;
      phase = 'torn';
      updatePhaseClasses();
      try {
        if (navigator && typeof navigator.vibrate === 'function') navigator.vibrate([8, 14, 12]);
      } catch {}
      if (typeof opts.onTear === 'function') opts.onTear();
    }

    function reset(autoPrintAgain = false) {
      stopAnims();
      phase = 'leaving';
      updatePhaseClasses();
      const startY = ty;
      const t0 = performance.now();
      const dur = prefersReducedMotion() ? 80 : 220;
      const step = (now) => {
        if (destroyed) return;
        const p = clamp((now - t0) / dur, 0, 1);
        const e = p * p;
        ty = startY + (prefersReducedMotion() ? 0 : 88 * e);
        opacity = 1 - e;
        applyTransform();
        if (p < 1) {
          animFrame = requestAnimationFrame(step);
        } else {
          animFrame = 0;
          fed = 0;
          tx = 0;
          ty = 0;
          rot = 0;
          opacity = 1;
          phase = 'idle';
          applyTransform();
          updatePhaseClasses();
          if (autoPrintAgain) print();
        }
      };
      animFrame = requestAnimationFrame(step);
    }

    function instantReset() {
      stopAnims();
      fed = 0;
      tx = 0;
      ty = 0;
      rot = 0;
      opacity = 1;
      phase = 'idle';
      applyTransform();
      updatePhaseClasses();
    }

    actionBtn.addEventListener('click', () => {
      if (phase === 'idle') print();
      else if (phase === 'printed') {
        tear();
        springTo(0, REST_Y, REST_R, 420);
      } else if (phase === 'torn') {
        reset(false);
      }
    });

    paperWrap.addEventListener('pointerdown', (e) => {
      if ((phase !== 'printed' && phase !== 'torn') || drag) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try { paperWrap.setPointerCapture(e.pointerId); } catch {}
      stopAnims();
      drag = {
        id: e.pointerId,
        sx: e.clientX,
        sy: e.clientY,
        bx: tx,
        by: phase === 'torn' ? ty : 0,
        free: phase === 'torn',
      };
    });

    paperWrap.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.sx;
      const dy = e.clientY - drag.sy;
      if (!drag.free && dy > TEAR_PX) {
        drag.free = true;
        tear();
      }
      if (!drag.free) {
        ty = dy < 0 ? dy * 0.06 : dy * HOLD_RATIO;
        tx = dx * 0.03;
        rot = clamp(-dx * 0.014 * clamp(dy / TEAR_PX, 0, 1), -2.4, 2.4);
      } else {
        ty = drag.by + dy;
        tx = drag.bx + dx;
        rot = clamp(dx * 0.035, -9, 9);
      }
      applyTransform();
    });

    function onPointerEnd(e) {
      if (!drag || drag.id !== e.pointerId) return;
      const wasFree = drag.free;
      drag = null;
      if (wasFree) springTo(0, REST_Y, REST_R, 440);
      else springTo(0, 0, 0, 320);
    }

    paperWrap.addEventListener('pointerup', onPointerEnd);
    paperWrap.addEventListener('pointercancel', onPointerEnd);

    renderPresets();
    renderPaper();
    applyTransform();
    updatePhaseClasses();

    if (opts.autoPrint) {
      if ('IntersectionObserver' in global) {
        observer = new IntersectionObserver(
          (entries) => {
            if (entries[0] && entries[0].isIntersecting && !autoStarted) {
              autoStarted = true;
              observer.disconnect();
              autoTimer = global.setTimeout(() => print(), 280);
            }
          },
          { threshold: 0.3 }
        );
        observer.observe(root);
      } else {
        autoTimer = global.setTimeout(() => print(), 350);
      }
    }

    return {
      setData(next, autoPrintNow = false) {
        opts = Object.assign({}, opts, next || {});
        renderPresets();
        renderPaper();
        if (autoPrintNow) {
          instantReset();
          print();
        }
      },
      print,
      tear() {
        tear();
        springTo(0, REST_Y, REST_R, 420);
      },
      reset: instantReset,
      destroy() {
        destroyed = true;
        stopAnims();
        if (autoTimer) clearTimeout(autoTimer);
        if (observer) observer.disconnect();
        while (container.firstChild) container.removeChild(container.firstChild);
      },
    };
  }

  global.PrintSmartReceipt = { mount };
})(window);
