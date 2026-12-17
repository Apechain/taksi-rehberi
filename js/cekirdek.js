'use strict';
// Ortak çekirdek: Supabase, oturum, internetsiz kuyruk, fotoğraf, arayüz yardımcıları
window.T = (() => {
  const sb = supabase.createClient(AYAR.SUPABASE_URL, AYAR.SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tl = n => Math.round(+n || 0).toLocaleString('tr-TR') + ' ₺';
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
  const tarih = t => t ? new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
  const tarihSaat = t => t ? new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
  const bugunStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const gunKaldi = d => d ? Math.ceil((new Date(d + 'T00:00:00') - new Date(bugunStr() + 'T00:00:00')) / 864e5) : null;

  let toastZ;
  function toast(m) { const t = $('#toast'); if (!t) return; t.textContent = m; t.classList.add('goster'); clearTimeout(toastZ); toastZ = setTimeout(() => t.classList.remove('goster'), 3500); }
  function bildirim(baslik, metin) {
    toast(baslik + (metin ? ' — ' + metin : ''));
    if (navigator.vibrate) navigator.vibrate([250, 120, 250]);
    try {
      if ('Notification' in window && Notification.permission === 'granted' && navigator.serviceWorker) {
        navigator.serviceWorker.ready.then(r => r.showNotification(baslik, { body: metin || '', icon: 'icons/icon-192.png', tag: baslik + metin }));
      }
    } catch (e) {}
  }
  const hataMetni = e => { const m = (e && (e.message || e.error_description)) || String(e); return /ABONELIK_/.test(m) ? m.replace(/^.*?ABONELIK_[A-Z]+:\s*/, '') : m; };
  function hata(e) { const m = hataMetni(e); toast(/ABONELIK|abonelik/.test(m) ? m : 'Hata: ' + m); console.error(e); }

  // ---------- Oturum ----------
  const durum = { kullanici: null, profil: null };

  // ---------- IndexedDB (fotoğraf blobları ve kuyruk) ----------
  let dbP = null;
  function idb() {
    if (dbP) return dbP;
    dbP = new Promise((ok, red) => {
      const r = indexedDB.open('taksi-yonetim', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('fotolar'); r.result.createObjectStore('kuyruk', { keyPath: 'id' }); r.result.createObjectStore('onbellek'); };
      r.onsuccess = () => ok(r.result); r.onerror = () => red(r.error);
    });
    return dbP;
  }
  async function idbIs(depo, mod, f) {
    const db = await idb();
    return new Promise((ok, red) => {
      const tx = db.transaction(depo, mod); const s = tx.objectStore(depo);
      const r = f(s); tx.oncomplete = () => ok(r && r.result); tx.onerror = () => red(tx.error);
    });
  }
  const idbAl = (d, k) => idbIs(d, 'readonly', s => s.get(k));
  const idbKoy = (d, v, k) => idbIs(d, 'readwrite', s => k === undefined ? s.put(v) : s.put(v, k));
  const idbSil = (d, k) => idbIs(d, 'readwrite', s => s.delete(k));
  const idbHepsi = d => idbIs(d, 'readonly', s => s.getAll());

  // ---------- Fotoğraf ----------
  async function kucult(dosya, max = 1400, kalite = 0.72) {
    const img = await new Promise((ok, red) => { const i = new Image(); i.onload = () => ok(i); i.onerror = red; i.src = URL.createObjectURL(dosya); });
    const o = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * o); c.height = Math.round(img.height * o);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(img.src);
    return await new Promise(ok => c.toBlob(ok, 'image/jpeg', kalite));
  }
  // Fotoğrafı yerel depoya koyar, yolunu döner. Yükleme kuyrukla yapılır.
  async function fotoHazirla(dosya, klasor) {
    const blob = await kucult(dosya);
    const yol = `${klasor}/${uuid()}.jpg`;
    await idbKoy('fotolar', blob, yol);
    return yol;
  }
  const urlOnbellek = {};
  async function fotoUrl(yol) {
    if (!yol) return null;
    const yerel = await idbAl('fotolar', yol).catch(() => null);
    if (yerel) return URL.createObjectURL(yerel);
    const o = urlOnbellek[yol]; if (o && o.son > Date.now()) return o.url;
    const { data, error } = await sb.storage.from('fotolar').createSignedUrl(yol, 3600);
    if (error) return null;
    urlOnbellek[yol] = { url: data.signedUrl, son: Date.now() + 50 * 60000 };
    return data.signedUrl;
  }
  async function fotoBlob(yol) {
    const yerel = await idbAl('fotolar', yol).catch(() => null);
    if (yerel) return yerel;
    const { data, error } = await sb.storage.from('fotolar').download(yol);
    if (error) throw error; return data;
  }
  // Sayfadaki img[data-foto] öğelerini doldurur
  async function fotolariYukle(kok = document) {
    for (const img of kok.querySelectorAll('img[data-foto]:not([src])')) {
      fotoUrl(img.dataset.foto).then(u => { if (u) img.src = u; else img.alt = 'yüklenemedi'; });
    }
  }
  const fotoHtml = yollar => (yollar || []).filter(Boolean).map(y => `<img class="kucukFoto" data-foto="${esc(y)}" alt="fotoğraf" loading="lazy">`).join('');

  // ---------- İnternetsiz kuyruk ----------
  // islem: { id, tablo, tur: 'upsert'|'update'|'insert', veri, esit: {sutun: deger}, fotolar: [yol] }
  let calisiyor = false;
  const kuyrukDinleyici = [];
  async function kuyrugaEkle(islem) {
    islem.id = islem.id || uuid(); islem.zaman = Date.now();
    await idbKoy('kuyruk', islem);
    kuyrukBildir(); await isle();
  }
  async function kuyrukSayisi() { return (await idbHepsi('kuyruk')).length; }
  async function kuyrukBildir() { const n = await kuyrukSayisi(); kuyrukDinleyici.forEach(f => f(n)); }
  let aktif = null;
  function isle() {
    if (!navigator.onLine || !durum.kullanici) return Promise.resolve();
    if (aktif) return aktif.then(() => isle());
    aktif = isleIc().finally(() => { aktif = null; });
    return aktif;
  }
  async function isleIc() {
    calisiyor = true;
    try {
      const l = (await idbHepsi('kuyruk')).sort((a, b) => a.zaman - b.zaman);
      for (const is of l) {
        for (const yol of is.fotolar || []) {
          const blob = await idbAl('fotolar', yol);
          if (!blob) continue;
          const { error } = await sb.storage.from('fotolar').upload(yol, blob, { contentType: 'image/jpeg', upsert: true });
          if (error && !/exists/i.test(error.message)) throw error;
        }
        let q = sb.from(is.tablo);
        let r;
        if (is.tur === 'upsert') r = await q.upsert(is.veri);
        else if (is.tur === 'insert') r = await q.insert(is.veri);
        else if (is.tur === 'update') { q = q.update(is.veri); for (const [k, v] of Object.entries(is.esit)) q = q.eq(k, v); r = await q; }
        else if (is.tur === 'delete') { q = q.delete(); for (const [k, v] of Object.entries(is.esit)) q = q.eq(k, v); r = await q; }
        if (r.error) {
          // Ağ hatası değilse (yetki, doğrulama) kaydı atla ki kuyruk tıkanmasın
          if (r.error.code || r.status >= 400 && r.status < 500) { console.warn('Kuyruk kaydı reddedildi', is, r.error); toast(/ABONELIK_/.test(r.error.message) ? hataMetni(r.error) : 'Bir kayıt sunucuya kaydedilemedi: ' + r.error.message); }
          else throw r.error;
        }
        await idbSil('kuyruk', is.id);
        for (const yol of is.fotolar || []) await idbSil('fotolar', yol).catch(() => {});
        kuyrukBildir();
      }
    } catch (e) { console.warn('Kuyruk bekliyor', e); }
    finally { calisiyor = false; }
  }
  addEventListener('online', isle);
  setInterval(isle, 30000);

  // ---------- Okuma önbelleği (internetsizken son veriyi göster) ----------
  async function oku(anahtar, sorgu) {
    try {
      const { data, error } = await sorgu();
      if (error) throw error;
      idbKoy('onbellek', data, anahtar).catch(() => {});
      return data;
    } catch (e) {
      const o = await idbAl('onbellek', anahtar).catch(() => null);
      if (o) return o;
      throw e;
    }
  }

  // ---------- Form penceresi ----------
  // alanlar: [{ad, etiket, tur, secenekler:[[deger,yazi]], zorunlu, deger, ipucu, adim}]
  function form({ baslik, aciklama, alanlar, kaydet = 'Kaydet', ust = '' }) {
    return new Promise(cozum => {
      const d = document.createElement('dialog'); d.className = 'formDlg';
      d.innerHTML = `<form method="dialog"><h2>${esc(baslik)}</h2>${aciklama ? `<p class="ipucu">${esc(aciklama)}</p>` : ''}${ust}
        ${alanlar.map(a => alanHtml(a)).join('')}
        <div class="ikili"><button value="tamam" class="orta sari">${esc(kaydet)}</button><button value="iptal" class="orta cizgili" formnovalidate>Vazgeç</button></div></form>`;
      document.body.appendChild(d);
      fotolariYukle(d);
      d.querySelectorAll('input[type=file]').forEach(inp => inp.addEventListener('change', () => {
        const on = inp.closest('.fotoAlan').querySelector('.onizleme'); on.innerHTML = '';
        for (const f of inp.files) { const i = document.createElement('img'); i.className = 'kucukFoto'; i.src = URL.createObjectURL(f); on.appendChild(i); }
      }));
      d.addEventListener('close', () => {
        if (d.returnValue !== 'tamam') { d.remove(); return cozum(null); }
        const f = d.querySelector('form'); const v = {};
        for (const a of alanlar) {
          const el = f.elements[a.ad]; if (!el) continue;
          if (a.tur === 'foto' || a.tur === 'fotolar') v[a.ad] = [...el.files];
          else if (a.tur === 'onay') v[a.ad] = el.checked;
          else if (a.tur === 'sayi') v[a.ad] = el.value === '' ? null : parseFloat(el.value);
          else if (a.tur === 'cokluonay') v[a.ad] = Object.fromEntries([...d.querySelectorAll(`[data-grup="${a.ad}"]`)].map(x => [x.value, x.checked]));
          else v[a.ad] = el.value.trim();
        }
        d.remove(); cozum(v);
      });
      d.showModal();
    });
  }
  function alanHtml(a) {
    const z = a.zorunlu ? ' required' : '', dg = a.deger ?? '';
    const et = `<span>${esc(a.etiket)}</span>`;
    switch (a.tur) {
      case 'secim': return `<label>${et}<select name="${a.ad}"${z}>${a.secenekler.map(([d, y]) => `<option value="${esc(d)}"${String(d) === String(dg) ? ' selected' : ''}>${esc(y)}</option>`).join('')}</select></label>`;
      case 'yazi': return `<label>${et}<textarea name="${a.ad}" rows="3"${z}>${esc(dg)}</textarea></label>`;
      case 'sayi': return `<label>${et}<input name="${a.ad}" type="number" inputmode="decimal" step="${a.adim || 'any'}" value="${esc(dg)}"${z}></label>`;
      case 'tarih': return `<label>${et}<input name="${a.ad}" type="date" value="${esc(dg)}"${z}></label>`;
      case 'saat': return `<label>${et}<input name="${a.ad}" type="time" value="${esc(dg)}"${z}></label>`;
      case 'zaman': return `<label>${et}<input name="${a.ad}" type="datetime-local" value="${esc(dg)}"${z}></label>`;
      case 'onay': return `<label class="tik"><input name="${a.ad}" type="checkbox"${dg ? ' checked' : ''}> ${esc(a.etiket)}</label>`;
      case 'cokluonay': return `<fieldset class="kontrol"><legend>${esc(a.etiket)}</legend>${a.secenekler.map(([d, y]) => `<label class="tik"><input type="checkbox" data-grup="${a.ad}" value="${esc(d)}"${a.deger && a.deger[d] ? ' checked' : ''}> ${esc(y)}</label>`).join('')}<input type="hidden" name="${a.ad}"></fieldset>`;
      case 'yakit': return `<label>${et}<select name="${a.ad}"${z}>${[[0, 'Boş'], [25, '¼'], [50, '½'], [75, '¾'], [100, 'Dolu']].map(([d, y]) => `<option value="${d}"${String(d) === String(dg) ? ' selected' : ''}>${y}</option>`).join('')}</select></label>`;
      case 'foto': case 'fotolar': return `<div class="fotoAlan"><label>${et}<span class="fotoBtn">${window.ikon ? ikon('kamera') : ''}<span>Fotoğraf ${a.tur === 'fotolar' ? 'ekle' : 'çek'}</span></span><input name="${a.ad}" type="file" accept="image/*" capture="environment"${a.tur === 'fotolar' ? ' multiple' : ''}${z} hidden></label><div class="onizleme"></div>${a.ipucu ? `<p class="ipucu">${esc(a.ipucu)}</p>` : ''}</div>`;
      case 'bilgi': return `<div class="bilgiKutu">${a.html}</div>`;
      default: return `<label>${et}<input name="${a.ad}" type="${a.tur === 'eposta' ? 'email' : a.tur === 'sifre' ? 'password' : 'text'}" value="${esc(dg)}"${z}${a.tur === 'sifre' ? ' minlength="6"' : ''}></label>`;
    }
  }
  function onayla(soru, evet = 'Evet') {
    return form({ baslik: soru, alanlar: [], kaydet: evet }).then(v => !!v);
  }

  // ---------- İndirme ----------
  function indir(ad, icerik, tip) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(icerik instanceof Blob ? icerik : new Blob([icerik], { type: tip }));
    a.download = ad; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 8000);
  }
  function csv(satirlar) { return '\ufeff' + satirlar.map(r => r.map(x => `"${String(x ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n'); }
  const sayiTr = n => n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ',');
  // Muhasebe paketi: CSV + fiş fotoğrafları ZIP
  async function muhasebePaketi(ad, satirlar, fisler) {
    const zip = new JSZip();
    zip.file(ad + '.csv', csv(satirlar));
    let n = 0;
    for (const f of fisler) {
      try { zip.file('fisler/' + f.ad, await fotoBlob(f.yol)); n++; } catch (e) { console.warn('fiş indirilemedi', f); }
    }
    toast(`${n} fiş fotoğrafı paketleniyor…`);
    indir(ad + '.zip', await zip.generateAsync({ type: 'blob' }));
  }

  // Vardiya saatleri: 'HH:MM' ya da 'HH:MM:SS'
  const saatKisa = s => s ? String(s).slice(0, 5) : '';
  const dakika = s => { const [h, m] = saatKisa(s).split(':').map(Number); return h * 60 + (m || 0); };
  const vardiyaSure = (bas, bit) => { let f = dakika(bit) - dakika(bas); if (f <= 0) f += 1440; return Math.round(f / 6) / 10; };
  const vardiyaTipi = bas => { const d = dakika(bas); return d >= 300 && d < 1020 ? 'gunduz' : 'gece'; };
  const vardiyaYazi = (bas, bit) => bas ? `${vardiyaTipi(bas) === 'gece' ? '☾' : '☀'} ${saatKisa(bas)}–${saatKisa(bit)}` : '';

  return { hataMetni, saatKisa, vardiyaSure, vardiyaTipi, vardiyaYazi, sb, $, esc, tl, uuid, tarih, tarihSaat, bugunStr, gunKaldi, toast, bildirim, hata, durum,
    fotoHazirla, fotoUrl, fotoBlob, fotolariYukle, fotoHtml, kuyrugaEkle, kuyrukSayisi, kuyrukDinleyici, isle, oku,
    form, onayla, indir, csv, sayiTr, muhasebePaketi };
})();
