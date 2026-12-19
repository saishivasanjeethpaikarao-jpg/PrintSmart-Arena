// PrintSmart Arena Owner PWA - service worker
// Shell cache only. Supabase API calls are never cached or intercepted.
'use strict';

const CACHE = 'psa-owner-v4';
const SHELL = ['./', './index.html', './app.js', './style.css', './theme-init.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './vendor/cropper.min.js', './vendor/cropper.min.css'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // never touch the Supabase API

  // Navigations: network first, cached shell when offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // App shell: stale-while-revalidate.
  const isShell = SHELL.some((s) => new URL(s, self.location).pathname === url.pathname);
  if (!isShell) return;
  event.respondWith((async () => {
    const cached = await caches.match(req);
    const fresh = fetch(req)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => null);
    return cached || (await fresh) || new Response('', { status: 504 });
  })());
});
