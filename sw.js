// Ambil versi terbaru dari internet; kalau offline, pakai salinan tersimpan. YouTube tidak pernah disimpan.
const NAME = 'lantunin-1.6', FILES = ['./', 'app.js', 'lirik.js', 'lirik-ai.js', 'config.js', 'pasang.html', 'engine.js', 'separate.js', 'manifest.webmanifest', 'icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => /^(karaoke-pc|lantunin)-/.test(n) && n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || /\/unduh\/|\/version\.json/.test(e.request.url) || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(NAME).then(x => x.put(e.request, c))); } return r; }).catch(() => caches.open(NAME).then(x => x.match(e.request)).then(r => r || Response.error())));
});
