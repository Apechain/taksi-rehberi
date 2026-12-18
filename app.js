'use strict';
window.Rehber = { kancalar: {}, devirModu: false };
{
const R = window.Rehber;
// ---------- Depolama ----------
const ANAHTAR = 'taksiRehberi.v1';
const VARSAYILAN_AYAR = { vardiyaBas: '08:00', vardiyaBit: '20:00', vardiyaTip: 'gunduz', vardiyaSaat: 12, gecisUcreti: 59, bosKmMaliyet: 3, bosUyari: true, bosDk: 20, hedef: 3000, molaAralik: 2, molaSure: 20, kiraTip: 'yok', kiraTutar: 0, nav: 'google', tema: 'oto', sesli: true, ekranAcik: true };
let S;
try { S = JSON.parse(localStorage.getItem(ANAHTAR)) || {}; } catch (e) { S = {}; }
const eskiGece = S.ayar && !S.ayar.vardiyaBas && S.ayar.vardiyaTip === 'gece';
S.ayar = Object.assign({}, VARSAYILAN_AYAR, S.ayar || {});
if (eskiGece) { S.ayar.vardiyaBas = '20:00'; S.ayar.vardiyaBit = '08:00'; }
for (const k of ['vardiyalar', 'seferler', 'giderler', 'etkinlikler', 'ozel']) S[k] = S[k] || [];
S.bildirildi = S.bildirildi || {};
S.bekleme = S.bekleme || {};
S.aktifVardiya = S.aktifVardiya || null; // id
S.acikSefer = S.acikSefer || null;       // id
let kayitZaman = null;
function kaydet(hemen) {
  clearTimeout(kayitZaman);
  const f = () => { try { localStorage.setItem(ANAHTAR, JSON.stringify(S)); } catch (e) { toast('Kaydedilemedi: depolama dolu olabilir'); } };
  hemen ? f() : (kayitZaman = setTimeout(f, 800));
}

// ---------- Yardımcılar ----------
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tl = n => Math.round(n).toLocaleString('tr-TR') + ' ₺';
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const DK = 60000, SAAT = 3600000;
function mesafe(a, b, c, d) { // metre
  const R = 6371000, r = Math.PI / 180;
  const x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
function sure(ms) { ms = Math.max(0, ms); const s = Math.floor(ms / SAAT), d = Math.floor(ms % SAAT / DK); return s ? `${s} sa ${d} dk` : `${d} dk`; }
function hhmm(t) { return new Date(t).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); }
function gunAdi(t) { return new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', weekday: 'short' }); }
function yerelTarih(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
let toastZ;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('goster'); clearTimeout(toastZ); toastZ = setTimeout(() => t.classList.remove('goster'), 3200); }
function konus(m) { if (!S.ayar.sesli || !('speechSynthesis' in window)) return; try { const u = new SpeechSynthesisUtterance(m); u.lang = 'tr-TR'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {} }
const vardiya = () => S.vardiyalar.find(v => v.id === S.aktifVardiya) || null;
const acikSefer = () => S.seferler.find(s => s.id === S.acikSefer) || null;
const molada = v => v && v.molalar.length && !v.molalar[v.molalar.length - 1].s;

// ---------- Tema ----------
function temaUygula() {
  const s = new Date().getHours();
  const koyu = S.ayar.tema === 'koyu' || (S.ayar.tema === 'oto' && (s >= 19 || s < 7));
  document.documentElement.dataset.tema = koyu ? 'koyu' : 'acik';
  document.querySelector('meta[name=theme-color]').content = '#111111';
}

// ---------- Bildirim ----------
let swKayit = null;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(r => swKayit = r).catch(() => {});
function bildir(baslik, metin, anahtar) {
  if (anahtar) { if (S.bildirildi[anahtar]) return; S.bildirildi[anahtar] = Date.now(); kaydet(); }
  toast(baslik + (metin ? ' — ' + metin : ''));
  konus(baslik + '. ' + (metin || ''));
  if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      const o = { body: metin || '', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', vibrate: [300, 150, 300], tag: anahtar || baslik };
      if (swKayit) swKayit.showNotification(baslik, o); else new Notification(baslik, o);
    }
  } catch (e) {}
}

// ---------- Konum ----------
let konum = null, manuelKonum = false, sonIyi = null;
function konumGuncelle(p) {
  const { latitude: lat, longitude: lng, accuracy: acc } = p.coords;
  konum = { lat, lng }; manuelKonum = false;
  kendimMarker.setLatLng([lat, lng]).addTo(harita);
  if (!ilkMerkez) { harita.setView([lat, lng], 13); ilkMerkez = true; havaGetir(); }
  // km takibi
  if (acc <= 60) {
    if (sonIyi) {
      const d = mesafe(sonIyi.lat, sonIyi.lng, lat, lng);
      const dt = (p.timestamp - sonIyi.t) / 1000;
      if (d >= 15 && (dt <= 0 || d / dt < 60)) {
        const v = vardiya();
        if (v && !molada(v)) {
          const s = acikSefer();
          if (s) { s.km = (s.km || 0) + d; v.kmDolu += d; } else v.kmBos += d;
          kaydet();
        }
        sonIyi = { lat, lng, t: p.timestamp };
      }
    } else sonIyi = { lat, lng, t: p.timestamp };
    beklemeTakip(lat, lng);
  }
  oneriCiz();
}
function konumBaslat() {
  if (!('geolocation' in navigator)) { toast('Bu cihazda konum yok. Haritaya dokunarak konum seç.'); return; }
  navigator.geolocation.watchPosition(konumGuncelle, e => {
    if (e.code === 1) toast('Konum izni verilmedi. Haritaya dokunarak yerini seçebilirsin.');
  }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
}

// ---------- Harita ----------
const harita = L.map('harita', { zoomControl: false, attributionControl: true }).setView([41.03, 29.0], 11);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(harita);
let ilkMerkez = false;
const kendimMarker = L.marker([41.03, 29.0], { icon: L.divIcon({ className: '', html: '<div class="kendim"></div>', iconSize: [18, 18] }), zIndexOffset: 1000 });
const noktaKatman = L.layerGroup().addTo(harita);
let isiKatman = null;
harita.on('click', e => {
  if (konum && !manuelKonum) return;
  konum = { lat: e.latlng.lat, lng: e.latlng.lng }; manuelKonum = true;
  kendimMarker.setLatLng(e.latlng).addTo(harita);
  toast('Konum elle seçildi'); oneriCiz(); havaGetir();
});
let basiliNokta = null;
harita.on('contextmenu', e => {
  basiliNokta = e.latlng;
  $('#noktaAd').value = '';
  $('#noktaDlg').showModal();
});
$('#btnKonum').onclick = () => { if (konum) harita.setView([konum.lat, konum.lng], 14); else { toast('Konum bekleniyor…'); konumBaslat(); } };
$('#btnIsi').onclick = () => {
  const b = $('#btnIsi');
  if (isiKatman) { harita.removeLayer(isiKatman); isiKatman = null; b.classList.remove('acik'); return; }
  const n = S.seferler.filter(s => s.pLat && s.ucret);
  if (!n.length) { toast('Isı haritası için önce sefer kaydetmelisin'); return; }
  const max = Math.max(...n.map(s => s.ucret));
  isiKatman = L.heatLayer(n.map(s => [s.pLat, s.pLng, 0.3 + 0.7 * s.ucret / max]), { radius: 30, blur: 25, maxZoom: 15 }).addTo(harita);
  b.classList.add('acik'); toast('Isı haritası: müşteri aldığın yerler');
};

// ---------- Puanlama ----------
function agirlik(k, t) {
  const p = PROFIL[k]; if (!p) return 0;
  const d = new Date(t), s = d.getHours();
  let g = d.getDay();
  let haftasonu;
  if (k === 'gece') { if (s < 6) g = (g + 6) % 7; haftasonu = g === 5 || g === 6; }
  else haftasonu = g === 0 || g === 6;
  return +(haftasonu ? p.we : p.wd)[s];
}
function aktifEtkinlikler(t) {
  return S.etkinlikler.map(e => {
    const bitis = new Date(e.tarih + 'T' + e.saat).getTime();
    return Object.assign({}, e, { bitis });
  }).filter(e => t >= e.bitis - 120 * DK && t <= e.bitis + 40 * DK);
}
function gecmisSayi(lat, lng, saat) {
  let n = 0;
  for (const s of S.seferler) {
    if (!s.pLat) continue;
    const h = new Date(s.b).getHours();
    if (Math.abs(h - saat) > 1 && Math.abs(h - saat) < 23) continue;
    if (mesafe(lat, lng, s.pLat, s.pLng) < 1500) n++;
  }
  return n;
}
let havaDurum = null;
const ortalama = (once, liste, k = 3) => (once * k + liste.reduce((t, x) => t + x, 0)) / (k + liste.length);
const anahtarN = n => n.id || n.ad;
function yhtYaklasan(ad, t) {
  const v = YHT_VARIS[ad]; if (!v) return null;
  const kay = v.kaynak ? YHT_VARIS[v.kaynak] : v, d = new Date(t);
  let en = null;
  for (const h of kay.saatler) {
    const [a, b] = h.split(':').map(Number);
    const z = new Date(d); z.setHours(a, b + v.fark, 0, 0);
    const fark = (z - d) / DK;
    if (fark >= -10 && fark <= 50 && (en == null || Math.abs(fark) < Math.abs(en.fark))) en = { fark: Math.round(fark), saat: hhmm(z) };
  }
  return en;
}
function ozelGun(t) { return OZEL_GUNLER.filter(g => t >= Date.parse(g.bas) && t <= Date.parse(g.bit)); }
function camiAktif(t) { const d = new Date(t), dk = d.getHours() * 60 + d.getMinutes(); return d.getDay() === 5 && dk >= 12 * 60 + 15 && dk <= 14 * 60 + 30; }
// Bir noktanın senin verinden istatistikleri
function noktaVerisi(n) {
  const ucret = [], surus = [];
  for (const s of S.seferler) {
    if (!s.pLat || !s.ucret || !s.s) continue;
    if (mesafe(n.lat, n.lng, s.pLat, s.pLng) > 1200) continue;
    ucret.push(s.ucret); surus.push((s.s - s.b) / DK);
  }
  return { ucret, surus, bekleme: (S.bekleme && S.bekleme[anahtarN(n)]) || [] };
}
function oneriler() {
  const t = Date.now(), saat = new Date(t).getHours();
  const yaka = $('#yakaSec').value;
  const gunler = ozelGun(t), yagmur = havaDurum && havaDurum.yagmur;
  const benimYaka = konum ? yakaBul(konum.lat, konum.lng) : null;
  const yogun = [7, 8, 9, 17, 18, 19].includes(saat) && ![0, 6].includes(new Date(t).getDay());
  const v = vardiya(), sonSaat = v && S.ayar.teslimLat && (t - v.bas) >= (S.ayar.vardiyaSaat - 1) * SAAT;
  const liste = [];
  const ekle = (n, w, w2, ek = {}) => {
    const once = ONCELIK[n.k] || ONCELIK.ozel, veri = noktaVerisi(n), neden = [];
    let beklemeOnce = once.bekleme * ({ 1: 1.7, 2: 1, 3: 0.6 }[Math.min(3, Math.max(1, Math.round(w)))] || 1);
    if (yagmur) { beklemeOnce *= 0.7; neden.push('yağmur, talep yüksek'); }
    if (ek.beklemeSabit) beklemeOnce = ek.beklemeSabit;
    const bekleme = ortalama(beklemeOnce, veri.bekleme);
    const ucret = ortalama(once.ucret, veri.ucret), surus = ortalama(once.surus, veri.surus);
    const km = konum ? mesafe(konum.lat, konum.lng, n.lat, n.lng) / 1000 : null;
    const nYaka = n.y === 'A' || n.y === 'N' ? n.y : yakaBul(n.lat, n.lng);
    const kopru = benimYaka && nYaka !== benimYaka;
    // Kuş uçuşu → tahmini yol mesafesi (İstanbul'da ortalama 1,35 kat); ilk 6 km şehir içi ~20 km/sa, sonrası ~38 km/sa
    const yolMesafe = km == null ? null : km * 1.35;
    const yolDk = km == null ? 0 : yolMesafe <= 6 ? yolMesafe / 20 * 60 : 6 / 20 * 60 + (yolMesafe - 6) / 38 * 60;
    const yol = km == null ? 0 : yolDk + (kopru ? (yogun ? 35 : 20) : 0);
    const gecis = kopru ? (+S.ayar.gecisUcreti || 0) : 0;
    // Boş gidişin yakıtı ve belirsizliği: uzak nokta, oraya varana kadar başka taksi kapabilir
    const yakit = yolMesafe == null ? 0 : yolMesafe * (+S.ayar.bosKmMaliyet || 0);
    let saatlik = Math.max(0, ucret - gecis - yakit) / ((yol * 1.3 + bekleme + surus) / 60);
    let yon = null;
    if (sonSaat && km != null) {
      const ev = mesafe(S.ayar.teslimLat, S.ayar.teslimLng, n.lat, n.lng), benEv = mesafe(S.ayar.teslimLat, S.ayar.teslimLng, konum.lat, konum.lng);
      if (ev < benEv * 0.7) { saatlik *= 1.25; yon = 'teslim yönünde'; } else if (ev > benEv * 1.2) saatlik *= 0.75;
    }
    if (ek.neden) neden.unshift(...ek.neden);
    if (veri.ucret.length) neden.push(`senin ${veri.ucret.length} seferin, ort. ${tl(ortalama(once.ucret, veri.ucret, 0.0001))}`);
    liste.push({ n, w, w2, km, yolMesafe, yol, kopru, gecis, yakit, bekleme, ucret, saatlik, neden, yon, ...ek });
  };
  for (const n of [...NOKTALAR, ...S.ozel]) {
    if (yaka !== 'hepsi' && n.y !== yaka && n.y !== 'X' && yakaBul(n.lat, n.lng) !== yaka) continue;
    let w = agirlik(n.k, t), w2 = agirlik(n.k, t + SAAT);
    const ek = { neden: [] };
    const yht = n.k === 'tren' ? yhtYaklasan(n.ad, t) : null;
    if (yht) { w = 3; ek.beklemeSabit = Math.max(5, yht.fark + 5); ek.neden.push(yht.fark >= 0 ? `YHT inişi ${yht.saat} (yaklaşık)` : `YHT ${-yht.fark} dk önce indi`); }
    if (n.k === 'cami' && camiAktif(t)) { w = 3; ek.neden.push('Cuma namazı çıkışı'); }
    for (const g of gunler) { const e = g.etki[n.k]; if (e) { w = Math.min(3, Math.max(w, 1) * e); ek.neden.push(g.ad); } }
    if (w < 1 && w2 < 2) continue;
    ekle(n, Math.max(w, 0.6), w2, ek);
  }
  for (const e of aktifEtkinlikler(t)) {
    const m = MEKANLAR.find(x => x.ad === e.mekan); if (!m) continue;
    const kalan = Math.round((e.bitis - t) / DK);
    ekle({ ad: (e.ad || 'Etkinlik') + ' — ' + m.ad, k: 'etkinlik', lat: m.lat, lng: m.lng }, 3, 3, { kalan, beklemeSabit: Math.max(8, kalan + 5), neden: [kalan > 0 ? `${kalan} dk sonra bitiyor` : 'çıkış başladı'] });
  }
  return liste.sort((a, b) => b.saatlik - a.saatlik);
}
function oneriCiz() {
  const l = oneriler();
  const yagmur = havaDurum && havaDurum.yagmur;
  $('#oneriBaslik').textContent = (yagmur ? 'Yağmur: talep yüksek · ' : '') + 'Şimdi nereye? (' + hhmm(Date.now()) + ')';
  $('#oneriListe').innerHTML = l.slice(0, 8).map((o, i) => {
    const p = PROFIL[o.n.k];
    const trend = o.kalan != null || o.neden.length ? '' : o.w2 > o.w ? '↑ yükseliyor' : o.w2 < o.w ? '↓ düşüyor' : '';
    const bars = [1, 2, 3].map(j => `<i class="${o.w >= j - 0.2 ? 'd' : ''}"></i>`).join('');
    const yolYazi = o.km != null ? `≈ ${o.yolMesafe.toFixed(1)} km · ${Math.round(o.yol)} dk yol${o.kopru ? ` (köprü${o.gecis ? ', ' + tl(o.gecis) : ''})` : ''}` : (p ? p.ad : 'Etkinlik');
    const neden = [...o.neden, o.yon, trend].filter(Boolean);
    return `<li><div class="ad"><span class="puan">${bars}</span>${esc(o.n.ad)}${o.kalan != null ? '<span class="etiket">Etkinlik</span>' : ''}</div>
      <button class="git" data-git="${i}">Git</button>
      <div class="bilgi"><span class="saatlik">≈ ${tl(o.saatlik)}/saat</span> · ~${Math.round(o.bekleme)} dk bekleme · ort. ${tl(o.ucret)}<br>${esc(yolYazi)}${neden.length ? ' · ' + esc(neden.join(' · ')) : ''}</div></li>`;
  }).join('') || '<li><div class="bilgi">Bu saatte öne çıkan nokta yok. Yaka seçimini "İki yaka" yapmayı dene.</div></li>';
  sonListe = l.slice(0, 8);
  noktaKatman.clearLayers();
  for (const o of l) {
    const r = 6 + Math.min(3, o.w) * 3;
    L.circleMarker([o.n.lat, o.n.lng], { radius: r, color: '#111', weight: 2, fillColor: o.kalan != null ? '#d92d20' : '#ffc300', fillOpacity: 0.35 + Math.min(3, o.w) * 0.2 })
      .bindPopup(`<b>${esc(o.n.ad)}</b><br>≈ ${tl(o.saatlik)}/saat · ~${Math.round(o.bekleme)} dk bekleme<br>${esc([...(o.neden || []), PROFIL[o.n.k] ? PROFIL[o.n.k].not : ''].filter(Boolean).join(' · '))}<br><button data-gitk="${o.n.lat},${o.n.lng}" style="margin-top:6px;padding:8px 16px;background:#ffc300;border:0;border-radius:8px;font-weight:800">Git</button>${o.n.k === 'ozel' || S.ozel.includes(o.n) ? ` <button data-sil="${esc(o.n.id)}" style="padding:8px 12px;border:0;border-radius:8px">Sil</button>` : ''}`)
      .addTo(noktaKatman);
  }
}
let sonListe = [];
function gitNav(lat, lng) {
  const a = S.ayar.nav;
  if (a === 'yandex') { location.href = `yandexnavi://build_route_on_map?lat_to=${lat}&lon_to=${lng}`; return; }
  const url = a === 'waze' ? `https://waze.com/ul?ll=${lat},${lng}&navigate=yes` : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
  const w = window.open(url, '_blank'); if (!w) location.href = url;
}
$('#oneriListe').addEventListener('click', e => {
  const b = e.target.closest('[data-git]'); if (!b) return;
  const o = sonListe[+b.dataset.git]; if (o) gitNav(o.n.lat, o.n.lng);
});
document.addEventListener('click', e => {
  if (!e.target.closest('#harita')) return;
  const g = e.target.closest('[data-gitk]');
  if (g) { const [a, b] = g.dataset.gitk.split(','); gitNav(+a, +b); return; }
  const s = e.target.closest('[data-sil]');
  if (s) { S.ozel = S.ozel.filter(n => n.id !== s.dataset.sil); kaydet(); harita.closePopup(); oneriCiz(); toast('Nokta silindi'); }
}, true);
$('#yakaSec').onchange = () => { S.ayar.yaka = $('#yakaSec').value; kaydet(); oneriCiz(); };
$('#noktaTur').innerHTML = Object.entries(PROFIL).map(([k, p]) => `<option value="${k}"${k === 'ozel' ? ' selected' : ''}>${esc(p.ad)}</option>`).join('');
$('#noktaDlg').addEventListener('close', () => {
  if ($('#noktaDlg').returnValue !== 'ekle' || !basiliNokta) return;
  const ad = $('#noktaAd').value.trim() || 'Noktam';
  S.ozel.push({ id: id(), ad, k: $('#noktaTur').value, y: 'X', lat: basiliNokta.lat, lng: basiliNokta.lng });
  kaydet(); oneriCiz(); toast('Nokta eklendi: ' + ad);
});

// ---------- Hava ----------
let havaSon = 0;
async function havaGetir() {
  if (Date.now() - havaSon < 10 * DK && havaDurum) return;
  const p = konum || { lat: 41.03, lng: 29.0 };
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat.toFixed(3)}&longitude=${p.lng.toFixed(3)}&current=temperature_2m,precipitation,weather_code&hourly=precipitation_probability,precipitation&forecast_hours=3&timezone=Europe%2FIstanbul`);
    const j = await r.json();
    havaSon = Date.now();
    const kod = j.current.weather_code;
    const simdiYagmur = j.current.precipitation > 0.1 || (kod >= 51 && kod <= 67) || (kod >= 80 && kod <= 99);
    const kar = (kod >= 71 && kod <= 77) || kod === 85 || kod === 86;
    const olas = (j.hourly.precipitation_probability || [])[1] || 0;
    const geliyor = !simdiYagmur && (olas >= 60 || ((j.hourly.precipitation || [])[1] || 0) > 0.3);
    havaDurum = { yagmur: simdiYagmur || kar, geliyor };
    const ikon = kar ? '❄' : simdiYagmur ? '🌧' : kod <= 1 ? '☀' : kod <= 3 ? '⛅' : '☁';
    $('#havaChip').textContent = `${ikon} ${Math.round(j.current.temperature_2m)}°` + (geliyor ? ' · yağmur geliyor' : '');
    $('#havaChip').classList.toggle('uyari', geliyor || simdiYagmur || kar);
    const blok = Math.floor(Date.now() / (3 * SAAT));
    if (geliyor) bildir('Yağmur geliyor', `1 saat içinde yağış bekleniyor (%${olas}). Talep artacak.`, 'yagmur' + blok);
    else if (simdiYagmur || kar) bildir(kar ? 'Kar yağıyor' : 'Yağmur başladı', 'Müşteri talebi artar. İskele ve metro çıkışlarına bak.', 'yagmur' + blok);
    oneriCiz();
  } catch (e) { $('#havaChip').textContent = 'Hava yok'; }
}

// ---------- Vardiya, sefer, mola ----------
function vardiyaBaslat() {
  const v = { id: id(), bas: Date.now(), son: null, molalar: [], kmBos: 0, kmDolu: 0 };
  S.vardiyalar.push(v); S.aktifVardiya = v.id;
  kaydet(true); ekranKilidi(); bildir('Vardiya başladı', `Hedef ${tl(S.ayar.hedef)}. İyi kazançlar!`);
  ciz();
}
function vardiyaBitir() {
  const v = vardiya(); if (!v) return;
  if (acikSefer()) { toast('Önce açık seferi bitir'); return false; }
  if (molada(v)) v.molalar[v.molalar.length - 1].s = Date.now();
  v.son = Date.now(); S.aktifVardiya = null;
  kaydet(true); ekranKilidiBirak();
  const b = brut(seferlerVardiya(v));
  bildir('Vardiya bitti', `${sure(v.son - v.bas)} çalıştın, brüt ${tl(b)}.`);
  ciz();
}
function seferlerVardiya(v) { return S.seferler.filter(s => s.s && s.b >= v.bas && (!v.son || s.b <= v.son)); }
const brut = l => l.reduce((t, s) => t + (s.ucret || 0), 0);
function yolcuBindi() {
  if (!vardiya()) { if (R.devirModu) { toast('Önce aracı teslim al'); kanca('devir', 'al'); return; } vardiyaBaslat(); }
  const v = vardiya();
  if (molada(v)) v.molalar[v.molalar.length - 1].s = Date.now();
  const s = { id: id(), b: Date.now(), s: null, km: 0, pLat: konum ? konum.lat : null, pLng: konum ? konum.lng : null };
  beklemeKaydet(s);
  S.seferler.push(s); S.acikSefer = s.id; kaydet(true);
  toast('Müşteri bindi ' + hhmm(s.b)); ciz();
}
function seferBitir(ucret, odeme) {
  let s = acikSefer();
  if (!s) { // binişi kaydetmeden doğrudan ücret girilirse
    if (!vardiya() && !R.devirModu) vardiyaBaslat();
    s = { id: id(), b: Date.now(), km: 0, pLat: konum ? konum.lat : null, pLng: konum ? konum.lng : null };
    S.seferler.push(s);
  }
  s.s = Date.now(); s.ucret = ucret; s.odeme = odeme;
  s.dLat = konum ? konum.lat : null; s.dLng = konum ? konum.lng : null;
  S.acikSefer = null; kaydet(true);
  kanca('sefer', s);
  toast(`${tl(ucret)} ${odeme} kaydedildi`); konus(`${Math.round(ucret)} lira kaydedildi`);
  hedefKontrol(); ciz();
}
function molaDegistir(baslat) {
  let v = vardiya();
  if (!v) { toast('Önce vardiyayı başlat'); return; }
  const m = molada(v);
  if (baslat === undefined) baslat = !m;
  if (baslat && !m) { v.molalar.push({ b: Date.now(), s: null }); bildir('Mola başladı', `${S.ayar.molaSure} dakika sonra hatırlatacağım.`); }
  else if (!baslat && m) { v.molalar[v.molalar.length - 1].s = Date.now(); toast('Mola bitti, kolay gelsin'); konus('Mola bitti'); }
  kaydet(true); ciz();
}
function sonMoladanBeri(v) {
  const bitmis = v.molalar.filter(m => m.s);
  return Date.now() - (bitmis.length ? bitmis[bitmis.length - 1].s : v.bas);
}
$('#btnYolcu').onclick = () => { if (acikSefer()) ucretAc(); else yolcuBindi(); };
$('#btnMola').onclick = () => molaDegistir();
$('#btnVardiya').onclick = () => { if (R.devirModu) kanca('devir', vardiya() ? 'et' : 'al'); else vardiya() ? vardiyaBitir() : vardiyaBaslat(); };
$('#vardiyaChip').onclick = () => gorunum('vardiya');
function ucretAc() { $('#ucretInput').value = ''; $('#ucretDlg').showModal(); setTimeout(() => $('#ucretInput').focus(), 50); }
$('#ucretDlg').addEventListener('close', () => {
  const r = $('#ucretDlg').returnValue, u = parseFloat($('#ucretInput').value);
  if (!r || r === 'iptal') return;
  if (!(u > 0)) { toast('Ücret girmedin, sefer açık kaldı'); return; }
  seferBitir(u, r);
});

// ---------- Ekran açık tutma ----------
let kilit = null;
async function ekranKilidi() {
  if (!S.ayar.ekranAcik || !vardiya() || !('wakeLock' in navigator) || kilit) return;
  try { kilit = await navigator.wakeLock.request('screen'); kilit.addEventListener('release', () => kilit = null); } catch (e) {}
}
function ekranKilidiBirak() { if (kilit) { kilit.release(); kilit = null; } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { ekranKilidi(); kontrol(); havaGetir(); } });

// ---------- Hatırlatmalar ----------
function hedefKontrol() {
  const v = vardiya(); if (!v) return;
  const b = brut(seferlerVardiya(v)), h = S.ayar.hedef;
  if (h > 0 && b >= h) bildir('Hedefe ulaştın!', `Bu vardiya ${tl(b)} kazandın.`, 'hedef' + v.id);
  else if (h > 0 && b >= h / 2) bildir('Hedefin yarısı tamam', `${tl(b)} / ${tl(h)}`, 'yari' + v.id);
}
function kontrol() {
  const t = Date.now(), v = vardiya();
  temaUygula();
  if (v) {
    const m = molada(v);
    if (m) {
      const gecen = t - v.molalar[v.molalar.length - 1].b;
      if (gecen >= S.ayar.molaSure * DK) bildir('Mola süren doldu', `${Math.round(gecen / DK)} dakikadır moladasın.`, 'molabitti' + v.molalar.length + v.id);
    } else if (!acikSefer()) {
      const aralik = S.ayar.molaAralik * SAAT, gecen = sonMoladanBeri(v);
      if (gecen >= aralik) {
        const blok = Math.floor((gecen - aralik) / (30 * DK));
        bildir('Mola zamanı', `${sure(gecen)}dır aralıksız çalışıyorsun. ${S.ayar.molaSure} dakika dinlen.`, 'mola' + v.id + '-' + v.molalar.length + '-' + blok);
      }
    }
    if (!m && !acikSefer() && S.ayar.bosUyari !== false) {
      const bosBas = bostaBaslangic(v), bosDk = (+S.ayar.bosDk || 20) * DK;
      if (t - bosBas >= bosDk) {
        const o = oneriler()[0];
        if (o) bildir(`${Math.round((t - bosBas) / DK)} dakikadır boştasın`, `En iyi seçenek: ${o.n.ad}${o.km != null ? ', yaklaşık ' + o.yolMesafe.toFixed(1) + ' km' : ''}, saatte yaklaşık ${tl(o.saatlik)}.`, 'bos' + bosBas + '-' + Math.floor((t - bosBas - bosDk) / (30 * DK)));
      }
    }
    const calisilan = t - v.bas, top = S.ayar.vardiyaSaat * SAAT;
    const b = brut(seferlerVardiya(v));
    if (calisilan >= top / 2 && S.ayar.hedef > 0 && b < S.ayar.hedef * 0.4) {
      const o = oneriler()[0];
      bildir('Hedefin gerisindesin', `Vardiyanın yarısı geçti, ${tl(b)} oldu.${o ? ' Öneri: ' + o.n.ad : ''}`, 'geri' + v.id);
    }
    if (calisilan >= top) bildir('Vardiya süren doldu', `${S.ayar.vardiyaSaat} saat oldu. Brüt ${tl(b)}.`, 'son' + v.id);
    if (calisilan >= top - 30 * DK && calisilan < top) bildir('Vardiyanın son yarım saati', 'Dönüş yönüne iş almayı düşün.', 'son30' + v.id);
  }
  for (const e of S.etkinlikler) {
    const bitis = new Date(e.tarih + 'T' + e.saat).getTime();
    if (t >= bitis - 30 * DK && t < bitis) bildir('Etkinlik bitiyor', `${e.ad || 'Etkinlik'} (${e.mekan}) ${hhmm(bitis)}'de bitiyor.`, 'etk' + e.id);
  }
  // eski bildirim anahtarlarını temizle
  for (const k in S.bildirildi) if (t - S.bildirildi[k] > 2 * 24 * SAAT) delete S.bildirildi[k];
  if (havaSon && t - havaSon > 15 * DK) havaGetir();
  ciz();
}
setInterval(kontrol, 20000);


// ---------- Bekleme öğrenme ve boşta kalma ----------
function enYakinNokta(lat, lng, sinir) {
  let en = null, ed = sinir;
  for (const n of [...NOKTALAR, ...S.ozel]) { const d = mesafe(lat, lng, n.lat, n.lng); if (d < ed) { ed = d; en = n; } }
  return en;
}
function beklemeTakip(lat, lng) {
  const v = vardiya();
  if (!v || molada(v) || acikSefer()) return;
  const n = enYakinNokta(lat, lng, 300);
  if (n) {
    const k = n.id || n.ad;
    if (!S.bekliyor || S.bekliyor.id !== k) { S.bekliyor = { id: k, t: Date.now(), lat: n.lat, lng: n.lng }; kaydet(); }
  } else if (S.bekliyor && mesafe(lat, lng, S.bekliyor.lat, S.bekliyor.lng) > 800) { delete S.bekliyor; kaydet(); }
}
function beklemeKaydet(s) {
  const b = S.bekliyor;
  if (b && s.pLat && mesafe(s.pLat, s.pLng, b.lat, b.lng) < 1000 && Date.now() - b.t < 3 * SAAT) {
    const dk = Math.max(1, Math.round((Date.now() - b.t) / DK));
    (S.bekleme[b.id] = S.bekleme[b.id] || []).push(dk);
    if (S.bekleme[b.id].length > 20) S.bekleme[b.id].shift();
  }
  delete S.bekliyor;
}
function bostaBaslangic(v) {
  let t = v.bas;
  for (const s of S.seferler) if (s.s && s.s > t && s.b >= v.bas) t = s.s;
  for (const m of v.molalar) if (m.s && m.s > t) t = m.s;
  return t;
}
function teslimNoktasiYaz() {
  const e = $('#teslimYazi'); if (!e) return;
  e.textContent = S.ayar.teslimLat ? `Kayıtlı (${S.ayar.teslimLat.toFixed(4)}, ${S.ayar.teslimLng.toFixed(4)}). Vardiyanın son saatinde bu yöne doğru işler öne çıkar.` : 'Kayıtlı değil. Aracı teslim alınca otomatik kaydedilir ya da aşağıdan şimdi kaydedebilirsin.';
}
function teslimNoktasiAyarla(lat, lng, sessiz) {
  S.ayar.teslimLat = lat; S.ayar.teslimLng = lng; kaydet(true); teslimNoktasiYaz();
  if (!sessiz) toast('Teslim noktası kaydedildi');
}

// ---------- Ses ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const BIRLER = { bir: 1, iki: 2, 'üç': 3, 'dört': 4, 'beş': 5, 'altı': 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10, yirmi: 20, otuz: 30, 'kırk': 40, elli: 50, 'altmış': 60, 'yetmiş': 70, seksen: 80, doksan: 90 };
function sayiBul(m) {
  const r = m.match(/\d[\d.,]*/);
  if (r) { let s = r[0]; if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); return parseFloat(s.replace(',', '.')); }
  let top = 0, cur = 0, bulundu = false;
  for (const w of m.split(/\s+/)) {
    if (BIRLER[w] != null) { cur += BIRLER[w]; bulundu = true; }
    else if (w === 'yüz') { cur = (cur || 1) * 100; bulundu = true; }
    else if (w === 'bin') { top += (cur || 1) * 1000; cur = 0; bulundu = true; }
  }
  return bulundu ? top + cur : null;
}
function komut(m) {
  m = m.toLocaleLowerCase('tr-TR');
  const sayi = sayiBul(m);
  const gider = m.match(/yakıt|benzin|mazot|motorin|lpg|hgs|yemek|köprü|otoyol|yıkama|bakım|kira/);
  if (/mola.*(bit|son)|moladan|devam/.test(m)) return molaDegistir(false);
  if (/mola/.test(m)) return molaDegistir(true);
  if (gider && sayi) {
    const g = gider[0];
    const tur = /yakıt|benzin|mazot|motorin|lpg/.test(g) ? 'Yakıt' : g === 'yemek' ? 'Yemek' : /köprü|otoyol/.test(g) ? 'Köprü / otoyol' : g === 'yıkama' ? 'Yıkama' : g === 'hgs' ? 'HGS' : g === 'bakım' ? 'Diğer' : 'Kira';
    const yeni = { id: T.uuid(), t: Date.now(), tur, tutar: sayi, not: 'sesle' }; S.giderler.push(yeni); kaydet(true); kanca('gider', yeni, null);
    toast(`${tur} ${tl(sayi)} gider kaydedildi`); konus(`${tur} ${Math.round(sayi)} lira gider kaydedildi`); return ciz();
  }
  if (sayi) {
    const odeme = /kart|kredi|pos/.test(m) ? 'Kart' : /uygulama|bitaksi|uber|yandex|app/.test(m) ? 'Uygulama' : 'Nakit';
    return seferBitir(sayi, odeme);
  }
  if (/bindi|aldım|yolcu|müşteri/.test(m)) return acikSefer() ? toast('Zaten açık sefer var') : yolcuBindi();
  if (/vardiya.*(bit|kapat)|teslim et/.test(m)) return R.devirModu ? kanca('devir', 'et') : vardiyaBitir();
  if (/vardiya|teslim al/.test(m)) return vardiya() ? toast('Vardiya zaten açık') : R.devirModu ? kanca('devir', 'al') : vardiyaBaslat();
  toast('Anlaşılmadı: "' + m + '"'); konus('Anlaşılmadı');
}
$('#btnSes').onclick = () => {
  if (!SR) { toast('Bu tarayıcı sesli komutu desteklemiyor. Chrome kullan.'); return; }
  const r = new SR(); r.lang = 'tr-TR'; r.interimResults = false; r.maxAlternatives = 1;
  const b = $('#btnSes'); b.classList.add('dinliyor'); b.innerHTML = (window.ikon ? ikon('mikrofon') : '') + '<span>Dinliyorum…</span>';
  r.onresult = e => komut(e.results[0][0].transcript);
  r.onerror = e => toast(e.error === 'not-allowed' ? 'Mikrofon izni gerekli' : 'Ses alınamadı, tekrar dene');
  r.onend = () => { b.classList.remove('dinliyor'); b.innerHTML = (window.ikon ? ikon('mikrofon') : '') + '<span>Sesle</span>'; };
  try { r.start(); } catch (e) { r.onend(); }
};

// ---------- Dönem hesapları ----------
let donem = 'gun';
function donemAraligi(d) {
  const simdi = new Date();
  if (d === 'gun') {
    const v = vardiya() || S.vardiyalar[S.vardiyalar.length - 1];
    if (v && Date.now() - v.bas < 16 * SAAT) return [v.bas, Date.now() + 1];
    const b = new Date(simdi); b.setHours(0, 0, 0, 0); return [b.getTime(), Date.now() + 1];
  }
  if (d === 'hafta') { const b = new Date(simdi); b.setHours(0, 0, 0, 0); b.setDate(b.getDate() - (b.getDay() + 6) % 7); return [b.getTime(), Date.now() + 1]; }
  const b = new Date(simdi.getFullYear(), simdi.getMonth(), 1); return [b.getTime(), Date.now() + 1];
}
function donemOzet(d) {
  const [a, z] = donemAraligi(d);
  const seferler = S.seferler.filter(s => s.s && s.s >= a && s.s < z);
  const vardiyalar = S.vardiyalar.filter(v => v.bas >= a - 1 && v.bas < z);
  const b = brut(seferler);
  const giderler = S.giderler.filter(g => g.t >= a && g.t < z);
  const kalemler = {};
  for (const g of giderler) kalemler[g.tur] = (kalemler[g.tur] || 0) + g.tutar;
  if (S.ayar.kiraTip === 'gunluk' && S.ayar.kiraTutar > 0 && vardiyalar.length) kalemler['Kira (otomatik)'] = vardiyalar.length * S.ayar.kiraTutar;
  if (S.ayar.kiraTip === 'yuzde' && S.ayar.kiraTutar > 0 && b) kalemler[`Kira (%${S.ayar.kiraTutar})`] = b * S.ayar.kiraTutar / 100;
  const gider = Object.values(kalemler).reduce((t, x) => t + x, 0);
  let calisma = 0, bos = 0, dolu = 0;
  for (const v of vardiyalar) {
    const son = v.son || Date.now();
    const molaTop = v.molalar.reduce((t, m) => t + ((m.s || Date.now()) - m.b), 0);
    calisma += son - v.bas - molaTop; bos += v.kmBos; dolu += v.kmDolu;
  }
  return { seferler, giderler, kalemler, b, gider, net: b - gider, calisma, bos, dolu };
}

// ---------- Çizim ----------
let aktifGorunum = 'harita';
function gorunum(v) {
  aktifGorunum = v;
  $$('.gorunum').forEach(s => s.classList.toggle('aktif', s.id === 'v-' + v));
  $$('#alt button').forEach(b => b.classList.toggle('secili', b.dataset.v === v));
  if (v === 'harita') setTimeout(() => harita.invalidateSize(), 50);
  ciz();
}
$$('#alt button').forEach(b => b.onclick = () => gorunum(b.dataset.v));

function ciz() {
  const v = vardiya(), t = Date.now(), m = molada(v), s = acikSefer();
  // üst şerit
  const chip = $('#vardiyaChip');
  chip.classList.toggle('uyari', !!m);
  chip.textContent = !v ? 'Vardiya kapalı' : m ? `MOLA ${sure(t - v.molalar[v.molalar.length - 1].b)}` : s ? `Müşteri var · ${sure(t - s.b)}` : `⏱ ${sure(t - v.bas)}`;
  const gun = donemOzet('gun');
  $('#hedefChip').textContent = `${tl(gun.b)} / ${tl(S.ayar.hedef)}`;
  // vardiya ekranı
  if (aktifGorunum === 'vardiya') {
    $('#vSure').textContent = v ? `${sure(t - v.bas)} / ${S.ayar.vardiyaSaat} sa` : 'Kapalı';
    const vb = v ? brut(seferlerVardiya(v)) : gun.b;
    $('#vBrut').textContent = tl(vb);
    const oran = Math.min(1, S.ayar.hedef ? vb / S.ayar.hedef : 0), cevre = 2 * Math.PI * 52;
    const h = $('#vHalka'); if (h) { h.style.strokeDasharray = cevre; h.style.strokeDashoffset = cevre * (1 - oran); h.classList.toggle('tamam', oran >= 1); }
    $('#vHedefYazi').textContent = S.ayar.hedef ? (S.ayar.hedef > vb ? `hedefe ${tl(S.ayar.hedef - vb)}` : 'hedef tamam ✓') : '';
    const ls = v ? seferlerVardiya(v) : gun.seferler;
    $('#vSefer').textContent = ls.length;
    $('#vKm').textContent = v ? `${(v.kmDolu / 1000).toFixed(0)} / ${(v.kmBos / 1000).toFixed(0)}` : '—';
    $('#vMola').textContent = v ? (m ? 'molada' : sure(sonMoladanBeri(v))) : '—';
    const ik = (n, y) => (window.ikon ? ikon(n) : '') + `<span>${y}</span>`;
    const by = $('#btnYolcu');
    by.innerHTML = s ? ik('onay', `Müşteri indi <small>${sure(t - s.b)}</small>`) : ik('yolcu', 'Müşteri bindi');
    by.classList.toggle('dolu', !!s); by.classList.toggle('sari', !s);
    const bm = $('#btnMola');
    bm.innerHTML = ik('kahve', m ? 'Molayı bitir' : 'Mola'); bm.classList.toggle('aktifMola', !!m);
    if (!$('#btnSes').classList.contains('dinliyor')) $('#btnSes').innerHTML = ik('mikrofon', 'Sesle');
    $('#btnVardiya').innerHTML = ik('anahtar2', R.devirModu ? (v ? 'Aracı teslim et' : 'Aracı teslim al') : (v ? 'Vardiyayı bitir' : 'Vardiya başlat'));
    $('#seferListe').innerHTML = ls.slice().reverse().map(x => `<li><div><strong>${tl(x.ucret)}</strong> · ${esc(x.odeme || '')}<small>${hhmm(x.b)}–${hhmm(x.s)} · ${((x.km || 0) / 1000).toFixed(1)} km · ${esc(bolgeAdi(x))}</small></div><button class="sil" data-silsefer="${x.id}" aria-label="Sil">✕</button></li>`).join('') || '<li class="ipucu">Henüz sefer yok.</li>';
  }
  if (aktifGorunum === 'kazanc') kazancCiz();
}
$('#seferListe').addEventListener('click', e => {
  const b = e.target.closest('[data-silsefer]'); if (!b) return;
  if (!confirm('Bu sefer silinsin mi?')) return;
  kanca('seferSil', b.dataset.silsefer);
  S.seferler = S.seferler.filter(s => s.id !== b.dataset.silsefer); kaydet(true); ciz();
});
function bolgeAdi(s) {
  if (!s.pLat) return 'konum yok';
  let en = null, ed = 2000;
  for (const n of [...NOKTALAR, ...S.ozel]) { const d = mesafe(s.pLat, s.pLng, n.lat, n.lng); if (d < ed) { ed = d; en = n; } }
  return en ? en.ad : 'Diğer';
}
function barlar(veri, el) {
  const max = Math.max(1, ...veri.map(x => x.v));
  el.innerHTML = veri.map(x => `<div class="bar"><span>${esc(x.e)}</span><div><i style="width:${(x.v / max * 100).toFixed(1)}%"></i></div><span>${esc(x.y)}</span></div>`).join('') || '<p class="ipucu">Birkaç vardiya sefer kaydettikten sonra burası dolacak.</p>';
}
function kazancCiz() {
  const o = donemOzet(donem);
  $('#kNet').textContent = tl(o.net); $('#kNet').classList.toggle('negatif', o.net < 0);
  const saat = o.calisma / SAAT;
  $('#kSaat').textContent = saat > 0.2 ? `saat başı net ${tl(o.net / saat)} · ${saat.toFixed(1)} saat çalışma` : 'saat başı —';
  $('#kBrut').textContent = tl(o.b);
  $('#kGider').textContent = tl(o.gider);
  $('#kGiderDetay').innerHTML = Object.entries(o.kalemler).map(([k, x]) => `<div class="satir"><span>${esc(k)}</span><span>${tl(x)}</span></div>`).join('');
  $('#kSefer').textContent = `${o.seferler.length} sefer · ort. ${o.seferler.length ? tl(o.b / o.seferler.length) : '—'}`;
  const top = o.bos + o.dolu;
  $('#kBos').textContent = top > 0 ? `%${Math.round(o.bos / top * 100)} (${(o.bos / 1000).toFixed(0)} / ${(top / 1000).toFixed(0)} km)` : '—';
  $('#giderListe').innerHTML = o.giderler.slice().reverse().map(g => `<li><div><strong>${esc(g.tur)}</strong> ${tl(g.tutar)}<small>${gunAdi(g.t)} ${hhmm(g.t)}${g.not ? ' · ' + esc(g.not) : ''}</small></div><button class="sil" data-silgider="${g.id}" aria-label="Sil">✕</button></li>`).join('');
  // en iyi saatler (tüm geçmiş)
  const gunler = new Set(), saatTop = Array(24).fill(0);
  for (const s of S.seferler) if (s.s && s.ucret) { const d = new Date(s.b); gunler.add(yerelTarih(d)); saatTop[d.getHours()] += s.ucret; }
  const gs = Math.max(1, gunler.size);
  const sv = saatTop.map((x, h) => ({ e: String(h).padStart(2, '0') + ':00', v: x / gs, y: tl(x / gs) })).filter(x => x.v > 0);
  barlar(sv, $('#saatGrafik'));
  const bol = {};
  for (const s of S.seferler) if (s.s && s.ucret) { const a = bolgeAdi(s); bol[a] = bol[a] || { t: 0, n: 0 }; bol[a].t += s.ucret; bol[a].n++; }
  const bv = Object.entries(bol).map(([k, x]) => ({ e: '', v: x.t, y: tl(x.t), k, n: x.n })).sort((a, b) => b.v - a.v).slice(0, 8);
  $('#bolgeGrafik').innerHTML = bv.map(x => `<div class="satir kucuk" style="color:var(--ink)"><span>${esc(x.k)}</span><span>${x.n} sefer · ${tl(x.v)}</span></div>`).join('') || '<p class="ipucu">Henüz veri yok.</p>';
}
$('#giderListe').addEventListener('click', e => {
  const b = e.target.closest('[data-silgider]'); if (!b) return;
  kanca('giderSil', b.dataset.silgider);
  S.giderler = S.giderler.filter(g => g.id !== b.dataset.silgider); kaydet(true); ciz();
});
$('#donemSec').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  donem = b.dataset.d; $$('#donemSec button').forEach(x => x.classList.toggle('secili', x === b)); ciz();
});
let giderTur = GIDER_TURLERI[0];
$('#giderTur').innerHTML = GIDER_TURLERI.map(g => `<button type="button" data-g="${esc(g)}" class="${g === giderTur ? 'secili' : ''}">${esc(g)}</button>`).join('');
$('#giderTur').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  giderTur = b.dataset.g; $$('#giderTur button').forEach(x => x.classList.toggle('secili', x === b));
});
$('#giderForm').addEventListener('submit', e => {
  e.preventDefault();
  const tutar = parseFloat($('#giderTutar').value); if (!(tutar > 0)) return;
  const g = { id: T.uuid(), t: Date.now(), tur: giderTur, tutar, not: $('#giderNot').value.trim() };
  S.giderler.push(g);
  kanca('gider', g, $('#giderFis').files[0] || null);
  $('#giderTutar').value = ''; $('#giderNot').value = ''; $('#giderFis').value = ''; $('#giderFisOn').innerHTML = '';
  kaydet(true); toast('Gider kaydedildi'); ciz();
});

// ---------- Etkinlikler ----------
$('#eMekan').innerHTML = MEKANLAR.map(m => `<option>${esc(m.ad)}</option>`).join('');
$('#eTarih').value = yerelTarih(new Date());
function etkinlikCiz() {
  const t = Date.now();
  S.etkinlikler = S.etkinlikler.filter(e => new Date(e.tarih + 'T' + e.saat).getTime() > t - 24 * SAAT);
  const l = S.etkinlikler.slice().sort((a, b) => (a.tarih + a.saat).localeCompare(b.tarih + b.saat));
  $('#etkinlikListe').innerHTML = l.map(e => `<li><div><strong>${esc(e.ad || 'Etkinlik')}</strong><small>${esc(e.mekan)} · ${gunAdi(new Date(e.tarih + 'T' + e.saat))} bitiş ${esc(e.saat)}</small></div><button class="sil" data-siletk="${e.id}" aria-label="Sil">✕</button></li>`).join('') || '<li class="ipucu">Yaklaşan etkinlik yok. Maç ya da konser bitiş saatini ekle, 30 dakika önce hatırlatayım.</li>';
}
$('#etkinlikForm').addEventListener('submit', e => {
  e.preventDefault();
  S.etkinlikler.push({ id: id(), mekan: $('#eMekan').value, ad: $('#eAd').value.trim(), tarih: $('#eTarih').value, saat: $('#eSaat').value });
  $('#eAd').value = ''; kaydet(true); etkinlikCiz(); oneriCiz(); toast('Etkinlik eklendi');
});
$('#etkinlikListe').addEventListener('click', e => {
  const b = e.target.closest('[data-siletk]'); if (!b) return;
  S.etkinlikler = S.etkinlikler.filter(x => x.id !== b.dataset.siletk); kaydet(true); etkinlikCiz(); oneriCiz();
});

// ---------- Ayarlar ----------
const af = $('#ayarForm');
function ayarDoldur() {
  for (const [k, v] of Object.entries(S.ayar)) {
    const el = af.elements[k]; if (!el) continue;
    if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
  }
}
af.addEventListener('submit', e => {
  e.preventDefault();
  for (const k of Object.keys(VARSAYILAN_AYAR)) {
    const el = af.elements[k]; if (!el) continue;
    S.ayar[k] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (parseFloat(el.value) || 0) : el.value;
  }
  if (S.ayar.molaAralik <= 0) S.ayar.molaAralik = 2;
  if (S.ayar.vardiyaBas && S.ayar.vardiyaBit && S.ayar.vardiyaBas !== S.ayar.vardiyaBit) { S.ayar.vardiyaSaat = T.vardiyaSure(S.ayar.vardiyaBas, S.ayar.vardiyaBit); S.ayar.vardiyaTip = T.vardiyaTipi(S.ayar.vardiyaBas); }
  if (!(S.ayar.vardiyaSaat > 0)) S.ayar.vardiyaSaat = 12;
  kaydet(true); temaUygula(); ekranKilidi(); toast('Ayarlar kaydedildi'); ciz();
  kanca('ayar', S.ayar);
});
$('#btnBildirim').onclick = async () => {
  if (!('Notification' in window)) { toast('Bu tarayıcı bildirim desteklemiyor'); return; }
  const r = await Notification.requestPermission();
  if (r === 'granted') bildir('Bildirimler açık', 'Mola, hedef ve yağmur uyarılarını buradan alacaksın.');
  else toast('İzin verilmedi. Chrome ayarlarından açabilirsin.');
};

// ---------- Yedek ----------
function indir(ad, icerik, tip) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([icerik], { type: tip }));
  a.download = ad; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
$('#btnYedekAl').onclick = () => indir(`taksi-yedek-${yerelTarih(new Date())}.json`, JSON.stringify(S), 'application/json');
$('#yedekDosya').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    if (!j.seferler || !j.ayar) throw 0;
    if (!confirm(`Yedek yüklensin mi? ${j.seferler.length} sefer var. Şu anki veriler bununla değişecek.`)) return;
    S = j; kaydet(true); location.reload();
  } catch (x) { toast('Bu dosya geçerli bir yedek değil'); }
};
$('#btnCsv').onclick = () => {
  const satirlar = [['Tarih', 'Biniş', 'İniş', 'Ücret', 'Ödeme', 'Km', 'Bölge']];
  for (const s of S.seferler) if (s.s) satirlar.push([yerelTarih(new Date(s.b)), hhmm(s.b), hhmm(s.s), String(s.ucret).replace('.', ','), s.odeme || '', ((s.km || 0) / 1000).toFixed(1).replace('.', ','), bolgeAdi(s)]);
  const csv = '﻿' + satirlar.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  indir(`seferler-${yerelTarih(new Date())}.csv`, csv, 'text/csv');
};

// ---------- Başlat ----------
if (S.ayar.yaka) $('#yakaSec').value = S.ayar.yaka;
temaUygula(); ayarDoldur(); etkinlikCiz(); oneriCiz(); ciz(); teslimNoktasiYaz();
$('#btnTeslimKaydet').onclick = () => konum ? teslimNoktasiAyarla(konum.lat, konum.lng) : toast('Konum bekleniyor…');
$('#btnTeslimSil').onclick = () => { delete S.ayar.teslimLat; delete S.ayar.teslimLng; kaydet(true); teslimNoktasiYaz(); toast('Teslim noktası silindi'); };
setInterval(oneriCiz, 5 * DK);

// ---------- Dış bağlantı ----------
function kanca(ad, ...a) { try { const f = R.kancalar[ad]; if (f) return f(...a); } catch (e) { console.error(e); } }
let basladi = false;
Object.assign(R, {
  baslat() { if (basladi) { harita.invalidateSize(); return; } basladi = true; konumBaslat(); havaGetir(); ekranKilidi(); setTimeout(() => harita.invalidateSize(), 100); },
  vardiyaBaslat, vardiyaBitir, vardiya, acikSefer, gorunum, ciz, konum: () => konum, teslimNoktasiAyarla, oneriler,
  durum: () => S, kaydet,
  birlestir(seferler, giderler) {
    const sid = new Set(S.seferler.map(x => x.id)), gid = new Set(S.giderler.map(x => x.id));
    let n = 0;
    for (const x of seferler) if (!sid.has(x.id)) { S.seferler.push(x); n++; }
    for (const x of giderler) if (!gid.has(x.id)) { S.giderler.push(x); n++; }
    if (n) { kaydet(true); ciz(); }
    return n;
  },
});
}
