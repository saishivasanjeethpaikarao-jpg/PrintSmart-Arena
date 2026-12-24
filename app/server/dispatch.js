// Multi-counter smart dispatcher & cached counter registry (offline-first LAN + optional peers).
// Reads only cached heartbeat state at order submission time so routing is instant (<1 ms).
'use strict';

const crypto = require('crypto');
const { ORDER_STATUS, MULTI_COUNTER } = require('../shared/constants');
const { safeEqual } = require('./security');

const HEARTBEAT_TTL_MS = 10 * 1000; // counters heartbeat every 1-2 s; stale after 10 s

function hashCounterToken(token) {
  return crypto.createHash('sha256').update(String(token ?? ''), 'utf8').digest('hex');
}

function sanitizeDeviceId(val) {
  return String(val ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
}

function cleanLabel(val, max = 48, fallback = '') {
  const s = String(val ?? '')
    .replace(/[\x00-\x1f\x7f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
  return s || fallback;
}

class CounterRegistry {
  constructor({ store, ttlMs = HEARTBEAT_TTL_MS, missedThreshold = MULTI_COUNTER.MISSED_HEARTBEAT_THRESHOLD } = {}) {
    this.store = store || null;
    this.ttlMs = Math.max(2000, Number(ttlMs) || HEARTBEAT_TTL_MS);
    this._nodes = new Map();
    this._selfRuntime = {
      bwPrinterName: '',
      colourPrinterName: '',
      bwReady: true,
      colourReady: true,
    };

    // Secondary -> Primary 2s heartbeat reachability state
    this.missedThreshold = Math.max(1, Number(missedThreshold) || MULTI_COUNTER.MISSED_HEARTBEAT_THRESHOLD);
    this.missedHeartbeats = 0;
    this.primaryOnline = true;
    this.primaryOffline = false;
    this.manualTakeover = !!(this.store && this.store.settings && this.store.settings.manualTakeover);
    this.revoked = false;
    this.lastPrimarySeenAt = 0;

    // Primary pairing code & fallback in-memory paired store (when store is omitted in unit tests)
    this._activePairCode = null;
    this._pairedFallback = [];
  }

  // ---------- Secondary -> Primary reachability & takeover ----------

  recordPrimaryHeartbeatSuccess(now = Date.now()) {
    this.missedHeartbeats = 0;
    this.primaryOnline = true;
    this.primaryOffline = false;
    this.manualTakeover = false;
    this.revoked = false;
    this.lastPrimarySeenAt = now;
    if (this.store && typeof this.store.setManualTakeover === 'function' && this.store.settings?.manualTakeover) {
      this.store.setManualTakeover(false);
    }
    return this.getPrimaryHealth();
  }

  recordPrimaryHeartbeatMiss(now = Date.now(), { revoked = false } = {}) {
    this.missedHeartbeats += 1;
    if (revoked) this.revoked = true;
    this.primaryOnline = this.missedHeartbeats < this.missedThreshold;
    this.primaryOffline = this.missedHeartbeats >= this.missedThreshold;
    return {
      missedHeartbeats: this.missedHeartbeats,
      primaryOnline: this.primaryOnline,
      primaryOffline: this.primaryOffline,
      manualTakeover: this.manualTakeover,
      revoked: this.revoked,
      ts: now,
    };
  }

  takeoverPrimary() {
    if (!this.primaryOffline) {
      return {
        ok: false,
        error: 'Takeover is only available when primary counter is offline',
        manualTakeover: this.manualTakeover,
      };
    }
    this.manualTakeover = true;
    if (this.store && typeof this.store.setManualTakeover === 'function') {
      this.store.setManualTakeover(true);
    }
    return { ok: true, manualTakeover: true };
  }

  resetTakeover() {
    this.manualTakeover = false;
    if (this.store && typeof this.store.setManualTakeover === 'function' && this.store.settings?.manualTakeover) {
      this.store.setManualTakeover(false);
    }
    return { ok: true, manualTakeover: false };
  }

  canSecondaryClaimOrPrint({ counterRole = 'secondary' } = {}) {
    if (this.revoked) return false;
    if (counterRole === 'secondary' && this.primaryOffline && !this.manualTakeover) return false;
    return true;
  }

  getPrimaryHealth() {
    return {
      primaryOnline: this.primaryOnline,
      primaryOffline: this.primaryOffline,
      missedHeartbeats: this.missedHeartbeats,
      threshold: this.missedThreshold,
      manualTakeover: this.manualTakeover,
      lastPrimarySeenAt: this.lastPrimarySeenAt,
      revoked: this.revoked,
    };
  }

  // ---------- Pairing code & paired device management ----------

  _getPairedRaw() {
    if (this.store && this.store.settings && Array.isArray(this.store.settings.pairedCounters)) {
      return this.store.settings.pairedCounters;
    }
    return this._pairedFallback;
  }

  generatePairCode({ ttlMs = MULTI_COUNTER.PAIR_CODE_TTL_MS, maxAttempts = 5, now = Date.now() } = {}) {
    const code = String(crypto.randomInt(100000, 1000000));
    const ttl = Math.max(1000, Number(ttlMs) || MULTI_COUNTER.PAIR_CODE_TTL_MS);
    const expiresAtMs = now + ttl;
    this._activePairCode = {
      code,
      expiresAt: expiresAtMs,
      failedAttempts: 0,
      maxAttempts: Math.max(1, Number(maxAttempts) || 5),
    };
    return {
      code,
      expiresAt: new Date(expiresAtMs).toISOString(),
      ttlMs: ttl,
    };
  }

  verifyPairCode(rawCode, now = Date.now()) {
    const active = this._activePairCode;
    if (!active) {
      return { ok: false, error: 'Invalid or expired pairing code' };
    }
    if (now > active.expiresAt) {
      this._activePairCode = null;
      return { ok: false, error: 'Invalid or expired pairing code' };
    }
    const candidate = String(rawCode ?? '').trim();
    const isSixDigits = /^\d{6}$/.test(candidate);
    const matches = isSixDigits && safeEqual(candidate, active.code);
    if (!matches) {
      active.failedAttempts += 1;
      if (active.failedAttempts >= active.maxAttempts) {
        this._activePairCode = null;
      }
      return { ok: false, error: 'Invalid or expired pairing code' };
    }
    this._activePairCode = null;
    return { ok: true };
  }

  pairDevice({ code, deviceId, counterName, bwPrinterName, colourPrinterName } = {}, now = Date.now()) {
    const verified = this.verifyPairCode(code, now);
    if (!verified.ok) {
      return { ok: false, status: 403, error: verified.error };
    }

    const rawDevice = String(deviceId ?? '').trim();
    let finalDeviceId = sanitizeDeviceId(rawDevice);
    if (!rawDevice) {
      finalDeviceId = 'dev-' + crypto.randomBytes(8).toString('hex');
    } else if (finalDeviceId.length < 6) {
      return { ok: false, status: 400, error: 'Invalid deviceId' };
    }

    const counterToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashCounterToken(counterToken);
    const nowIso = new Date(now).toISOString();

    let record;
    if (this.store && typeof this.store.upsertPairedCounter === 'function') {
      record = this.store.upsertPairedCounter({
        deviceId: finalDeviceId,
        counterName: cleanLabel(counterName, 40, ''),
        tokenHash,
        pairedAt: nowIso,
        lastSeenAt: nowIso,
      });
    } else {
      const existing = this._pairedFallback.find((e) => e.deviceId === finalDeviceId);
      if (existing) {
        existing.tokenHash = tokenHash;
        existing.counterName = cleanLabel(counterName, 40, existing.counterName || existing.counterId);
        existing.pairedAt = nowIso;
        existing.lastSeenAt = nowIso;
        existing.revoked = false;
        existing.revokedAt = '';
        record = { ...existing };
      } else {
        const usedIds = new Set(this._pairedFallback.map((e) => e.counterId));
        let idx = 2;
        while (usedIds.has(`counter-${idx}`)) idx += 1;
        const counterId = `counter-${idx}`;
        record = {
          deviceId: finalDeviceId,
          counterId,
          counterName: cleanLabel(counterName, 40, counterId),
          tokenHash,
          pairedAt: nowIso,
          lastSeenAt: nowIso,
          revoked: false,
          revokedAt: '',
        };
        this._pairedFallback.push(record);
        record = { ...record };
      }
    }

    this.heartbeat({
      counterId: record.counterId,
      deviceId: finalDeviceId,
      counterName: record.counterName,
      bwPrinterName,
      colourPrinterName,
      bwReady: true,
      colourReady: true,
      queueLength: 0,
    }, now);

    return {
      ok: true,
      deviceId: finalDeviceId,
      counterId: record.counterId,
      counterName: record.counterName,
      counterToken,
      record: {
        deviceId: record.deviceId,
        counterId: record.counterId,
        counterName: record.counterName,
        pairedAt: record.pairedAt,
        lastSeenAt: record.lastSeenAt,
        revoked: false,
        revokedAt: '',
      },
    };
  }

  verifyCounterToken(rawToken, deviceId = '') {
    const token = String(rawToken ?? '').trim();
    if (!token) {
      return { ok: false, code: 'COUNTER_UNAUTHORIZED', error: 'Counter authorization required' };
    }
    const candidateHash = hashCounterToken(token);
    const list = this._getPairedRaw();
    let matched = null;
    for (const entry of list) {
      if (!entry || !entry.tokenHash) continue;
      if (safeEqual(candidateHash, entry.tokenHash)) {
        matched = entry;
      }
    }
    if (!matched) {
      return { ok: false, code: 'COUNTER_UNAUTHORIZED', error: 'Counter authorization required' };
    }
    const cleanDev = sanitizeDeviceId(deviceId);
    if (cleanDev && matched.deviceId && cleanDev !== matched.deviceId) {
      return { ok: false, code: 'COUNTER_UNAUTHORIZED', error: 'Counter authorization required' };
    }
    if (matched.revoked) {
      return {
        ok: false,
        code: 'COUNTER_REVOKED',
        error: 'Device revoked or unauthorized',
        deviceId: matched.deviceId,
        counterId: matched.counterId,
      };
    }
    return {
      ok: true,
      counter: {
        deviceId: matched.deviceId,
        counterId: matched.counterId,
        counterName: matched.counterName,
        pairedAt: matched.pairedAt,
        lastSeenAt: matched.lastSeenAt,
      },
    };
  }

  evictCounter(deviceOrCounterId) {
    const target = String(deviceOrCounterId || '').trim();
    if (!target || target === 'counter-1') return false;
    let removed = false;
    for (const [id, node] of this._nodes.entries()) {
      if (node.isSelf) continue;
      if (id === target || node.deviceId === target || node.counterId === target) {
        this._nodes.delete(id);
        removed = true;
      }
    }
    return removed;
  }

  revokeDevice(deviceId, now = Date.now()) {
    const cleanDev = sanitizeDeviceId(deviceId);
    if (!cleanDev) {
      return { ok: false, status: 404, error: 'Paired device not found' };
    }
    let revokedEntry = null;
    if (this.store && typeof this.store.revokePairedCounter === 'function') {
      revokedEntry = this.store.revokePairedCounter(cleanDev, now);
    } else {
      const entry = this._pairedFallback.find((e) => e.deviceId === cleanDev);
      if (entry) {
        entry.revoked = true;
        entry.revokedAt = new Date(now).toISOString();
        revokedEntry = { ...entry };
      }
    }
    if (!revokedEntry) {
      return { ok: false, status: 404, error: 'Paired device not found' };
    }
    this.evictCounter(revokedEntry.deviceId);
    this.evictCounter(revokedEntry.counterId);
    return {
      ok: true,
      deviceId: revokedEntry.deviceId,
      counterId: revokedEntry.counterId,
      revoked: true,
      revokedAt: revokedEntry.revokedAt,
    };
  }

  listPairedDevices(now = Date.now()) {
    const list = this._getPairedRaw();
    return list.map(({ tokenHash, ...rest }) => {
      const node = this.getCounter(rest.counterId, now);
      return {
        ...rest,
        online: !rest.revoked && !!(node && node.online !== false),
      };
    });
  }

  updateSelfRuntime(patch = {}) {
    if (patch.bwPrinterName !== undefined) this._selfRuntime.bwPrinterName = cleanLabel(patch.bwPrinterName, 80, '');
    if (patch.colourPrinterName !== undefined) this._selfRuntime.colourPrinterName = cleanLabel(patch.colourPrinterName, 80, '');
    if (patch.bwReady !== undefined) this._selfRuntime.bwReady = !!patch.bwReady;
    if (patch.colourReady !== undefined) this._selfRuntime.colourReady = !!patch.colourReady;
    return this._refreshSelf();
  }

  _selfQueueLength() {
    if (!this.store || typeof this.store.listOrders !== 'function') return 0;
    const all = this.store.listOrders();
    let count = 0;
    for (const o of all) {
      if (o.status !== ORDER_STATUS.PENDING && o.status !== ORDER_STATUS.APPROVED) continue;
      if (!o.assignedCounterId || o.assignedCounterId === 'counter-1' || o.assignedCounterId === 'self') {
        count += 1;
      }
    }
    return count;
  }

  _refreshSelf(now = Date.now()) {
    const s = this.store ? this.store.getSettings() : {};
    const node = {
      counterId: 'counter-1',
      counterName: cleanLabel(s.counterName || s.displayCounterLabel, 40, 'Counter 1'),
      bwPrinterName: cleanLabel(s.bwPrinterLabel || this._selfRuntime.bwPrinterName, 60, 'B/W Printer'),
      colourPrinterName: cleanLabel(s.colourPrinterLabel || this._selfRuntime.colourPrinterName, 60, 'Colour Printer'),
      bwReady: this._selfRuntime.bwReady !== false,
      colourReady: this._selfRuntime.colourReady !== false,
      hasDedicatedBw: !!(s.bwPrinterLabel || this._selfRuntime.bwPrinterName),
      hasDedicatedColour: !!(s.colourPrinterLabel || this._selfRuntime.colourPrinterName),
      queueLength: this._selfQueueLength(),
      isSelf: true,
      online: true,
      lastSeenAt: now,
    };
    this._nodes.set('counter-1', node);
    return node;
  }

  heartbeat(raw = {}, now = Date.now()) {
    const rawId = String(raw.counterId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
    const counterId = rawId || 'counter-peer';
    if (counterId === 'counter-1' || raw.isSelf) {
      this.updateSelfRuntime({
        bwPrinterName: raw.bwPrinterName,
        colourPrinterName: raw.colourPrinterName,
        bwReady: raw.bwReady,
        colourReady: raw.colourReady,
      });
      return this._nodes.get('counter-1');
    }
    const qLen = Math.max(0, Math.min(999, parseInt(raw.queueLength, 10) || 0));
    const node = {
      counterId,
      deviceId: sanitizeDeviceId(raw.deviceId || ''),
      counterName: cleanLabel(raw.counterName, 40, counterId),
      bwPrinterName: cleanLabel(raw.bwPrinterName, 60, ''),
      colourPrinterName: cleanLabel(raw.colourPrinterName, 60, ''),
      bwReady: !!raw.bwReady,
      colourReady: !!raw.colourReady,
      hasDedicatedBw: !!raw.bwPrinterName,
      hasDedicatedColour: !!raw.colourPrinterName,
      queueLength: qLen,
      isSelf: false,
      online: raw.online !== false,
      missedBeats: 0,
      lastSeenAt: now,
    };
    this._nodes.set(counterId, node);
    return node;
  }

  sweepPeerHeartbeats(
    now = Date.now(),
    {
      heartbeatIntervalMs = MULTI_COUNTER.HEARTBEAT_INTERVAL_MS,
      missedThreshold = MULTI_COUNTER.MISSED_HEARTBEAT_THRESHOLD,
    } = {}
  ) {
    const interval = Math.max(100, Number(heartbeatIntervalMs) || MULTI_COUNTER.HEARTBEAT_INTERVAL_MS);
    const threshold = Math.max(1, Number(missedThreshold) || MULTI_COUNTER.MISSED_HEARTBEAT_THRESHOLD);
    const newlyDead = [];
    for (const node of this._nodes.values()) {
      if (node.isSelf) continue;
      const elapsed = Math.max(0, now - (node.lastSeenAt || 0));
      const missed = Math.floor(elapsed / interval);
      node.missedBeats = missed;
      if (missed >= threshold) {
        if (node.online !== false) {
          node.online = false;
          newlyDead.push({
            counterId: node.counterId,
            deviceId: node.deviceId || '',
            counterName: node.counterName || node.counterId,
          });
        }
      }
    }
    return newlyDead;
  }

  listCounters(now = Date.now()) {
    this._refreshSelf(now);
    const list = [];
    for (const [id, node] of this._nodes.entries()) {
      if (!node.isSelf && now - node.lastSeenAt > this.ttlMs) {
        this._nodes.delete(id);
        continue;
      }
      if (!node.online && !node.isSelf) continue;
      list.push({ ...node });
    }
    return list.sort((a, b) => a.queueLength - b.queueLength || (a.isSelf ? -1 : 1) || a.counterName.localeCompare(b.counterName));
  }

  getCounter(counterId, now = Date.now()) {
    this._refreshSelf(now);
    const c = this._nodes.get(String(counterId || ''));
    if (!c) return null;
    if (!c.isSelf && now - c.lastSeenAt > this.ttlMs) return null;
    return { ...c };
  }

  pickForItem(item, { preferredCounterId = '', now = Date.now() } = {}) {
    const counters = this.listCounters(now);
    const needsColour = String(item?.colour || '').toLowerCase() === 'colour';
    if (preferredCounterId) {
      const explicit = counters.find((c) => c.counterId === preferredCounterId);
      if (explicit) {
        return {
          assignedCounterId: explicit.counterId,
          assignedCounterName: explicit.counterName,
          assignedPrinterLabel: cleanLabel(
            needsColour ? explicit.colourPrinterName || explicit.bwPrinterName : explicit.bwPrinterName || explicit.colourPrinterName,
            60,
            needsColour ? 'Colour' : 'B/W'
          ),
        };
      }
    }

    const scored = counters.map((c) => {
      const readyForNeed = needsColour ? c.colourReady : c.bwReady;
      const dedicatedMatch = needsColour ? c.hasDedicatedColour : c.hasDedicatedBw;
      const anyReady = c.bwReady || c.colourReady;
      // Lower score wins:
      // tier 0: dedicated printer + ready
      // tier 1: ready for mode
      // tier 2: any printer ready
      // tier 3: fallback
      const tier = readyForNeed && dedicatedMatch ? 0 : readyForNeed ? 1 : anyReady ? 2 : 3;
      return { c, score: tier * 10000 + c.queueLength * 10 + (c.isSelf ? 0 : 1) };
    });
    scored.sort((a, b) => a.score - b.score || a.c.counterName.localeCompare(b.c.counterName));
    const best = scored[0]?.c || this._refreshSelf(now);
    return {
      assignedCounterId: best.counterId,
      assignedCounterName: best.counterName,
      assignedPrinterLabel: cleanLabel(
        needsColour ? best.colourPrinterName || best.bwPrinterName : best.bwPrinterName || best.colourPrinterName,
        60,
        needsColour ? 'Colour' : 'B/W'
      ),
    };
  }

  dispatchOrder(order, now = Date.now()) {
    if (!order || typeof order !== 'object') return order;
    const items = Array.isArray(order.items) && order.items.length ? order.items : [order];
    const pickedItems = items.map((it) => {
      const pick = this.pickForItem(it, { now });
      return { ...it, ...pick };
    });
    if (Array.isArray(order.items) && order.items.length) {
      order.items = pickedItems;
    }
    const primary = pickedItems[0];
    const uniqueNames = [...new Set(pickedItems.map((it) => it.assignedCounterName).filter(Boolean))];
    const uniquePrinters = [...new Set(pickedItems.map((it) => it.assignedPrinterLabel).filter(Boolean))];
    order.assignedCounterId = primary ? primary.assignedCounterId : 'counter-1';
    order.assignedCounterName = uniqueNames.join(' + ') || 'Counter 1';
    order.assignedPrinterLabel = uniquePrinters.join(' + ') || '';
    order.dispatchedAt = new Date(now).toISOString();
    return order;
  }

  reassignOrder(order, counterId, itemIndex = null, now = Date.now()) {
    if (!order) return null;
    const target = this.getCounter(counterId, now);
    if (!target) return null;
    if (Array.isArray(order.items) && order.items.length) {
      order.items = order.items.map((it, i) => {
        if (itemIndex !== null && itemIndex !== undefined && Number(itemIndex) !== i) return it;
        const pick = this.pickForItem(it, { preferredCounterId: target.counterId, now });
        return { ...it, ...pick };
      });
      const uniqueNames = [...new Set(order.items.map((it) => it.assignedCounterName).filter(Boolean))];
      const uniquePrinters = [...new Set(order.items.map((it) => it.assignedPrinterLabel).filter(Boolean))];
      order.assignedCounterId = target.counterId;
      order.assignedCounterName = uniqueNames.join(' + ') || target.counterName;
      order.assignedPrinterLabel = uniquePrinters.join(' + ');
    } else {
      const pick = this.pickForItem(order, { preferredCounterId: target.counterId, now });
      Object.assign(order, pick);
    }
    order.dispatchedAt = new Date(now).toISOString();
    return order;
  }
}

module.exports = { CounterRegistry, HEARTBEAT_TTL_MS, cleanLabel, hashCounterToken, sanitizeDeviceId };
