// Serves the PrintSmart Arena installer/update files under
// https://print.arenaai.in/updates/printsmart-arena/* by proxying the public
// GitHub Release assets. The customer-facing link never leaves our domain.
// Update RELEASE_TAG when a new version is published.

const RELEASE_TAG = 'v1.10.1';
const REPO = 'saishivasanjeethpaikarao-jpg/PrintSmart-Arena';
const RELEASE_BASE = `https://github.com/${REPO}/releases/download/${RELEASE_TAG}/`;

function fileName(context) {
  const raw = context.params.path;
  const file = Array.isArray(raw) ? raw.join('/') : (raw || '');
  return /^[A-Za-z0-9._-]+$/.test(file) ? file : '';
}

export async function onRequestGet(context) {
  const file = fileName(context);
  if (!file) return new Response('Not found', { status: 404 });
  const upstream = await fetch(RELEASE_BASE + file, {
    headers: { 'User-Agent': 'PrintSmart-Arena-Release-Proxy' },
    redirect: 'follow',
  });
  if (!upstream.ok) {
    return new Response('Release file not found', { status: upstream.status === 404 ? 404 : 502 });
  }
  const headers = new Headers();
  for (const h of ['content-type', 'content-length', 'etag', 'last-modified']) {
    const v = upstream.headers.get(h);
    if (v) headers.set(h, v);
  }
  headers.set('accept-ranges', 'bytes');
  headers.set('cache-control', 'public, max-age=3600');
  if (/\.exe$/i.test(file)) headers.set('content-disposition', `attachment; filename="${file}"`);
  return new Response(upstream.body, { status: 200, headers });
}

export async function onRequestHead(context) {
  const file = fileName(context);
  if (!file) return new Response(null, { status: 404 });
  const upstream = await fetch(RELEASE_BASE + file, {
    headers: { 'User-Agent': 'PrintSmart-Arena-Release-Proxy', Range: 'bytes=0-0' },
    redirect: 'follow',
  });
  const range = upstream.headers.get('content-range') || '';
  const total = range.includes('/') ? range.split('/')[1] : (upstream.headers.get('content-length') || '');
  try { await upstream.body?.cancel(); } catch {}
  if (!upstream.ok && upstream.status !== 206) return new Response(null, { status: 404 });
  return new Response(null, {
    status: 200,
    headers: {
      'content-type': upstream.headers.get('content-type') || 'application/octet-stream',
      'content-length': total,
      'accept-ranges': 'bytes',
    },
  });
}
