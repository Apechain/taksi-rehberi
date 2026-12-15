const SURUM = 'taksi-v1';
const DOSYALAR = ['./', 'index.html', 'app.css', 'app.js', 'data.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'lib/leaflet.css', 'lib/leaflet.js', 'lib/leaflet-heat.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SURUM).then(c => Promise.all(DOSYALAR.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== SURUM).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Harita karoları ve hava durumu: önce ağ
  if (u.hostname.includes('tile.openstreetmap') || u.hostname.includes('open-meteo')) return;
  // Uygulama dosyaları: ağdan güncelle, yoksa önbellek
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const k = r.clone(); caches.open(SURUM).then(c => c.put(e.request, k)); }
    return r;
  }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => l.length ? l[0].focus() : self.clients.openWindow('./')));
});
