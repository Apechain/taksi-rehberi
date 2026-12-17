const SURUM = 'taksi-2026.12.18-10';
const DOSYALAR = ['./', 'index.html', 'app.css', 'yonetim.css', 'tema.css', 'js/ikon.js', 'app.js', 'data.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/ayar.js', 'js/cekirdek.js', 'js/rapor.js', 'js/sofor.js', 'js/sahip.js', 'js/ana.js',
  'lib/leaflet.css', 'lib/leaflet.js', 'lib/leaflet-heat.js', 'lib/supabase.js', 'lib/jszip.min.js', 'lib/qrcode.js', 'lib/exceljs.min.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SURUM).then(c => Promise.all(DOSYALAR.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== SURUM).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  const kendi = u.origin === self.location.origin;
  const font = u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com';
  if (!kendi && !font) return; // Supabase, harita, hava: doğrudan ağ
  e.respondWith(fetch(e.request.url, { cache: 'no-store', credentials: 'same-origin' }).then(r => {
    if (r.ok) { const k = r.clone(); caches.open(SURUM).then(c => c.put(e.request, k)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => l.length ? l[0].focus() : self.clients.openWindow('./')));
});
