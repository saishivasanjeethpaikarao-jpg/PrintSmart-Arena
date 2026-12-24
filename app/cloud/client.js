// PrintSmart Arena Cloud Client: Supabase Auth (Email + Google PKCE),
// shop/branch/printer sync, Realtime + adaptive delta poll, pre-fetch cache, and offline outbox.
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const { SUPABASE_URL, SUPABASE_ANON_KEY, SITE_URL } = require('./config.js');
const { createSessionStorage } = require('./storage.js');
const { SyncOutbox } = require('./outbox.js');
const { NodeWebSocket } = require('./ws.js');
const { atomicWriteJson, readJsonSafe } = require('../server/store.js');
const { sniffFileType, extMatchesType } = require('../server/security.js');
const { calculatePrice } = require('../server/pricing.js');
const { httpGetBuffer } = require('../electron/print.js');
const { ORDER_STATUS, PAGES_PER_SHEET_OPTIONS } = require('../shared/constants.js');

const REALTIME_POLL_MS = 15000;
const FALLBACK_POLL_MS = 5000;
const COUNTER_HEARTBEAT_SYNC_MS = 5000;
const OAUTH_TIMEOUT_MS = 3 * 60 * 1000;
const SIGNED_URL_TTL_SEC = 300;
const MAX_DOWNLOAD_BYTES = 105 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 180000;

function cloudIdToLocalId(cloudOrderId) {
  return crypto.createHash('sha256').update(String(cloudOrderId)).digest('hex').slice(0, 16);
}

function extFromMime(mime) {
  const m = String(mime || '').toLowerCase();
  if (m === 'pdf' || m === 'application/pdf') return '.pdf';
  if (m === 'png' || m === 'image/png') return '.png';
  if (m === 'jpg' || m === 'jpeg' || m === 'image/jpeg') return '.jpg';
  if (m === 'webp' || m === 'image/webp') return '.webp';
  if (m === 'bmp' || m === 'image/bmp') return '.bmp';
  if (m === 'gif' || m === 'image/gif') return '.gif';
  if (m === 'pptx' || m.includes('presentationml')) return '.pptx';
  if (m === 'docx' || m.includes('wordprocessingml')) return '.docx';
  if (m === 'ole2' || m === 'ppt' || m === 'application/vnd.ms-powerpoint') return '.ppt';
  if (m === 'doc' || m === 'application/msword') return '.doc';
  return '.pdf';
}

function writeFileAtomic(dest, buf) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const tmp = `${dest}.${crypto.randomUUID()}.tmp`;
  const fd = fs.openSync(tmp, 'w', 0o600);
  try {
    let offset = 0;
    while (offset < buf.length) {
      offset += fs.writeSync(fd, buf, offset, buf.length - offset);
    }
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, dest);
}

function isPermanentPgError(err) {
  const code = String(err?.code || '');
  return code.startsWith('22') || code.startsWith('23');
}

function makePermanentError(err) {
  const e = err instanceof Error ? err : new Error(err?.message || String(err));
  e.permanent = true;
  return e;
}

class CloudClient {
  constructor({
    dataRoot,
    store,
    safeStorage = null,
    openExternal = null,
    getPrinters = null,
    getSelectedPrinter = null,
    getLanUrl = null,
    getCounterRegistry = null,
    getPrinterRuntime = null,
    onStatusChange = null,
    onOrdersChanged = null,
    supabaseUrl = SUPABASE_URL,
    supabaseAnonKey = SUPABASE_ANON_KEY,
    siteUrl = SITE_URL,
    createSupabaseClient = createClient,
    downloadBuffer = httpGetBuffer,
    logger = console,
  } = {}) {
    this.dataRoot = dataRoot;
    this.store = store;
    this.safeStorage = safeStorage;
    this.openExternal = openExternal;
    this.getPrinters = getPrinters;
    this.getSelectedPrinter = getSelectedPrinter;
    this.getLanUrl = getLanUrl;
    this.getCounterRegistry = getCounterRegistry;
    this.getPrinterRuntime = getPrinterRuntime;
    this.onStatusChange = onStatusChange;
    this.onOrdersChanged = onOrdersChanged;
    this.supabaseUrl = supabaseUrl;
    this.supabaseAnonKey = supabaseAnonKey;
    this.siteUrl = String(siteUrl || SITE_URL).replace(/\/+$/, '');
    this.downloadBuffer = downloadBuffer;
    this.logger = logger;

    this.sessionFile = path.join(dataRoot, 'cloud-session.bin');
    this.profileFile = path.join(dataRoot, 'cloud-profile.json');
    this.outboxFile = path.join(dataRoot, 'sync-outbox.json');

    this.storage = createSessionStorage({
      filePath: this.sessionFile,
      safeStorage,
      logger,
    });
    this.outbox = new SyncOutbox(this.outboxFile, { logger });
    this.profile = readJsonSafe(this.profileFile, null, (v) => v && typeof v === 'object' && !Array.isArray(v));

    const wsTransport = typeof globalThis.WebSocket === 'function' ? globalThis.WebSocket : NodeWebSocket;
    this.supabase = createSupabaseClient(this.supabaseUrl, this.supabaseAnonKey, {
      auth: {
        storage: this.storage,
        flowType: 'pkce',
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
      realtime: {
        transport: wsTransport,
      },
    });

    this.online = false;
    this.realtimeState = 'DISCONNECTED';
    this.lastSyncAt = '';
    this.lastError = '';
    this._lastDeltaAt = '';
    this._pendingDownloadIds = new Set();
    this._channel = null;
    this._pollTimer = null;
    this._hbTimer = null;
    this._syncPromise = null;
    this._syncAgain = false;
    this._oauthAbort = null;
    this._stopped = false;
    this._authSub = null;
  }

  _saveProfile(next) {
    this.profile = next;
    if (next) {
      fs.mkdirSync(path.dirname(this.profileFile), { recursive: true });
      atomicWriteJson(this.profileFile, next);
    } else {
      for (const f of [this.profileFile, this.profileFile + '.bak', this.profileFile + '.tmp']) {
        try {
          if (fs.existsSync(f)) fs.unlinkSync(f);
        } catch {}
      }
    }
  }

  _emitStatus() {
    if (typeof this.onStatusChange === 'function') {
      try {
        this.onStatusChange(this.getStatus());
      } catch {}
    }
  }

  getBranchId() {
    return this.profile?.branch?.id || '';
  }

  getShopId() {
    return this.profile?.shop?.id || '';
  }

  async getAccessToken() {
    try {
      const { data } = await this.supabase.auth.getSession();
      return data?.session?.access_token || '';
    } catch {
      return '';
    }
  }

  async deleteOrderStorageFiles(storagePaths) {
    let paths = [];
    if (Array.isArray(storagePaths)) {
      paths = storagePaths.map((p) => String(p || '').trim()).filter(Boolean);
    } else if (typeof storagePaths === 'string') {
      const s = storagePaths.trim();
      if (s) paths = [s];
    } else if (storagePaths && typeof storagePaths === 'object' && Array.isArray(storagePaths.items)) {
      paths = storagePaths.items.map((it) => String(it?.storagePath || it?.storage_path || '').trim()).filter(Boolean);
    }
    if (!paths.length) return { ok: true, removed: 0 };
    try {
      const { error } = await this.supabase.storage.from('print-files').remove(paths);
      if (error) {
        this.logger.error?.('[cloud] storage remove failed:', error.message);
        return { ok: false, removed: 0, error: error.message };
      }
      return { ok: true, removed: paths.length };
    } catch (err) {
      this.logger.error?.('[cloud] storage remove error:', err?.message || err);
      return { ok: false, removed: 0, error: err?.message || String(err) };
    }
  }

  getQrUrl() {
    const branchId = this.getBranchId();
    const qrMode = this.store ? this.store.getQrMode(branchId) : 'lan';
    if ((qrMode === 'cloud' || qrMode === 'both') && branchId) {
      return `${this.siteUrl}/s/${encodeURIComponent(branchId)}`;
    }
    return typeof this.getLanUrl === 'function' ? this.getLanUrl() : '';
  }

  getStatus() {
    const branchId = this.getBranchId();
    const qrMode = this.store ? this.store.getQrMode(branchId) : 'lan';
    const cloudUrl = branchId ? `${this.siteUrl}/s/${encodeURIComponent(branchId)}` : '';
    const lanUrl = typeof this.getLanUrl === 'function' ? this.getLanUrl() : '';
    const qrUrl = (qrMode === 'cloud' || qrMode === 'both') && cloudUrl ? cloudUrl : lanUrl;
    const sub = this.profile?.subscription || null;
    const subActive = sub
      ? (sub.status === 'active' && (!sub.current_period_end || Date.parse(sub.current_period_end) > Date.now())) ||
        (sub.status === 'trialing' && Date.parse(sub.trial_ends_at) > Date.now())
      : null;

    return {
      signedIn: !!(this.profile && this.profile.user && branchId),
      email: this.profile?.user?.email || '',
      userId: this.profile?.user?.id || '',
      shopId: this.profile?.shop?.id || '',
      shopName: this.profile?.shop?.name || '',
      branchId,
      branchName: this.profile?.branch?.name || '',
      qrMode,
      qrUrl,
      lanUrl,
      cloudUrl,
      siteUrl: this.siteUrl,
      online: this.online,
      realtimeState: this.realtimeState,
      lastSyncAt: this.lastSyncAt,
      lastError: this.lastError,
      pendingOutboxCount: this.outbox.size(),
      encryptedStorage: this.storage.isEncrypted(),
      subscription: sub
        ? {
            plan: sub.plan,
            status: sub.status,
            trialEndsAt: sub.trial_ends_at,
            currentPeriodEnd: sub.current_period_end || null,
            active: !!subActive,
          }
        : null,
    };
  }

  async init() {
    this._stopped = false;
    try {
      const { data: authListener } = this.supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT') {
          this._stopSyncEngine();
          this._saveProfile(null);
          this.online = false;
          this.realtimeState = 'DISCONNECTED';
          this._emitStatus();
        } else if (session?.user && this.profile?.user) {
          this.profile.user = { id: session.user.id, email: session.user.email || this.profile.user.email || '' };
          this._saveProfile(this.profile);
        }
      });
      this._authSub = authListener?.subscription || null;
    } catch {}

    try {
      const { data } = await this.supabase.auth.getSession();
      if (data?.session?.user) {
        await this._afterAuthSuccess(data.session.user);
      } else if (this.profile?.branch?.id) {
        // Offline / unrefreshed startup: keep cached profile available, poll quietly in background.
        this._schedulePoll(FALLBACK_POLL_MS);
      }
    } catch (err) {
      this.lastError = err.message || 'Cloud init deferred';
      this.online = false;
      if (this.profile?.branch?.id) this._schedulePoll(FALLBACK_POLL_MS);
    }
    this._emitStatus();
    return this.getStatus();
  }

  async stop() {
    this._stopped = true;
    this._abortPendingOAuth();
    this._stopSyncEngine();
    try {
      this._authSub?.unsubscribe?.();
    } catch {}
  }

  async signUpEmail(email, password, shopName) {
    const cleanEmail = String(email || '').trim();
    const pass = String(password || '');
    if (!cleanEmail || !pass) return { ok: false, reason: 'Email and password are required.' };
    if (pass.length < 6) return { ok: false, reason: 'Password must be at least 6 characters.' };

    const localShopName = String(shopName || this.store?.getSettings().shopName || 'My Print Shop').trim();
    const { data, error } = await this.supabase.auth.signUp({
      email: cleanEmail,
      password: pass,
      options: { data: { shop_name: localShopName } },
    });
    if (error) return { ok: false, reason: error.message };
    if (!data?.session?.user) {
      return {
        ok: true,
        needsConfirmation: true,
        user: data?.user ? { id: data.user.id, email: data.user.email || cleanEmail } : null,
        shop: null,
        branch: null,
        status: this.getStatus(),
      };
    }
    const bootstrapped = await this._afterAuthSuccess(data.session.user, { preferredShopName: localShopName });
    return { ok: true, ...bootstrapped, status: this.getStatus() };
  }

  async signInEmail(email, password) {
    const cleanEmail = String(email || '').trim();
    const pass = String(password || '');
    if (!cleanEmail || !pass) return { ok: false, reason: 'Email and password are required.' };

    const { data, error } = await this.supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: pass,
    });
    if (error) return { ok: false, reason: error.message };
    if (!data?.session?.user) return { ok: false, reason: 'Sign-in did not return a session.' };

    const bootstrapped = await this._afterAuthSuccess(data.session.user);
    return { ok: true, ...bootstrapped, status: this.getStatus() };
  }

  _abortPendingOAuth() {
    if (typeof this._oauthAbort === 'function') {
      try {
        this._oauthAbort();
      } catch {}
      this._oauthAbort = null;
    }
  }

  async signInGoogle() {
    if (typeof this.openExternal !== 'function') {
      return { ok: false, reason: 'System browser opener is unavailable.' };
    }
    this._abortPendingOAuth();

    let server = null;
    let timer = null;
    const cleanup = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (server) {
        try {
          server.closeAllConnections?.();
        } catch {}
        try {
          server.close();
        } catch {}
        server = null;
      }
      this._oauthAbort = null;
    };

    try {
      const codePromise = new Promise((resolve, reject) => {
        server = http.createServer((req, res) => {
          try {
            const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
            if (reqUrl.pathname !== '/auth/callback') {
              res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
              res.end('Not found');
              return;
            }
            const errParam = reqUrl.searchParams.get('error');
            const errDesc = reqUrl.searchParams.get('error_description');
            const code = reqUrl.searchParams.get('code');
            if (errParam || !code) {
              const msg = errDesc || errParam || 'Google sign-in was cancelled.';
              res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
              res.end(
                `<!doctype html><html><body style="font-family:Segoe UI,sans-serif;padding:40px;text-align:center"><h2>Sign-in failed</h2><p>${msg.replace(/[<>&]/g, '')}</p><p>You can close this tab and try again in PrintSmart Arena.</p></body></html>`
              );
              cleanup();
              reject(new Error(msg));
              return;
            }
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(
              '<!doctype html><html><body style="font-family:Segoe UI,sans-serif;padding:40px;text-align:center"><h2>Signed in to PrintSmart Arena</h2><p>You can close this browser tab and return to PrintSmart Arena.</p></body></html>'
            );
            cleanup();
            resolve(code);
          } catch (err) {
            cleanup();
            reject(err);
          }
        });

        server.on('error', (err) => {
          cleanup();
          reject(err);
        });

        this._oauthAbort = () => {
          cleanup();
          reject(new Error('Google sign-in cancelled.'));
        };

        server.listen(0, '127.0.0.1', async () => {
          try {
            const addr = server.address();
            const redirectTo = `http://127.0.0.1:${addr.port}/auth/callback`;
            const { data, error } = await this.supabase.auth.signInWithOAuth({
              provider: 'google',
              options: { redirectTo, skipBrowserRedirect: true },
            });
            if (error || !data?.url) {
              cleanup();
              return reject(new Error(error?.message || 'Could not start Google sign-in.'));
            }
            if (!/^https:\/\//i.test(data.url)) {
              cleanup();
              return reject(new Error('Invalid OAuth URL returned by Supabase.'));
            }
            timer = setTimeout(() => {
              cleanup();
              reject(new Error('Google sign-in timed out. Please try again.'));
            }, OAUTH_TIMEOUT_MS);
            timer.unref?.();
            await this.openExternal(data.url);
          } catch (err) {
            cleanup();
            reject(err);
          }
        });
      });

      const code = await codePromise;
      const { data: exchanged, error: exErr } = await this.supabase.auth.exchangeCodeForSession(code);
      if (exErr || !exchanged?.session?.user) {
        return { ok: false, reason: exErr?.message || 'Failed to complete Google sign-in.' };
      }
      const bootstrapped = await this._afterAuthSuccess(exchanged.session.user);
      return { ok: true, ...bootstrapped, status: this.getStatus() };
    } catch (err) {
      cleanup();
      return { ok: false, reason: err?.message || 'Google sign-in failed.' };
    }
  }

  async signOut() {
    this._abortPendingOAuth();
    this._stopSyncEngine();
    try {
      await this.supabase.auth.signOut();
    } catch {}
    this.storage.clear();
    this._saveProfile(null);
    this.online = false;
    this.realtimeState = 'DISCONNECTED';
    this.lastError = '';
    this._lastDeltaAt = '';
    this._pendingDownloadIds.clear();
    this._emitStatus();
    return { ok: true, status: this.getStatus() };
  }

  setQrMode(mode) {
    const clean = String(mode || '').trim().toLowerCase();
    if (clean !== 'cloud' && clean !== 'lan' && clean !== 'both') {
      throw new Error('qrMode must be "cloud", "lan" or "both"');
    }
    if (clean !== 'lan' && !this.getBranchId()) {
      throw new Error('Sign in to a cloud shop before enabling Cloud QR.');
    }
    if (this.store) {
      this.store.updateSettings({ qrMode: clean });
    }
    this._emitStatus();
    return { ok: true, qrMode: clean, status: this.getStatus() };
  }

  async _afterAuthSuccess(user, { preferredShopName } = {}) {
    const s = this.store ? this.store.getSettings() : {};
    const rpcParams = {
      p_shop_name: preferredShopName || s.shopName || 'My Print Shop',
      p_bw_rate: Number(s.bwRate ?? 2),
      p_colour_rate: Number(s.colourRate ?? 10),
      p_upi_id: s.upiId || '',
    };
    if (s.phone) rpcParams.p_phone = String(s.phone).trim();
    const { data, error } = await this.supabase.rpc('bootstrap_shop', rpcParams);
    if (error || !data || !data.shop || !data.branch) {
      throw new Error(error?.message || 'Shop bootstrap failed');
    }

    const nextProfile = {
      user: { id: user.id, email: user.email || '' },
      shop: data.shop,
      branch: data.branch,
      subscription: data.subscription || null,
    };
    this._saveProfile(nextProfile);
    this.online = true;
    this.lastError = '';

    // Apply branch settings to local store unless a branch-settings mutation is waiting in outbox.
    const hasPendingSettings = this.outbox.list().some((it) => it.kind === 'branch-settings');
    const isFreshBranch = data.branch.created_at && Date.now() - Date.parse(data.branch.created_at) < 30000;
    if (this.store && !hasPendingSettings) {
      if (isFreshBranch && (s.theme !== 'violet' || s.darkMode === false)) {
        this.enqueueSettingsSync(this.store.getSettings());
      } else {
        this.store.updateSettings({
          shopName: data.shop.name,
          bwRate: Number(data.branch.bw_rate ?? 2),
          colourRate: Number(data.branch.colour_rate ?? 10),
          upiId: data.branch.upi_id || '',
          theme: data.branch.theme || 'violet',
          darkMode: data.branch.dark_mode !== false,
        });
      }
    }

    await this.syncPrinters().catch((e) => this.logger.error?.('[cloud] printer sync:', e.message));
    await this.syncCounterHeartbeats().catch((e) => this.logger.error?.('[cloud] counter heartbeat sync:', e.message));
    this._startSyncEngine();
    await this.syncNow().catch((e) => this.logger.error?.('[cloud] initial sync:', e.message));

    return {
      user: nextProfile.user,
      shop: nextProfile.shop,
      branch: nextProfile.branch,
      subscription: nextProfile.subscription,
    };
  }

  async syncPrinters() {
    const branchId = this.getBranchId();
    const shopId = this.getShopId();
    if (!branchId || !shopId || typeof this.getPrinters !== 'function') return;
    const list = await this.getPrinters();
    if (!Array.isArray(list) || !list.length) return;
    const selected = typeof this.getSelectedPrinter === 'function' ? this.getSelectedPrinter() : '';
    const nowIso = new Date().toISOString();
    const seenNames = new Set();
    const rows = [];
    for (const p of list) {
      const name = String(p?.name || p?.displayName || '').trim().slice(0, 200);
      if (!name || seenNames.has(name)) continue;
      seenNames.add(name);
      rows.push({
        branch_id: branchId,
        shop_id: shopId,
        name,
        role: 'default',
        is_default: selected ? name === selected : !!p.isDefault,
        last_seen_at: nowIso,
      });
    }
    if (!rows.length) return;
    const { error } = await this.supabase.from('printers').upsert(rows, { onConflict: 'branch_id,name' });
    if (error) throw error;
    this.syncCounterHeartbeats().catch(() => {});
  }

  async syncCounterHeartbeats() {
    try {
      const branchId = this.getBranchId();
      const shopId = this.getShopId();
      if (!branchId || !shopId || !this.supabase || typeof this.supabase.from !== 'function') {
        return { ok: false, skipped: true };
      }
      const s = this.store ? this.store.getSettings() : {};
      const isSecondary = s.counterRole === 'secondary';
      const selfCounterId = isSecondary
        ? (String(s.pairedCounterId || '').trim() || this.getDeviceId())
        : 'counter-1';
      const reg = typeof this.getCounterRegistry === 'function' ? this.getCounterRegistry() : null;
      const runtime = typeof this.getPrinterRuntime === 'function'
        ? this.getPrinterRuntime()
        : (reg && reg._selfRuntime ? reg._selfRuntime : null);
      const selectedPrinter = typeof this.getSelectedPrinter === 'function' ? this.getSelectedPrinter() : '';
      const bwPrinterName = String(
        s.bwPrinterLabel || runtime?.bwPrinterName || selectedPrinter || ''
      ).trim().slice(0, 120);
      const colourPrinterName = String(
        s.colourPrinterLabel || runtime?.colourPrinterName || ''
      ).trim().slice(0, 120);
      const bwReady = runtime && runtime.bwReady !== undefined ? !!runtime.bwReady : true;
      const colourReady = runtime && runtime.colourReady !== undefined ? !!runtime.colourReady : !!colourPrinterName;

      const orders = this.store && typeof this.store.listOrders === 'function' ? this.store.listOrders() : [];
      let selfQueue = 0;
      for (const o of orders) {
        if (o.status !== ORDER_STATUS.PENDING && o.status !== ORDER_STATUS.APPROVED) continue;
        if (!o.assignedCounterId || o.assignedCounterId === selfCounterId || (!isSecondary && o.assignedCounterId === 'self')) {
          selfQueue += 1;
        }
      }

      const now = Date.now();
      const nowIso = new Date(now).toISOString();
      const seenIds = new Set([selfCounterId]);
      const rows = [
        {
          shop_id: shopId,
          branch_id: branchId,
          counter_id: selfCounterId,
          counter_name: String(s.counterName || s.displayCounterLabel || (isSecondary ? selfCounterId : 'Counter 1')).trim().slice(0, 60) || 'Counter 1',
          bw_printer_name: bwPrinterName,
          colour_printer_name: colourPrinterName,
          bw_ready: bwReady,
          colour_ready: colourReady,
          queue_length: selfQueue,
          last_seen_at: nowIso,
        },
      ];

      if (!isSecondary && reg && typeof reg.listCounters === 'function') {
        const counters = reg.listCounters(now) || [];
        for (const c of counters) {
          if (!c || c.isSelf || !c.counterId || seenIds.has(c.counterId)) continue;
          if (c.online === false) continue;
          seenIds.add(c.counterId);
          rows.push({
            shop_id: shopId,
            branch_id: branchId,
            counter_id: String(c.counterId).slice(0, 64),
            counter_name: String(c.counterName || c.counterId).slice(0, 60),
            bw_printer_name: String(c.bwPrinterName || '').slice(0, 120),
            colour_printer_name: String(c.colourPrinterName || '').slice(0, 120),
            bw_ready: !!c.bwReady,
            colour_ready: !!c.colourReady,
            queue_length: Math.max(0, parseInt(c.queueLength, 10) || 0),
            last_seen_at: c.lastSeenAt ? new Date(c.lastSeenAt).toISOString() : nowIso,
          });
        }
      }

      const { error } = await this.supabase
        .from('counter_heartbeats')
        .upsert(rows, { onConflict: 'branch_id,counter_id' });
      if (error) {
        this.logger.error?.('[cloud] counter_heartbeats upsert:', error.message || error);
        return { ok: false, error: error.message || String(error) };
      }
      return { ok: true, count: rows.length };
    } catch (err) {
      this.logger.error?.('[cloud] counter_heartbeats error:', err?.message || err);
      return { ok: false, error: err?.message || String(err) };
    }
  }

  // ---------- Outbox enqueue helpers (never block local printing) ----------

  enqueueSettingsSync(settingsPatchSource) {
    const branchId = this.getBranchId();
    const shopId = this.getShopId();
    if (!branchId || !shopId || !settingsPatchSource) return null;
    const entry = this.outbox.enqueue('branch-settings', `branch:${branchId}`, {
      branchId,
      shopId,
      shopName: settingsPatchSource.shopName,
      bwRate: Number(settingsPatchSource.bwRate),
      colourRate: Number(settingsPatchSource.colourRate),
      upiId: String(settingsPatchSource.upiId || ''),
      theme: settingsPatchSource.theme,
      darkMode: settingsPatchSource.darkMode !== false,
    });
    this._triggerAsyncFlush();
    this.syncCounterHeartbeats().catch(() => {});
    this._emitStatus();
    return entry;
  }

  enqueueOrderStatus(order) {
    if (!order || order.source !== 'cloud' || !order.cloudOrderId) return null;
    const entry = this.outbox.enqueue('order-status', `order-status:${order.cloudOrderId}`, {
      cloudOrderId: order.cloudOrderId,
      status: order.status,
      finishedAt: order.finishedAt || null,
      printedAt: order.printedAt || null,
      rejectedReason: order.rejectedReason || '',
    });
    this._triggerAsyncFlush();
    this.syncCounterHeartbeats().catch(() => {});
    this._emitStatus();
    return entry;
  }

  enqueueOrderAdjust(order, itemIndex = 0) {
    if (!order || order.source !== 'cloud' || !order.cloudOrderId) return null;
    const items = Array.isArray(order.items) ? order.items : [];
    const target = items[itemIndex] || items[0];
    const pps = Number(target ? target.pagesPerSheet : order.pagesPerSheet) || 1;
    const entry = this.outbox.enqueue('order-adjust', `order-adjust:${order.cloudOrderId}:${itemIndex}`, {
      cloudOrderId: order.cloudOrderId,
      totalPrice: Number(order.price) || 0,
      itemIndex: target ? Number(target.index ?? itemIndex) : itemIndex,
      copies: Number(target ? target.copies : order.copies) || 1,
      pages: Number(target ? target.pages : order.pages) || 1,
      pageRange: String(target ? (target.pageRange || '') : (order.pageRange || '')),
      duplex: !!(target ? target.duplex : order.duplex),
      pagesPerSheet: PAGES_PER_SHEET_OPTIONS.includes(pps) ? pps : 1,
      fitA4: target ? target.fitA4 !== false : order.fitA4 !== false,
      colour: (target ? target.colour : order.colour) === 'Colour' ? 'Colour' : 'B/W',
      unitRate: Number(target ? target.rate : order.rate) || 0,
      itemPrice: Number(target ? target.price : order.price) || 0,
    });
    this._triggerAsyncFlush();
    this.syncCounterHeartbeats().catch(() => {});
    this._emitStatus();
    return entry;
  }

  enqueueItemPrinted(order, itemIndex = 0) {
    if (!order || order.source !== 'cloud' || !order.cloudOrderId) return null;
    const items = Array.isArray(order.items) ? order.items : [];
    const target = items[itemIndex];
    const resolvedIndex = target && target.index !== undefined ? Number(target.index) : Number(itemIndex) || 0;
    const entry = this.outbox.enqueue('item-printed', `item-printed:${order.cloudOrderId}:${resolvedIndex}`, {
      cloudOrderId: order.cloudOrderId,
      itemIndex: resolvedIndex,
      printed: true,
    });
    this._triggerAsyncFlush();
    this.syncCounterHeartbeats().catch(() => {});
    this._emitStatus();
    return entry;
  }

  _triggerAsyncFlush() {
    if (this._stopped || !this.getBranchId()) return;
    setImmediate(() => {
      this.flushOutbox().catch(() => {});
    });
  }

  async flushOutbox({ force = false } = {}) {
    if (!this.getBranchId()) return { flushed: 0, remaining: this.outbox.size() };
    const result = await this.outbox.flush((item) => this._executeOutboxItem(item), { force });
    if (result.flushed > 0) {
      this.online = true;
      this.lastError = '';
      this.lastSyncAt = new Date().toISOString();
    }
    this._emitStatus();
    return result;
  }

  async _executeOutboxItem(item) {
    const p = item.payload || {};
    if (item.kind === 'order-status') {
      const patch = { status: p.status };
      if (p.finishedAt) patch.finished_at = p.finishedAt;
      if (p.printedAt) patch.printed_at = p.printedAt;
      if (p.rejectedReason !== undefined) patch.rejected_reason = String(p.rejectedReason || '');
      const { error } = await this.supabase.from('orders').update(patch).eq('id', p.cloudOrderId);
      if (error) throw isPermanentPgError(error) ? makePermanentError(error) : error;
      return;
    }

    if (item.kind === 'order-adjust') {
      const itemPatch = {
        copies: p.copies,
        pages: p.pages,
        colour: p.colour,
        unit_rate: p.unitRate,
        item_price: p.itemPrice,
      };
      if (p.pageRange !== undefined) itemPatch.page_range = String(p.pageRange || '');
      if (p.duplex !== undefined) itemPatch.duplex = !!p.duplex;
      if (p.pagesPerSheet !== undefined) {
        itemPatch.pages_per_sheet = PAGES_PER_SHEET_OPTIONS.includes(Number(p.pagesPerSheet)) ? Number(p.pagesPerSheet) : 1;
      }
      if (p.fitA4 !== undefined) itemPatch.fit_a4 = p.fitA4 !== false;
      const { error: itemErr } = await this.supabase
        .from('order_items')
        .update(itemPatch)
        .eq('order_id', p.cloudOrderId)
        .eq('item_index', p.itemIndex);
      if (itemErr) throw isPermanentPgError(itemErr) ? makePermanentError(itemErr) : itemErr;

      const { error: ordErr } = await this.supabase
        .from('orders')
        .update({ total_price: p.totalPrice })
        .eq('id', p.cloudOrderId);
      if (ordErr) throw isPermanentPgError(ordErr) ? makePermanentError(ordErr) : ordErr;
      return;
    }

    if (item.kind === 'item-printed') {
      const { error } = await this.supabase
        .from('order_items')
        .update({ printed: !!p.printed })
        .eq('order_id', p.cloudOrderId)
        .eq('item_index', p.itemIndex);
      if (error) throw isPermanentPgError(error) ? makePermanentError(error) : error;
      return;
    }

    if (item.kind === 'branch-settings') {
      if (p.shopName !== undefined && p.shopId) {
        const { error: shopErr } = await this.supabase
          .from('shops')
          .update({ name: String(p.shopName).slice(0, 120) })
          .eq('id', p.shopId);
        if (shopErr) throw isPermanentPgError(shopErr) ? makePermanentError(shopErr) : shopErr;
        if (this.profile?.shop) this.profile.shop.name = p.shopName;
      }
      const branchPatch = {};
      if (Number.isFinite(Number(p.bwRate))) branchPatch.bw_rate = Number(p.bwRate);
      if (Number.isFinite(Number(p.colourRate))) branchPatch.colour_rate = Number(p.colourRate);
      if (p.upiId !== undefined) branchPatch.upi_id = String(p.upiId || '');
      if (p.theme) branchPatch.theme = String(p.theme);
      if (p.darkMode !== undefined) branchPatch.dark_mode = !!p.darkMode;
      if (Object.keys(branchPatch).length && p.branchId) {
        const { error: brErr } = await this.supabase.from('branches').update(branchPatch).eq('id', p.branchId);
        if (brErr) throw isPermanentPgError(brErr) ? makePermanentError(brErr) : brErr;
        if (this.profile?.branch) Object.assign(this.profile.branch, branchPatch);
      }
      this._saveProfile(this.profile);
    }
  }

  // ---------- Realtime + Adaptive Delta Sync ----------

  _startSyncEngine() {
    this._stopSyncEngine();
    const branchId = this.getBranchId();
    if (!branchId || this._stopped) return;

    this.realtimeState = 'CONNECTING';
    this._schedulePoll(FALLBACK_POLL_MS);
    this._hbTimer = setInterval(() => {
      if (this._stopped || !this.getBranchId()) return;
      this.syncCounterHeartbeats().catch(() => {});
    }, COUNTER_HEARTBEAT_SYNC_MS);
    this._hbTimer.unref?.();

    try {
      this._channel = this.supabase
        .channel(`branch-orders-${branchId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'orders', filter: `branch_id=eq.${branchId}` },
          (payload) => {
            const row = payload?.new || payload?.old;
            if (row && row.status === 'Uploading') return;
            if (row?.id) this._pendingDownloadIds.add(row.id);
            this.syncNow().catch(() => {});
          }
        )
        .subscribe((status, err) => {
          this.realtimeState = status || 'DISCONNECTED';
          if (status === 'SUBSCRIBED') {
            this.online = true;
            this.lastError = '';
            this._schedulePoll(REALTIME_POLL_MS);
            this.syncNow().catch(() => {});
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            if (err) this.lastError = err.message || String(err);
            this._schedulePoll(FALLBACK_POLL_MS);
          }
          this._emitStatus();
        });
    } catch (err) {
      this.realtimeState = 'DISCONNECTED';
      this.lastError = err.message || 'Realtime unavailable';
      this._schedulePoll(FALLBACK_POLL_MS);
    }
  }

  _stopSyncEngine() {
    if (this._pollTimer) {
      clearTimeout(this._pollTimer);
      this._pollTimer = null;
    }
    if (this._hbTimer) {
      clearInterval(this._hbTimer);
      this._hbTimer = null;
    }
    if (this._channel) {
      try {
        this.supabase.removeChannel(this._channel);
      } catch {}
      this._channel = null;
    }
  }

  _schedulePoll(delayMs) {
    if (this._stopped || !this.getBranchId()) return;
    if (this._pollTimer) clearTimeout(this._pollTimer);
    this._pollTimer = setTimeout(async () => {
      if (this._stopped || !this.getBranchId()) return;
      await this.syncNow().catch(() => {});
      const nextDelay = this.realtimeState === 'SUBSCRIBED' ? REALTIME_POLL_MS : FALLBACK_POLL_MS;
      this._schedulePoll(nextDelay);
    }, delayMs);
    this._pollTimer.unref?.();
  }

  async syncNow() {
    if (!this.getBranchId()) return { ok: false, reason: 'Not signed in', syncedOrders: 0, flushedOutbox: 0 };
    if (this._syncPromise) {
      this._syncAgain = true;
      return this._syncPromise;
    }
    this._syncPromise = (async () => {
      let totalSynced = 0;
      let totalFlushed = 0;
      try {
        do {
          this._syncAgain = false;
          const flushRes = await this.flushOutbox({ force: true });
          totalFlushed += flushRes.flushed;
          const pulled = await this.syncOrdersDelta();
          totalSynced += pulled;
          this.online = true;
          this.lastSyncAt = new Date().toISOString();
          this.lastError = '';
        } while (this._syncAgain && !this._stopped);

        if (totalSynced > 0 && typeof this.onOrdersChanged === 'function') {
          try {
            this.onOrdersChanged();
          } catch {}
        }
        this._emitStatus();
        return { ok: true, syncedOrders: totalSynced, flushedOutbox: totalFlushed, status: this.getStatus() };
      } catch (err) {
        this.online = false;
        this.lastError = err?.message || 'Sync failed';
        this._emitStatus();
        return { ok: false, reason: this.lastError, syncedOrders: totalSynced, flushedOutbox: totalFlushed, status: this.getStatus() };
      } finally {
        this._syncPromise = null;
      }
    })();
    return this._syncPromise;
  }

  async syncOrdersDelta() {
    const branchId = this.getBranchId();
    if (!branchId || !this.store) return 0;

    let query = this.supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('branch_id', branchId)
      .neq('status', 'Uploading')
      .order('created_at', { ascending: false })
      .limit(200);

    if (this._lastDeltaAt) {
      const sinceIso = new Date(Math.max(0, Date.parse(this._lastDeltaAt) - 30000)).toISOString();
      query = query.gte('updated_at', sinceIso);
    }

    const { data: rows, error } = await query;
    if (error) throw error;

    const byId = new Map();
    for (const r of rows || []) byId.set(r.id, r);

    // Retry any orders whose file download previously failed transiently.
    const retryIds = [...this._pendingDownloadIds].filter((id) => !byId.has(id));
    if (retryIds.length) {
      const { data: retryRows, error: retryErr } = await this.supabase
        .from('orders')
        .select('*, order_items(*)')
        .eq('branch_id', branchId)
        .in('id', retryIds);
      if (!retryErr && Array.isArray(retryRows)) {
        for (const r of retryRows) byId.set(r.id, r);
      }
    }

    const ordersList = [...byId.values()].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    let syncedCount = 0;
    let maxUpdatedAt = this._lastDeltaAt;

    for (const cloudOrder of ordersList) {
      if (cloudOrder.updated_at && (!maxUpdatedAt || cloudOrder.updated_at > maxUpdatedAt)) {
        maxUpdatedAt = cloudOrder.updated_at;
      }
      if (cloudOrder.status === 'Uploading') continue;
      const ok = await this._ingestCloudOrder(cloudOrder);
      if (ok) {
        this._pendingDownloadIds.delete(cloudOrder.id);
        syncedCount += 1;
      }
    }

    if (maxUpdatedAt) this._lastDeltaAt = maxUpdatedAt;
    return syncedCount;
  }

  getDeviceId() {
    // Stable per-install device identity for claim_order_lock: each shop PC has its
    // own per-install shopToken, so two counters of the same cloud shop differ.
    let seed = '';
    try {
      seed = String(this.store?.getSettings?.().shopToken || '');
    } catch {}
    if (!seed) seed = String(this.profile?.branch?.id || this.dataRoot || 'desktop');
    return 'desktop-' + crypto.createHash('sha256').update('psa-device:' + seed).digest('hex').slice(0, 32);
  }

  // Cross-device approve lock (migration 005 claim_order_lock). Returns:
  //  {ok:true} claimed by this device, {ok:false,...} locked by another device,
  //  {ok:true, skipped:true} when cloud is unavailable — printing must NEVER be
  //  blocked by network/login failure (owner rule), so errors fail open locally.
  async claimOrderLock(cloudOrderId) {
    if (!cloudOrderId) return { ok: true, skipped: true };
    if (!this.supabase || typeof this.supabase.rpc !== 'function') {
      return { ok: true, skipped: true, offline: true };
    }
    try {
      const { data, error } = await this.supabase.rpc('claim_order_lock', {
        p_order_id: cloudOrderId,
        p_device_id: this.getDeviceId(),
      });
      if (error) {
        return { ok: true, skipped: true, offline: true, warning: error.message || 'lock check skipped' };
      }
      const res = data && typeof data === 'object' ? data : {};
      if (res.ok === false) {
        return {
          ok: false,
          conflict: true,
          error: res.error || 'Already approved on another device',
          lockedBy: res.lockedBy || '',
        };
      }
      return { ok: true, lockedBy: res.lockedBy || '' };
    } catch (err) {
      return { ok: true, skipped: true, offline: true, warning: err?.message || 'lock check skipped' };
    }
  }

  // Best-effort owner push on a brand-new cloud order. Never throws, never blocks sync.
  async notifyOrderPush(orderId, branchId) {
    try {
      if (!this.supabase?.functions?.invoke) return { skipped: true };
      const body = {};
      if (orderId) body.orderId = orderId;
      if (branchId) body.branchId = branchId;
      if (!body.orderId && !body.branchId) return { skipped: true };
      const { error } = await this.supabase.functions.invoke('send-push', { body });
      if (error) return { skipped: true, warning: error.message || 'push invoke failed' };
      return { ok: true };
    } catch (err) {
      return { skipped: true, warning: err?.message || 'push invoke failed' };
    }
  }

  async _ingestCloudOrder(cloudOrder) {
    const localId = cloudIdToLocalId(cloudOrder.id);
    const existing = this.store.getOrder(localId);

    // Never overwrite a locally modified order while its outbox updates haven't flushed yet.
    if (this.outbox.hasPendingForOrder(cloudOrder.id)) {
      return true;
    }

    const rawItems = Array.isArray(cloudOrder.order_items) ? cloudOrder.order_items.slice() : [];
    rawItems.sort((a, b) => (Number(a.item_index) || 0) - (Number(b.item_index) || 0));

    const shouldCacheFiles =
      !cloudOrder.file_deleted &&
      !(existing && existing.fileDeleted) &&
      [ORDER_STATUS.PENDING, ORDER_STATUS.APPROVED, ORDER_STATUS.PRINT_FAILED, ORDER_STATUS.NEEDS_REVIEW].includes(cloudOrder.status);

    const localItems = [];
    for (let i = 0; i < rawItems.length; i += 1) {
      const it = rawItems[i];
      const idx = Number.isFinite(Number(it.item_index)) ? Number(it.item_index) : i;
      const ext = path.extname(it.file_name || '').toLowerCase() || extFromMime(it.mime);
      const saved = rawItems.length === 1 ? localId + ext : `${localId}-${idx}${ext}`;
      const dest = this.store.filePath(saved);

      let itemDeleted = !!(cloudOrder.file_deleted || it.file_deleted || (existing && existing.fileDeleted));
      if (shouldCacheFiles && !itemDeleted && it.storage_path && dest) {
        const alreadyCached = fs.existsSync(dest) && fs.statSync(dest).size > 0;
        if (!alreadyCached) {
          try {
            await this._downloadAndVerifyStorageObject(it.storage_path, ext, dest);
          } catch (err) {
            if (err && err.corruptFile) {
              this.logger.error?.('[cloud] corrupt cloud file skipped:', cloudOrder.id, it.file_name, err.message);
              itemDeleted = true;
            } else {
              // Transient download failure (weak 4G / offline): defer until next poll.
              this._pendingDownloadIds.add(cloudOrder.id);
              this.logger.error?.('[cloud] file pre-fetch deferred:', cloudOrder.id, it.file_name, err.message);
              return false;
            }
          }
        }
      }

      const rawPps = Number(it.pages_per_sheet);
      const pagesPerSheet = PAGES_PER_SHEET_OPTIONS.includes(rawPps) ? rawPps : 1;
      const pageRange = String(it.page_range || '');
      const duplex = !!it.duplex;
      const fitA4 = it.fit_a4 !== false;
      const detectedPages = it.detected_pages !== undefined && it.detected_pages !== null ? Number(it.detected_pages) : null;
      const pagesCount = Number(it.pages) || 1;
      let selectedPages = pagesCount;
      let billablePages = Math.ceil(pagesCount / pagesPerSheet);
      try {
        const calc = calculatePrice({
          copies: Number(it.copies) || 1,
          pages: pagesCount,
          pageRange,
          pagesPerSheet,
          duplex,
          colour: it.colour === 'Colour',
          bwRate: Number(it.unit_rate) || 0,
          colourRate: Number(it.unit_rate) || 0,
        });
        selectedPages = calc.selectedPages;
        billablePages = calc.billablePages;
      } catch {
        /* preserve raw cloud numbers if range string doesn't match local clamp */
      }

      localItems.push({
        index: idx,
        cloudItemId: it.id,
        storagePath: it.storage_path || '',
        file: it.file_name || saved,
        saved,
        mime: it.mime || '',
        size: Number(it.size_bytes) || 0,
        copies: Number(it.copies) || 1,
        pages: pagesCount,
        selectedPages,
        billablePages,
        pageRange,
        duplex,
        pagesPerSheet,
        fitA4,
        detectedPages,
        colour: it.colour === 'Colour' ? 'Colour' : 'B/W',
        rate: Number(it.unit_rate) || 0,
        price: Number(it.item_price) || 0,
        printed: !!it.printed,
        fileDeleted: itemDeleted,
        colourPages: it.colour_pages || '',
        tierApplied: !!it.tier_applied,
        splitGroup: it.split_group || '',
        assignedCounterId: String(it.assigned_counter_id || ''),
        assignedCounterName: String(it.assigned_counter_name || ''),
        assignedPrinterLabel: String(it.assigned_printer_label || ''),
      });
    }

    const first = localItems[0] || {};
    const allSameColour = localItems.length > 0 && localItems.every((it) => it.colour === first.colour);
    const shop = this.store.getSettings();

    const mapped = {
      id: localId,
      cloudOrderId: cloudOrder.id,
      cloudBranchId: cloudOrder.branch_id,
      cloudShopId: cloudOrder.shop_id,
      source: 'cloud',
      tokenNo: Number(cloudOrder.token_no) || 0,
      shop: shop.shopId,
      shopName: this.profile?.shop?.name || shop.shopName,
      customer: cloudOrder.customer_name || 'Walk-in',
      phone: cloudOrder.customer_phone || '',
      file: cloudOrder.file_summary || (localItems.length === 1 ? first.file : `${first.file} (+${Math.max(0, localItems.length - 1)} more)`),
      fileCount: Number(cloudOrder.file_count) || localItems.length || 1,
      saved: first.saved || '',
      mime: first.mime || '',
      size: localItems.reduce((s, it) => s + (it.size || 0), 0),
      copies: localItems.length === 1 ? (first.copies || 1) : 1,
      pages: localItems.length === 1 ? (first.pages || 1) : localItems.reduce((s, it) => s + (it.copies || 1) * (it.pages || 1), 0),
      selectedPages: localItems.length === 1 ? (first.selectedPages || 1) : localItems.reduce((s, it) => s + (it.copies || 1) * (it.selectedPages || it.pages || 1), 0),
      billablePages: localItems.length === 1 ? (first.billablePages || 1) : localItems.reduce((s, it) => s + (it.copies || 1) * (it.billablePages || it.pages || 1), 0),
      pageRange: localItems.length === 1 ? (first.pageRange || '') : '',
      duplex: localItems.length === 1 ? !!first.duplex : localItems.some((it) => it.duplex),
      pagesPerSheet: localItems.length === 1 ? (first.pagesPerSheet || 1) : 1,
      fitA4: localItems.length === 1 ? (first.fitA4 !== false) : localItems.every((it) => it.fitA4 !== false),
      colour: localItems.length ? (allSameColour ? first.colour : 'Mixed') : 'B/W',
      rate: localItems.length === 1 ? (first.rate || 0) : 0,
      price: Number(cloudOrder.total_price) || 0,
      items: localItems,
      status: cloudOrder.status,
      created: cloudOrder.created_at,
      updatedAt: cloudOrder.updated_at || new Date().toISOString(),
      finishedAt: cloudOrder.finished_at || undefined,
      printedAt: cloudOrder.printed_at || undefined,
      rejectedReason: cloudOrder.rejected_reason || undefined,
      finishing: Array.isArray(cloudOrder.finishing) ? cloudOrder.finishing : [],
      finishingPrice: Number(cloudOrder.finishing_price) || 0,
      assignedCounterId: String(cloudOrder.assigned_counter_id || first.assignedCounterId || ''),
      assignedCounterName: String(cloudOrder.assigned_counter_name || first.assignedCounterName || ''),
      assignedPrinterLabel: String(cloudOrder.assigned_printer_label || first.assignedPrinterLabel || ''),
      fileDeleted: !!(cloudOrder.file_deleted || (existing && existing.fileDeleted)),
    };

    if (cloudOrder.status === ORDER_STATUS.NEEDS_REVIEW) {
      mapped.needsReviewAt = existing?.needsReviewAt || cloudOrder.updated_at || new Date().toISOString();
      mapped.needsReviewReason = existing?.needsReviewReason || 'mid_print_interrupted';
    }

    this.store.upsertCloudOrder(mapped);
    return true;
  }

  async _downloadAndVerifyStorageObject(storagePath, ext, dest) {
    const { data, error } = await this.supabase.storage
      .from('print-files')
      .createSignedUrl(storagePath, SIGNED_URL_TTL_SEC);
    if (error || !data?.signedUrl) {
      throw new Error(error?.message || 'Failed to create signed download URL');
    }
    // Never send x-shop-token to external Storage URLs.
    const buf = await this.downloadBuffer(data.signedUrl, {}, { timeout: DOWNLOAD_TIMEOUT_MS, maxBytes: MAX_DOWNLOAD_BYTES });
    const sniffed = sniffFileType(buf);
    if (!extMatchesType(ext, sniffed)) {
      const err = new Error(`Magic-byte verification failed for ${ext}`);
      err.corruptFile = true;
      throw err;
    }
    writeFileAtomic(dest, buf);
  }
}

module.exports = { CloudClient, cloudIdToLocalId };
