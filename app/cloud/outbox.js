// Persistent atomic offline outbox queue with exponential backoff for Supabase sync.
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { atomicWriteJson, readJsonSafe } = require('../server/store.js');

const MAX_BACKOFF_MS = 60 * 1000;
const BASE_BACKOFF_MS = 1000;

class SyncOutbox {
  constructor(filePath, { logger = console } = {}) {
    this.filePath = filePath;
    this.logger = logger;
    this.items = readJsonSafe(filePath, [], (v) => Array.isArray(v));
    if (!Array.isArray(this.items)) this.items = [];
    this._flushing = false;
  }

  _persist() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    atomicWriteJson(this.filePath, this.items);
  }

  size() {
    return this.items.length;
  }

  list() {
    return this.items.slice();
  }

  hasPendingForOrder(cloudOrderId) {
    if (!cloudOrderId) return false;
    return this.items.some((it) => it.payload && it.payload.cloudOrderId === cloudOrderId);
  }

  /**
   * Enqueue a sync mutation. When `key` matches an existing pending item of the same kind,
   * coalesce by updating its payload so offline edits don't send stale intermediate states.
   */
  enqueue(kind, key, payload) {
    const now = Date.now();
    const existing = key ? this.items.find((it) => it.kind === kind && it.key === key) : null;
    if (existing) {
      existing.payload = { ...existing.payload, ...payload };
      existing.nextAttemptAt = 0;
      existing.updatedAt = new Date(now).toISOString();
      this._persist();
      return existing;
    }
    const entry = {
      id: crypto.randomUUID(),
      kind,
      key: key || '',
      payload: { ...payload },
      attempts: 0,
      nextAttemptAt: 0,
      createdAt: new Date(now).toISOString(),
      lastError: '',
    };
    this.items.push(entry);
    this._persist();
    return entry;
  }

  clear() {
    this.items = [];
    this._persist();
  }

  nextRetryDelayMs() {
    if (!this.items.length) return 0;
    const now = Date.now();
    let soonest = Infinity;
    for (const it of this.items) {
      const wait = Math.max(0, (it.nextAttemptAt || 0) - now);
      if (wait < soonest) soonest = wait;
    }
    return Number.isFinite(soonest) ? soonest : BASE_BACKOFF_MS;
  }

  /**
   * Flush due items sequentially using `handler(item)`.
   * Stops on transient failure and records exponential backoff.
   */
  async flush(handler, { force = false } = {}) {
    if (this._flushing || !this.items.length) {
      return { flushed: 0, remaining: this.items.length };
    }
    this._flushing = true;
    let flushed = 0;
    try {
      while (this.items.length > 0) {
        const now = Date.now();
        const item = force
          ? this.items[0]
          : this.items.find((it) => (it.nextAttemptAt || 0) <= now);
        if (!item) break;
        try {
          await handler(item);
          this.items = this.items.filter((it) => it.id !== item.id);
          this._persist();
          flushed += 1;
        } catch (err) {
          if (err && err.permanent) {
            this.logger.error?.('[outbox] dropping permanent failure:', item.kind, err.message);
            this.items = this.items.filter((it) => it.id !== item.id);
            this._persist();
            continue;
          }
          item.attempts = (item.attempts || 0) + 1;
          const delay = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, Math.min(item.attempts - 1, 6)));
          item.nextAttemptAt = Date.now() + delay;
          item.lastError = err?.message || String(err);
          this._persist();
          this.logger.error?.('[outbox] sync deferred:', item.kind, `attempt=${item.attempts}`, `retryIn=${delay}ms`, item.lastError);
          break;
        }
      }
      return { flushed, remaining: this.items.length };
    } finally {
      this._flushing = false;
    }
  }
}

module.exports = { SyncOutbox };
