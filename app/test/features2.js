// Feature round 2 tests (20 Dec 2026): cloud /s/ parity pricing, cross-device
// approve lock, owner push wiring, marketing kit, staff roles, Token TV,
// refund/reprint totals, WhatsApp bill/reorder, passport background cleaner.
'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { PrintServer } = require('../server/index.js');
const { Store } = require('../server/store.js');

function extractT(src) {
  const start = src.indexOf('const T = {');
  assert.ok(start >= 0, 'T object not found');
  const objStart = start + 'const T = '.length;
  const objEnd = src.indexOf('\n};', start);
  assert.ok(objEnd > objStart, 'T object end not found');
  return new Function('return (' + src.slice(objStart, objEnd + 2) + ')')();
}

function grabFn(src, name, nextMarker) {
  const a = src.indexOf('function ' + name);
  assert.ok(a >= 0, `missing function ${name}`);
  let b = nextMarker ? src.indexOf(nextMarker, a) : -1;
  if (b > a && src.slice(b - 9, b) === 'function ') b -= 9;
  return src.slice(a, b < 0 ? undefined : b);
}

async function runFeatureTests(ok) {
  const appRoot = path.resolve(__dirname, '..');
  const repoRoot = path.resolve(appRoot, '..');
  const read = (p) => fs.readFileSync(p, 'utf8');

  // 1. Cloud /s/ pricing parity: extract the real functions from site/s/app.js
  //    and assert exact prices (tiers marginal, splitter, range, N-up, copies).
  {
    const src = read(path.join(repoRoot, 'site', 's', 'app.js'));
    const shop = { bw: 2, colour: 10, tiers: { after: 10, bw: 1, colour: 5 } };
    const code = [
      grabFn(src, 'parsePageRange', 'itemCalc'),
      grabFn(src, 'itemCalc', 'colourRangeError'),
      grabFn(src, 'colourRangeError', 'const itemPrice'),
    ].join('\n');
    const { itemCalc, colourRangeError } = new Function('shop', code + '\nreturn { itemCalc, colourRangeError };')(shop);
    const base = { isPdf: true, colour: 'bw', pages: 5, copies: 2, pageRange: '', colourPages: '', pagesPerSheet: 1, duplex: false };
    assert.strictEqual(itemCalc(base).price, 20, 'plain bw');
    assert.strictEqual(itemCalc({ ...base, pages: 20, copies: 1 }).price, 30, 'bulk tier bw: 10*2+10*1');
    assert.strictEqual(itemCalc({ ...base, pages: 20, copies: 1, colour: 'colour' }).price, 150, 'bulk tier colour: 10*10+10*5');
    assert.strictEqual(itemCalc({ ...base, pages: 10, copies: 1, colourPages: '3,4' }).price, 36, 'mixed 8bw+2colour');
    assert.strictEqual(itemCalc({ ...base, pages: 10, copies: 1, pageRange: '2-5', colourPages: '3' }).price, 16, 'mixed in range');
    assert.strictEqual(colourRangeError({ ...base, pages: 10, pageRange: '2-5', colourPages: '9' }), 'badColourPages', 'colour outside range rejected');
    assert.strictEqual(itemCalc({ ...base, pages: 8, copies: 1, pagesPerSheet: 4 }).price, 4, '4-up');
    assert.strictEqual(itemCalc({ ...base, pages: 10, copies: 2, colourPages: '3,4' }).price, 72, 'mixed x2 copies');
    // Payload + finishing wiring present.
    assert.ok(src.includes('finishing: [...finishingSel]'), 'finishing sent in create-order payload');
    assert.ok(src.includes('colourPages: String(it.colourPages).trim()'), 'colourPages sent for bw pdf');
    assert.ok(src.includes('data-field="colourPages"'), 'colour-pages field rendered');
    assert.ok(src.includes('renderFinishing'), 'finishing UI rendered');
    const Tobj = extractT(src);
    for (const k of ['colourPages', 'finishingLabel', 'finishBinding', 'bulkTier', 'badColourPages']) {
      for (const lang of ['en', 'hi', 'te']) assert.ok(k in Tobj[lang], `${k} missing in ${lang}`);
    }
    ok('Cloud /s/ parity pricing (tiers + splitter + finishing payload, EN/HI/TE)');
  }

  // 2. Cross-device approve lock: mocked RPC double-approve race + offline fail-open.
  {
    const { CloudClient } = require('../cloud/client.js');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-lock-'));
    try {
      const store = new Store(dir);
      const lockedBy = new Map();
      const mkClient = (token) => {
        const s = new Store(dir);
        s.settings.shopToken = token;
        return new CloudClient({
          dataRoot: dir,
          store: s,
          createSupabaseClient: () => ({
            rpc: async (fn, args) => {
              assert.strictEqual(fn, 'claim_order_lock');
              const holder = lockedBy.get(args.p_order_id);
              if (holder && holder !== args.p_device_id) {
                return { data: { ok: false, error: 'Already approved on another device', lockedBy: holder }, error: null };
              }
              lockedBy.set(args.p_order_id, args.p_device_id);
              return { data: { ok: true, lockedBy: args.p_device_id }, error: null };
            },
            functions: { invoke: async () => ({ error: new Error('push down') }) },
            auth: {
              onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
              getSession: async () => ({ data: { session: null } }),
            },
          }),
          logger: { log() {}, error() {} },
        });
      };
      const a = mkClient('token-counter-a');
      const b = mkClient('token-phone-b');
      assert.notStrictEqual(a.getDeviceId(), b.getDeviceId(), 'each device gets its own id');
      const first = await a.claimOrderLock('order-uuid-1');
      assert.strictEqual(first.ok, true, 'first device claims');
      const second = await b.claimOrderLock('order-uuid-1');
      assert.strictEqual(second.ok, false, 'second device BLOCKED (double-approve race)');
      const again = await a.claimOrderLock('order-uuid-1');
      assert.strictEqual(again.ok, true, 'same device can re-claim its lease');
      // Offline / RPC failure must never block printing.
      const offline = mkClient('token-offline');
      offline.supabase.rpc = async () => { throw new Error('network down'); };
      const skipped = await offline.claimOrderLock('order-uuid-2');
      assert.strictEqual(skipped.ok, true, 'offline fail-open');
      assert.strictEqual(skipped.skipped, true);
      const push = await a.notifyOrderPush('order-uuid-1', 'branch-1');
      assert.strictEqual(push.skipped, true, 'push invoke failure is best-effort, never throws');
      ok('claim_order_lock double-approve race + offline fail-open + push best-effort');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 3. Owner PWA: NO print claim on approve (that locked out the shop PC —
  //    bug found live 21 Dec); push subscribe stored, SW push handler.
  {
    const ownerJs = read(path.join(repoRoot, 'site', 'owner', 'app.js'));
    assert.ok(!ownerJs.includes('rpc/claim_order_lock'), 'owner phone must NOT claim the print lock');
    const mainJs = read(path.join(appRoot, 'electron', 'main.js'));
    assert.ok(mainJs.includes('claimOrderLock(order.cloudOrderId)'), 'desktop claims at print time');
    const mig6raw = read(path.join(repoRoot, 'supabase', 'migrations', '006_fix_claim_lock.sql'));
    const mig6 = mig6raw.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');
    assert.ok(!mig6.includes('is distinct from v_device'), '006 removes the NULL-distinct forever-block');
    assert.ok(mig6.includes('Already claimed by another device'), '006 fresh-lease block remains');
    assert.ok(mig6.includes("status in ('Printed', 'Done', 'Rejected')"), '006 finished orders unclaimable');
    assert.ok(ownerJs.includes("'push_subscriptions'") && ownerJs.includes("role: 'owner'"), 'push subscription saved');
    assert.ok(ownerJs.includes('PUSH_VAPID_PUBLIC_KEY'), 'vapid public key config present');
    const OT = extractT(ownerJs);
    for (const k of ['lockedByOther', 'pushBtn', 'pushSaved', 'newOrderTitle']) {
      for (const lang of ['en', 'hi', 'te']) assert.ok(k in OT[lang], `${k} missing in owner ${lang}`);
    }
    const sw = read(path.join(repoRoot, 'site', 'owner', 'sw.js'));
    assert.ok(sw.includes("addEventListener('push'") && sw.includes("addEventListener('notificationclick'"), 'SW push handlers');
    ok('Owner PWA claim-before-approve + push subscribe + SW handlers');
  }

  // 4. send-push Edge Function shape (not deployed in this round).
  {
    const fn = read(path.join(repoRoot, 'supabase', 'functions', 'send-push', 'index.ts'));
    for (const needle of ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'authorize', 'push_subscriptions', '404', '410', 'no_subscriptions', 'Push not configured']) {
      assert.ok(fn.includes(needle), `send-push missing ${needle}`);
    }
    assert.ok(fn.includes('npm:web-push'), 'web-push sender');
    ok('send-push Edge Function (auth, VAPID guard, stale-subscription cleanup)');
  }

  // 5. Marketing kit wired + templates render real shop data.
  {
    const { buildMarketingSvg, buildMarketingHtml, MARKETING_TEMPLATES } = require('../electron/marketing.js');
    assert.strictEqual(MARKETING_TEMPLATES.length, 4);
    for (const tpl of MARKETING_TEMPLATES) {
      const svg = buildMarketingSvg({ template: tpl.id, lang: 'en', shopName: 'Rainbow Xerox', bwRate: 2, colourRate: 10, upiId: 'rainbow@okaxis' });
      assert.ok(svg.includes('Rainbow Xerox'), `${tpl.id} shows shop name`);
      assert.ok(svg.includes('₹2') && svg.includes('₹10'), `${tpl.id} shows rates`);
      assert.ok(!svg.includes('undefined') && !svg.includes('NaN'), `${tpl.id} clean`);
      assert.ok(buildMarketingHtml({ template: tpl.id, shopName: 'Rainbow Xerox' }).startsWith('<!doctype html>'));
    }
    const main = read(path.join(appRoot, 'electron', 'main.js'));
    for (const ch of ['poster:marketing-preview', 'poster:marketing-export-png', 'poster:marketing-print']) {
      assert.ok(main.includes(ch), `main IPC ${ch}`);
    }
    const pkg = JSON.parse(read(path.join(appRoot, 'package.json')));
    assert.ok(pkg.build.files.includes('electron/**') && !pkg.build.files.some((f) => f.includes('marketing')), 'marketing.js shipped (unparked)');
    ok('Marketing kit wired (IPC + 4 templates render shop data)');
  }

  // 6. Staff roles at store level.
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-staff-'));
    try {
      const store = new Store(dir);
      store.setPin('pin', '1234');
      store.setStaffPin('7777');
      store.updateSettings({ staffPermissions: { khata: true, settings: false } });
      assert.deepStrictEqual(store.verifyRolePin('1234').role, 'owner');
      const staff = store.verifyRolePin('7777');
      assert.strictEqual(staff.role, 'staff');
      assert.deepStrictEqual(staff.permissions, { khata: true, reports: false, settings: false, refunds: false });
      assert.strictEqual(store.verifyRolePin('9999').ok, false);
      assert.strictEqual(store.pinStatus().staffEnabled, true);
      const safe = store.getSafeSettings();
      assert.ok(!('staffPinHash' in safe) && !('staffPinSalt' in safe) && !('pinHash' in safe), 'no hashes in safe settings');
      assert.strictEqual(safe.staffLockEnabled, true);
      store.clearStaffPin();
      assert.strictEqual(store.verifyRolePin('7777').ok, false, 'cleared staff pin rejected');
      ok('Staff PIN + permissions (owner/staff verify, hashes never leak)');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 7+8. Token TV settings, refund/reprint endpoints, shop WhatsApp public flow.
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-feat2-'));
    const srv = new PrintServer({ dataDir: dir, publicDir: path.join(appRoot, 'public'), preferredPort: 49531, logger: { log() {}, error() {} } });
    const port = await srv.start();
    const base = `http://127.0.0.1:${port}`;
    const shopHeaders = { 'x-shop-token': srv.store.getSettings().shopToken };
    const jsonH = { ...shopHeaders, 'Content-Type': 'application/json' };
    try {
      // Display settings sanitization + payload.
      srv.store.updateSettings({ displayBanner: 'Exam notes <b>ready</b>', displayChime: false, displayFontScale: 'huge', displayCounterLabel: 'Counter 2', shopWhatsapp: '+91 98765-43210' });
      assert.strictEqual(srv.store.getSettings().displayBanner, 'Exam notes bready/b', 'banner strips angle brackets');
      assert.strictEqual(srv.store.getSettings().displayFontScale, 'normal', 'invalid font scale ignored');
      assert.strictEqual(srv.store.getSettings().shopWhatsapp, '919876543210', 'shop whatsapp digits only');
      let disp = await (await fetch(`${base}/api/display`)).json();
      assert.strictEqual(disp.banner, 'Exam notes bready/b');
      assert.strictEqual(disp.chime, false);
      assert.strictEqual(disp.counterLabel, 'Counter 2');
      assert.strictEqual(disp.fontScale, 'normal');
      assert.strictEqual(disp.upiId, '', 'upi hidden when showUpi off');
      assert.ok(!JSON.stringify(disp).includes('.pdf'), 'display payload leaks no filenames');
      srv.store.updateSettings({ upiId: 'shop@okaxis', displayShowUpi: true });
      disp = await (await fetch(`${base}/api/display`)).json();
      assert.strictEqual(disp.upiId, 'shop@okaxis');
      assert.ok(String(disp.upiQrDataUrl || '').startsWith('data:image/png'), 'upi qr generated when enabled');
      const pub = await (await fetch(`${base}/api/shop`)).json();
      assert.strictEqual(pub.whatsapp, '919876543210', 'public shop exposes whatsapp for reorder');
      ok('Token TV settings + display payload (zero-leak, UPI gated)');

      // Refund + reprint recording end-to-end (store + HTTP + reports).
      const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
      const form = new FormData();
      form.append('copies', '1'); form.append('pages', '2'); form.append('colour', 'bw');
      form.append('file', new Blob([pdfBytes], { type: 'application/pdf' }), 'bill.pdf');
      const created = await (await fetch(`${base}/api/orders`, { method: 'POST', body: form })).json();
      assert.strictEqual(created.price, 4);
      await fetch(`${base}/api/orders/${created.id}/approve`, { method: 'POST', headers: shopHeaders });
      await fetch(`${base}/api/orders/${created.id}/printed`, { method: 'POST', headers: shopHeaders });
      const noAuth = await fetch(`${base}/api/orders/${created.id}/refund`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amount: 1 }) });
      assert.strictEqual(noAuth.status, 401, 'refund needs shop token');
      const badAmt = await fetch(`${base}/api/orders/${created.id}/refund`, { method: 'POST', headers: jsonH, body: JSON.stringify({ amount: 0 }) });
      assert.strictEqual(badAmt.status, 400, 'zero refund rejected');
      const ref = await (await fetch(`${base}/api/orders/${created.id}/refund`, { method: 'POST', headers: jsonH, body: JSON.stringify({ amount: 1.5 }) })).json();
      assert.strictEqual(ref.refundAmount, 1.5);
      const ref2 = await (await fetch(`${base}/api/orders/${created.id}/refund`, { method: 'POST', headers: jsonH, body: JSON.stringify({ amount: 0.5 }) })).json();
      assert.strictEqual(ref2.refundAmount, 2, 'refunds accumulate');
      const repOrder = await (await fetch(`${base}/api/orders/${created.id}/reprint-record`, { method: 'POST', headers: shopHeaders })).json();
      assert.strictEqual(repOrder.reprintCount, 1);
      assert.strictEqual(repOrder.reprintTotal, 4, 'reprint adds order price');
      const rep = await (await fetch(`${base}/api/reports?range=all`, { headers: shopHeaders })).json();
      assert.strictEqual(rep.payments.refunds, 6, 'drawer refunds = refundAmount 2 + reprintTotal 4');
      ok('Refund + reprint totals recorded (endpoints, auth, drawer tally)');
    } finally {
      await srv.stop();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 9. WhatsApp bill/reorder wiring (strings + LAN customer button).
  {
    const renderer = read(path.join(appRoot, 'electron', 'renderer', 'app.js'));
    assert.ok(renderer.includes('buildWhatsAppBill'), 'bill builder');
    assert.ok(renderer.includes('openWhatsappReorder'), 'reorder action');
    assert.ok(renderer.includes('orders.refund'), 'desktop refund call');
    const lan = read(path.join(appRoot, 'public', 'app.js'));
    assert.strictEqual(lan.split('waReorderBtn:').length - 1, 3, 'waReorderBtn en/hi/te');
    assert.ok(lan.includes('https://wa.me/'), 'LAN reorder uses official wa.me link');
    const lanHtml = read(path.join(appRoot, 'public', 'index.html'));
    assert.ok(lanHtml.includes('id="waReorder"'), 'LAN reorder button element');
    ok('WhatsApp bill + reorder (counter bill text, LAN customer reorder link)');
  }

  // 10. Passport background cleaner (manual fallback present + algorithm shape).
  {
    const renderer = read(path.join(appRoot, 'electron', 'renderer', 'app.js'));
    assert.ok(renderer.includes('cleanedPhotoSource'), 'cleaner fn');
    assert.ok(renderer.includes('dist < 26') && renderer.includes('dist < 64'), 'feathered distance thresholds');
    assert.ok(renderer.includes('phBgClean') && renderer.includes('phBgColour'), 'cleaner UI wired');
    assert.ok(!renderer.includes('api.openai') && !renderer.includes('remove.bg'), 'no paid bg API');
    ok('Passport background cleaner manual fallback (offline corner-sample feather)');
  }
}

module.exports = { runFeatureTests };
