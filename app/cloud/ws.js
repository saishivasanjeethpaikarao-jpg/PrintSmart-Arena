// Minimal zero-dependency RFC 6455 WebSocket client for Electron main process (Node 20).
// Uses Node's built-in http/https upgrade so TLS, SNI, and framing work natively.
'use strict';

const crypto = require('crypto');
const http = require('http');
const https = require('https');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

class NodeWebSocket {
  static get CONNECTING() { return 0; }
  static get OPEN() { return 1; }
  static get CLOSING() { return 2; }
  static get CLOSED() { return 3; }

  constructor(url, protocols) {
    this.CONNECTING = 0;
    this.OPEN = 1;
    this.CLOSING = 2;
    this.CLOSED = 3;

    this.url = String(url);
    this.readyState = 0;
    this.binaryType = 'nodebuffer';
    this.protocol = '';
    this.extensions = '';
    this.bufferedAmount = 0;

    this.onopen = null;
    this.onmessage = null;
    this.onerror = null;
    this.onclose = null;
    this._listeners = new Map();

    this._socket = null;
    this._req = null;
    this._rxBuf = Buffer.alloc(0);
    this._fragOpcode = null;
    this._fragChunks = [];
    this._closeSent = false;
    this._closedEmitted = false;

    this._connect(protocols);
  }

  addEventListener(type, fn) {
    if (typeof fn !== 'function') return;
    const set = this._listeners.get(type) || new Set();
    set.add(fn);
    this._listeners.set(type, set);
  }

  removeEventListener(type, fn) {
    this._listeners.get(type)?.delete(fn);
  }

  _dispatch(type, event) {
    const handler = this['on' + type];
    if (typeof handler === 'function') {
      try { handler.call(this, event); } catch {}
    }
    const set = this._listeners.get(type);
    if (set) {
      for (const fn of set) {
        try { fn.call(this, event); } catch {}
      }
    }
  }

  _connect(protocols) {
    let parsed;
    try {
      parsed = new URL(this.url);
    } catch (err) {
      queueMicrotask(() => this._fail(err));
      return;
    }

    const isTls = parsed.protocol === 'wss:' || parsed.protocol === 'https:';
    const lib = isTls ? https : http;
    const key = crypto.randomBytes(16).toString('base64');
    const headers = {
      Connection: 'Upgrade',
      Upgrade: 'websocket',
      'Sec-WebSocket-Key': key,
      'Sec-WebSocket-Version': '13',
    };
    if (protocols) {
      headers['Sec-WebSocket-Protocol'] = Array.isArray(protocols) ? protocols.join(', ') : String(protocols);
    }

    const req = lib.request({
      hostname: parsed.hostname,
      port: parsed.port || (isTls ? 443 : 80),
      path: `${parsed.pathname || '/'}${parsed.search || ''}`,
      method: 'GET',
      headers,
    });
    this._req = req;

    req.on('upgrade', (res, socket, head) => {
      const expected = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
      const accept = String(res.headers['sec-websocket-accept'] || '');
      if (accept !== expected) {
        socket.destroy();
        this._fail(new Error('Invalid Sec-WebSocket-Accept header'));
        return;
      }
      this._socket = socket;
      this.protocol = String(res.headers['sec-websocket-protocol'] || '');
      socket.setNoDelay(true);

      socket.on('data', (chunk) => this._onData(chunk));
      socket.on('error', (err) => this._fail(err));
      socket.on('close', () => this._finishClose(1006, '', false));

      this.readyState = 1;
      this._dispatch('open', { type: 'open' });
      if (head && head.length) this._onData(head);
    });

    req.on('response', (res) => {
      res.resume();
      this._fail(new Error(`WebSocket upgrade failed with HTTP ${res.statusCode}`));
    });

    req.on('error', (err) => this._fail(err));
    req.end();
  }

  _fail(err) {
    if (this.readyState === 3) return;
    this._dispatch('error', { type: 'error', error: err, message: err?.message || 'WebSocket error' });
    this._finishClose(1006, err?.message || '', false);
  }

  _finishClose(code, reason, wasClean) {
    if (this._closedEmitted) return;
    this._closedEmitted = true;
    this.readyState = 3;
    try { this._socket?.destroy(); } catch {}
    try { this._req?.destroy(); } catch {}
    this._dispatch('close', { type: 'close', code, reason, wasClean });
  }

  _sendFrame(opcode, payloadBuf) {
    if (!this._socket || this._socket.destroyed) return;
    const len = payloadBuf.length;
    const mask = crypto.randomBytes(4);
    let headerLen = 2 + 4;
    if (len >= 126 && len <= 65535) headerLen += 2;
    else if (len > 65535) headerLen += 8;

    const frame = Buffer.allocUnsafe(headerLen + len);
    frame[0] = 0x80 | (opcode & 0x0f);
    let offset = 2;
    if (len < 126) {
      frame[1] = 0x80 | len;
    } else if (len <= 65535) {
      frame[1] = 0x80 | 126;
      frame.writeUInt16BE(len, 2);
      offset = 4;
    } else {
      frame[1] = 0x80 | 127;
      frame.writeBigUInt64BE(BigInt(len), 2);
      offset = 10;
    }
    mask.copy(frame, offset);
    offset += 4;
    for (let i = 0; i < len; i += 1) {
      frame[offset + i] = payloadBuf[i] ^ mask[i & 3];
    }
    try {
      this._socket.write(frame);
    } catch {}
  }

  send(data) {
    if (this.readyState !== 1) {
      throw new Error('WebSocket is not open');
    }
    if (typeof data === 'string') {
      this._sendFrame(0x1, Buffer.from(data, 'utf8'));
    } else if (Buffer.isBuffer(data)) {
      this._sendFrame(0x2, data);
    } else if (ArrayBuffer.isView(data)) {
      this._sendFrame(0x2, Buffer.from(data.buffer, data.byteOffset, data.byteLength));
    } else if (data instanceof ArrayBuffer) {
      this._sendFrame(0x2, Buffer.from(data));
    } else {
      this._sendFrame(0x1, Buffer.from(String(data), 'utf8'));
    }
  }

  close(code = 1000, reason = '') {
    if (this.readyState === 2 || this.readyState === 3) return;
    this.readyState = 2;
    if (!this._socket) {
      try { this._req?.destroy(); } catch {}
      this._finishClose(code, reason, false);
      return;
    }
    if (!this._closeSent) {
      this._closeSent = true;
      const reasonBuf = Buffer.from(String(reason || ''), 'utf8').subarray(0, 123);
      const payload = Buffer.allocUnsafe(2 + reasonBuf.length);
      payload.writeUInt16BE(code, 0);
      reasonBuf.copy(payload, 2);
      this._sendFrame(0x8, payload);
    }
    try { this._socket.end(); } catch {}
    setTimeout(() => this._finishClose(code, reason, true), 500).unref?.();
  }

  _onData(chunk) {
    this._rxBuf = this._rxBuf.length ? Buffer.concat([this._rxBuf, chunk]) : chunk;
    while (this._rxBuf.length >= 2) {
      const b0 = this._rxBuf[0];
      const b1 = this._rxBuf[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this._rxBuf.length < 4) return;
        payloadLen = this._rxBuf.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this._rxBuf.length < 10) return;
        const big = this._rxBuf.readBigUInt64BE(2);
        if (big > BigInt(64 * 1024 * 1024)) {
          this._fail(new Error('WebSocket frame too large'));
          return;
        }
        payloadLen = Number(big);
        offset = 10;
      }

      const maskLen = masked ? 4 : 0;
      if (this._rxBuf.length < offset + maskLen + payloadLen) return;

      let payload = this._rxBuf.subarray(offset + maskLen, offset + maskLen + payloadLen);
      if (masked) {
        const mask = this._rxBuf.subarray(offset, offset + 4);
        const unmasked = Buffer.allocUnsafe(payloadLen);
        for (let i = 0; i < payloadLen; i += 1) unmasked[i] = payload[i] ^ mask[i & 3];
        payload = unmasked;
      } else {
        payload = Buffer.from(payload);
      }
      this._rxBuf = this._rxBuf.subarray(offset + maskLen + payloadLen);

      if (opcode === 0x9) {
        this._sendFrame(0xA, payload);
        continue;
      }
      if (opcode === 0xA) continue;
      if (opcode === 0x8) {
        const code = payload.length >= 2 ? payload.readUInt16BE(0) : 1000;
        const reason = payload.length > 2 ? payload.subarray(2).toString('utf8') : '';
        if (!this._closeSent) {
          this._closeSent = true;
          this._sendFrame(0x8, payload.subarray(0, Math.min(payload.length, 125)));
        }
        this._finishClose(code, reason, true);
        return;
      }

      if (opcode === 0x1 || opcode === 0x2) {
        if (fin) {
          this._emitPayload(opcode, payload);
        } else {
          this._fragOpcode = opcode;
          this._fragChunks = [payload];
        }
      } else if (opcode === 0x0 && this._fragOpcode !== null) {
        this._fragChunks.push(payload);
        if (fin) {
          const full = Buffer.concat(this._fragChunks);
          const op = this._fragOpcode;
          this._fragOpcode = null;
          this._fragChunks = [];
          this._emitPayload(op, full);
        }
      }
    }
  }

  _emitPayload(opcode, payload) {
    if (opcode === 0x1) {
      this._dispatch('message', { type: 'message', data: payload.toString('utf8') });
      return;
    }
    const data =
      this.binaryType === 'arraybuffer'
        ? payload.buffer.slice(payload.byteOffset, payload.byteOffset + payload.byteLength)
        : payload;
    this._dispatch('message', { type: 'message', data });
  }
}

module.exports = { NodeWebSocket };
