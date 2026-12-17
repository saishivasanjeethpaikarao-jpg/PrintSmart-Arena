// Offline P1 tests: SyncOutbox, crash recovery, cloud order merge, qrMode, session storage, site/s/app.js branchId parsing.
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');

const { Store } = require('../server/store.js');
const { SyncOutbox } = require('../cloud/outbox.js');
const { createSessionStorage } = require('../cloud/storage.js');
const { CloudClient, cloudIdToLocalId } = require('../cloud/client.js');

function testSiteBranchIdParsing() {
  const siteDir = path.join(__dirname, '..', '..', 'site');
  const redirects = fs.readFileSync(path.join(siteDir, '_redirects'), 'utf8');
  assert.ok(redirects.includes('/s/*') && redirects.includes('/s/index.html'), '_redirects must rewrite /s/* to /s/index.html');
  const vercel = JSON.parse(fs.readFileSync(path.join(siteDir, 'vercel.json'), 'utf8'));
  assert.ok(
    Array.isArray(vercel.rewrites) && vercel.rewrites.some((r) => String(r.destination).includes('/s/index.html')),
    'vercel.json must rewrite /s to /s/index.html'
  );

  const src = fs.readFileSync(path.join(siteDir, 's', 'app.js'), 'utf8');
  const m = /function extractBranchId\(\)\s*\{[\s\S]*?\n\}/.exec(src);
  assert.ok(m, 'extractBranchId() must exist in site/s/app.js');

  const uuidMatch = /const UUID_RE\s*=\s*([^;]+);/.exec(src);
  assert.ok(uuidMatch, 'UUID_RE must exist in site/s/app.js');

  function runExtract(pathname, search = '') {
    const context = {
      URLSearchParams,
      location: { pathname, search },
    };
    vm.runInNewContext(`${uuidMatch[0]}\n${m[0]}\nthis.__res = extractBranchId();`, context);
    return context.__res;
  }

  const u1 = '11111111-2222-4333-8444-555555555555';
  const uUpper = 'AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE';
  assert.strictEqual(runExtract(`/s/${u1}`), u1);
  assert.strictEqual(runExtract(`/s/${u1}/`), u1);
  assert.strictEqual(runExtract(`/s/${uUpper}`), uUpper.toLowerCase());
  assert.strictEqual(runExtract('/s/index.html', `?b=${uUpper}`), uUpper.toLowerCase());
  assert.strictEqual(runExtract('/s/', `?branch=${u1}`), u1);
  assert.strictEqual(runExtract('/s/', `?branchId=${u1}`), u1);
  assert.strictEqual(runExtract('/s/not-a-uuid', ''), '');
  assert.strictEqual(runExtract('/s/', '?b=invalid'), '');
}

async function runP1Tests(ok) {
  // 1. SyncOutbox coalescing, backoff retry, permanent error drop, persistence
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-p1-outbox-'));
    try {
      const file = path.join(dir, 'sync-outbox.json');
      const box = new SyncOutbox(file, { logger: { error() {} } });
      box.enqueue('order-status', 'order-status:c1', { cloudOrderId: 'c1', status: 'Approved' });
      box.enqueue('order-status', 'order-status:c1', { cloudOrderId: 'c1', status: 'Printed' });
      assert.strictEqual(box.size(), 1, 'same key should coalesce');
      assert.strictEqual(box.list()[0].payload.status, 'Printed');
      assert.strictEqual(box.hasPendingForOrder('c1'), true);

      // Transient failure defers with backoff; force flushes when network returns
      let failOnce = true;
      const seen = [];
      const res1 = await box.flush(async () => {
        if (failOnce) {
          failOnce = false;
          throw new Error('ECONNRESET');
        }
      });
      assert.strictEqual(res1.flushed, 0);
      assert.strictEqual(res1.remaining, 1);
      assert.ok(box.list()[0].attempts === 1 && box.list()[0].nextAttemptAt > Date.now());

      // Reload from disk and verify persistence + permanent drop + forced flush
      const box2 = new SyncOutbox(file, { logger: { error() {} } });
      assert.strictEqual(box2.size(), 1);
      box2.enqueue('order-status', 'order-status:bad', { cloudOrderId: 'c2', status: 'Invalid' });
      const res2 = await box2.flush(
        async (it) => {
          if (it.key === 'order-status:bad') {
            const err = new Error('23514 check violation');
            err.permanent = true;
            throw err;
          }
          seen.push(it.payload.status);
        },
        { force: true }
      );
      assert.strictEqual(res2.flushed, 1);
      assert.strictEqual(res2.remaining, 0);
      assert.deepStrictEqual(seen, ['Printed']);
      ok('P1 SyncOutbox coalescing, backoff retry, permanent drop, and atomic persistence');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 2. Crash recovery: Approved -> PrintFailed on startup, other statuses untouched
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-p1-crash-'));
    try {
      const store = new Store(dir);
      const mk = (id, status) => ({
        id,
        token: crypto.randomBytes(8).toString('hex'),
        shop: 'shop',
        shopName: 'Test Shop',
        customer: 'Cust',
        file: `${id}.pdf`,
        saved: `${id}.pdf`,
        mime: 'pdf',
        size: 100,
        copies: 1,
        pages: 1,
        colour: 'B/W',
        rate: 2,
        price: 2,
        status,
        created: new Date().toISOString(),
        fileDeleted: false,
      });
      store.addOrder(mk('aaaa1111aaaa1111', 'Approved'));
      store.addOrder(mk('bbbb2222bbbb2222', 'Pending'));
      store.addOrder(mk('cccc3333cccc3333', 'Printed'));

      const storeReloaded = new Store(dir);
      const recovered = storeReloaded.recoverInterruptedOrders();
      assert.strictEqual(recovered.length, 1);
      assert.strictEqual(recovered[0].id, 'aaaa1111aaaa1111');
      assert.strictEqual(storeReloaded.getOrder('aaaa1111aaaa1111').status, 'PrintFailed');
      assert.ok(storeReloaded.getOrder('aaaa1111aaaa1111').crashRecoveredAt);
      assert.strictEqual(storeReloaded.getOrder('bbbb2222bbbb2222').status, 'Pending');
      assert.strictEqual(storeReloaded.getOrder('cccc3333cccc3333').status, 'Printed');

      const storeVerifyPersist = new Store(dir);
      assert.strictEqual(storeVerifyPersist.getOrder('aaaa1111aaaa1111').status, 'PrintFailed');
      ok('P1 crash recovery moves Approved -> PrintFailed and persists across restart');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 3. Cloud order merge + deterministic 16-hex ID + qrMode switch + CloudClient offline/mocked sync
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-p1-cloud-'));
    try {
      const store = new Store(dir);
      const seqBefore = store.getSettings().tokenSeq || 0;
      const cloudUuid = '12345678-1234-4123-8123-123456789abc';
      const localId = cloudIdToLocalId(cloudUuid);
      assert.match(localId, /^[a-f0-9]{16}$/);
      assert.strictEqual(localId, cloudIdToLocalId(cloudUuid), 'cloudIdToLocalId must be deterministic');

      const ins = store.upsertCloudOrder({
        id: localId,
        cloudOrderId: cloudUuid,
        tokenNo: 42,
        customer: 'Cloud User',
        file: 'notes.pdf',
        status: 'Pending',
        price: 14,
        created: new Date().toISOString(),
      });
      assert.strictEqual(ins.inserted, true);
      assert.strictEqual(store.getOrder(localId).tokenNo, 42);
      assert.strictEqual(store.getOrder(localId).source, 'cloud');
      assert.strictEqual(store.getSettings().tokenSeq || 0, seqBefore, 'cloud order must not mutate local tokenSeq');

      const upd = store.upsertCloudOrder({
        id: localId,
        cloudOrderId: cloudUuid,
        tokenNo: 42,
        status: 'Approved',
      });
      assert.strictEqual(upd.inserted, false);
      assert.strictEqual(store.getOrder(localId).status, 'Approved');

      // qrMode checks on Store
      assert.strictEqual(store.getQrMode(''), 'lan');
      assert.strictEqual(store.getQrMode('branch-1'), 'cloud');
      store.updateSettings({ qrMode: 'lan' });
      assert.strictEqual(store.getQrMode('branch-1'), 'lan');
      store.updateSettings({ qrMode: 'cloud' });

      // CloudClient mocked sync: ignores Uploading, downloads & verifies valid PDF, respects outbox guard, rejects corrupt file
      const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
      const branchId = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
      const shopId = 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb';
      const orderValidId = 'cccccccc-3333-4333-8333-cccccccccccc';
      const orderUploadingId = 'dddddddd-4444-4444-8444-dddddddddddd';
      const orderCorruptId = 'eeeeeeee-5555-4555-8555-eeeeeeeeeeee';

      let cloudRows = [
        {
          id: orderUploadingId,
          branch_id: branchId,
          shop_id: shopId,
          token_no: 7,
          status: 'Uploading',
          total_price: 2,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          order_items: [],
        },
        {
          id: orderValidId,
          branch_id: branchId,
          shop_id: shopId,
          token_no: 8,
          customer_name: 'Meera',
          status: 'Pending',
          total_price: 4,
          file_summary: 'doc.pdf',
          file_count: 1,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          order_items: [
            {
              id: 'item-1',
              item_index: 0,
              file_name: 'doc.pdf',
              storage_path: `${shopId}/${orderValidId}/0.pdf`,
              mime: 'application/pdf',
              size_bytes: pdfBytes.length,
              copies: 1,
              pages: 2,
              colour: 'B/W',
              unit_rate: 2,
              item_price: 4,
              printed: false,
              file_deleted: false,
            },
          ],
        },
      ];

      const mockSupabase = {
        auth: {
          onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
          getSession: async () => ({ data: { session: null } }),
        },
        from: (table) => {
          assert.strictEqual(table, 'orders');
          const chain = {
            select: () => chain,
            eq: () => chain,
            neq: () => chain,
            gte: () => chain,
            in: () => chain,
            order: () => chain,
            limit: () => chain,
            then: (resolve, reject) => Promise.resolve({ data: cloudRows, error: null }).then(resolve, reject),
          };
          return chain;
        },
        storage: {
          from: () => ({
            createSignedUrl: async (storagePath) => ({
              data: { signedUrl: `https://storage.local/${storagePath}` },
              error: null,
            }),
          }),
        },
      };

      const client = new CloudClient({
        dataRoot: dir,
        store,
        getLanUrl: () => 'http://192.168.1.5:4180/?shop=shop',
        createSupabaseClient: () => mockSupabase,
        downloadBuffer: async (url, headers) => {
          assert.strictEqual(Object.keys(headers || {}).length, 0, 'never send x-shop-token to external Storage URL');
          if (url.includes(orderCorruptId)) return Buffer.from('MZ_FAKE_EXE_NOT_A_PDF');
          return pdfBytes;
        },
        logger: { log() {}, error() {} },
      });
      client._saveProfile({
        user: { id: 'u1', email: 'shop@example.com' },
        shop: { id: shopId, name: 'Cloud Shop' },
        branch: { id: branchId, name: 'Main Counter' },
        subscription: { plan: 'trial', status: 'trialing', trial_ends_at: new Date(Date.now() + 86400000).toISOString() },
      });

      assert.strictEqual(client.getQrUrl(), `https://print.arenaai.in/s/${branchId}`);
      client.setQrMode('lan');
      assert.strictEqual(client.getQrUrl(), 'http://192.168.1.5:4180/?shop=shop');
      client.setQrMode('cloud');

      const syncRes = await client.syncNow();
      assert.strictEqual(syncRes.ok, true);
      assert.strictEqual(store.getOrder(cloudIdToLocalId(orderUploadingId)), null, 'Uploading orders must be ignored');
      const localValid = store.getOrder(cloudIdToLocalId(orderValidId));
      assert.ok(localValid && localValid.status === 'Pending' && localValid.tokenNo === 8);
      assert.ok(fs.existsSync(store.filePath(localValid.saved)), 'valid cloud PDF must be pre-fetched to uploadsDir');

      // Outbox pending guard: local Pending/Approved status isn't overwritten by older cloud delta
      store.updateOrder(localValid.id, { status: 'Approved' });
      client.enqueueOrderStatus(store.getOrder(localValid.id));
      await client.syncOrdersDelta();
      assert.strictEqual(store.getOrder(localValid.id).status, 'Approved', 'pending outbox order must not be overwritten');
      client.outbox.clear();

      // Corrupt cloud file rejected safely (item marked fileDeleted, file not written)
      cloudRows = [
        {
          id: orderCorruptId,
          branch_id: branchId,
          shop_id: shopId,
          token_no: 9,
          customer_name: 'Bad',
          status: 'Pending',
          total_price: 2,
          file_summary: 'evil.pdf',
          file_count: 1,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          order_items: [
            {
              id: 'item-bad',
              item_index: 0,
              file_name: 'evil.pdf',
              storage_path: `${shopId}/${orderCorruptId}/0.pdf`,
              mime: 'application/pdf',
              size_bytes: 20,
              copies: 1,
              pages: 1,
              colour: 'B/W',
              unit_rate: 2,
              item_price: 2,
              printed: false,
              file_deleted: false,
            },
          ],
        },
      ];
      client._lastDeltaAt = '';
      await client.syncOrdersDelta();
      const localCorrupt = store.getOrder(cloudIdToLocalId(orderCorruptId));
      assert.ok(localCorrupt && localCorrupt.items[0].fileDeleted === true, 'corrupt cloud file must be marked fileDeleted');
      assert.strictEqual(fs.existsSync(store.filePath(localCorrupt.saved)), false);
      await client.stop();
      ok('P1 CloudClient order merge, 16-hex mapping, pre-fetch verification, outbox guard, and qrMode switch');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 4. Encrypted session storage (safeStorage + fallback)
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'psa-p1-sess-'));
    try {
      const sessFile = path.join(dir, 'cloud-session.bin');
      const mockSafe = {
        isEncryptionAvailable: () => true,
        encryptString: (str) => Buffer.from(Buffer.from(str, 'utf8').toString('base64'), 'utf8'),
        decryptString: (buf) => Buffer.from(buf.toString('utf8'), 'base64').toString('utf8'),
      };
      const s1 = createSessionStorage({ filePath: sessFile, safeStorage: mockSafe });
      assert.strictEqual(s1.isEncrypted(), true);
      s1.setItem('sb-token', 'super-secret-refresh-token');
      const rawDisk = fs.readFileSync(sessFile);
      assert.ok(rawDisk.subarray(0, 8).toString('utf8').startsWith('PSAENC1'));
      assert.strictEqual(rawDisk.includes('super-secret-refresh-token'), false, 'encrypted session must not store plaintext');

      const s2 = createSessionStorage({ filePath: sessFile, safeStorage: mockSafe });
      assert.strictEqual(s2.getItem('sb-token'), 'super-secret-refresh-token');
      s2.clear();
      assert.strictEqual(fs.existsSync(sessFile), false);

      // Plaintext fallback when safeStorage unavailable
      const sPlain = createSessionStorage({ filePath: sessFile, safeStorage: null });
      assert.strictEqual(sPlain.isEncrypted(), false);
      sPlain.setItem('k', 'v');
      const sPlain2 = createSessionStorage({ filePath: sessFile, safeStorage: null });
      assert.strictEqual(sPlain2.getItem('k'), 'v');
      ok('P1 encrypted cloud-session storage (safeStorage + fallback)');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  // 5. site/s/app.js branchId parsing & rewrite configs
  testSiteBranchIdParsing();
  ok('P1 site/s/app.js branchId parsing & /s/* rewrite configs');
}

module.exports = { runP1Tests };

if (require.main === module) {
  runP1Tests((name) => console.log('  ✓ ' + name)).catch((err) => {
    console.error('P1 TEST FAILED:', err);
    process.exit(1);
  });
}
