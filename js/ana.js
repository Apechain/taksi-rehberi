'use strict';
// Açılış: oturum, rol seçimi, ekran yönlendirme
{
const { sb, $, esc, toast, hata, durum } = T;
const ekran = ad => { document.body.dataset.ekran = ad; };
let girisModu = 'giris';
// QR ile gelen: ?davet=KOD ya da ?kayit=1
const adresParam = new URLSearchParams(location.search);
if (adresParam.get('davet')) localStorage.setItem('bekleyenDavet', adresParam.get('davet').toUpperCase());
const kayitIstegi = adresParam.has('kayit') || adresParam.has('davet');
let roller = { sahip: [], sofor: [] };

// ---------- Giriş / kayıt ----------
$('#girisSekme').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  girisModu = b.dataset.s;
  document.querySelectorAll('#girisSekme button').forEach(x => x.classList.toggle('secili', x === b));
  const f = $('#girisForm');
  f.elements.ad.hidden = girisModu !== 'kayit'; f.elements.ad.required = girisModu === 'kayit';
  f.elements.sifre.autocomplete = girisModu === 'kayit' ? 'new-password' : 'current-password';
  $('#girisBtn').textContent = girisModu === 'kayit' ? 'HESAP AÇ' : 'GİRİŞ YAP';
});
$('#girisForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, eposta = f.elements.eposta.value.trim(), sifre = f.elements.sifre.value;
  const btn = $('#girisBtn'); btn.disabled = true;
  try {
    if (girisModu === 'kayit') {
      const { data, error } = await sb.auth.signUp({ email: eposta, password: sifre, options: { data: { ad: f.elements.ad.value.trim() }, emailRedirectTo: location.origin + location.pathname } });
      if (error) throw error;
      if (!data.session) toast('E-postana bir onay bağlantısı gönderdik. Bağlantıya tıklayıp sonra giriş yap.');
    } else {
      const { error } = await sb.auth.signInWithPassword({ email: eposta, password: sifre });
      if (error) throw error;
    }
  } catch (x) {
    const m = x.message || '';
    toast(/Invalid login/i.test(m) ? 'E-posta ya da şifre yanlış' : /not confirmed/i.test(m) ? 'E-postanı henüz onaylamadın. Gelen kutunu kontrol et.' : /registered/i.test(m) ? 'Bu e-posta ile zaten hesap var. Giriş yap.' : 'Hata: ' + m);
  } finally { btn.disabled = false; }
});
$('#sifremiUnuttum').onclick = async () => {
  const v = await T.form({ baslik: 'Şifre sıfırla', aciklama: 'E-postana şifre yenileme bağlantısı göndereceğim.', alanlar: [{ ad: 'eposta', etiket: 'E-posta', tur: 'eposta', zorunlu: true, deger: $('#girisForm').elements.eposta.value }], kaydet: 'GÖNDER' });
  if (!v) return;
  const { error } = await sb.auth.resetPasswordForEmail(v.eposta, { redirectTo: location.origin + location.pathname });
  if (error) hata(error); else toast('Bağlantı gönderildi, e-postanı kontrol et');
};

// ---------- Oturum değişimi ----------
let yuklenen = null;
sb.auth.onAuthStateChange(async (olay, oturum) => {
  if (olay === 'PASSWORD_RECOVERY') {
    const v = await T.form({ baslik: 'Yeni şifre', alanlar: [{ ad: 'sifre', etiket: 'Yeni şifre', tur: 'sifre', zorunlu: true }] });
    if (v) { const { error } = await sb.auth.updateUser({ password: v.sifre }); error ? hata(error) : toast('Şifren değişti'); }
  }
  const k = oturum?.user || null;
  if (!k) { durum.kullanici = null; yuklenen = null; ekran('giris'); return; }
  if (yuklenen === k.id) return;
  yuklenen = k.id; durum.kullanici = k;
  setTimeout(acilis, 0); // auth çağrısı içinde başka sorgu beklemeyelim
});

async function rolleriYukle() {
  const uid = durum.kullanici.id;
  const [p, a, s] = await Promise.all([
    T.oku('profil', () => sb.from('profiller').select('*').eq('id', uid).maybeSingle()),
    T.oku('sahipAraclar', () => sb.from('araclar').select('*').eq('sahip_id', uid).order('olusturma')),
    T.oku('soforBaglar', () => sb.from('arac_soforleri').select('*, arac:araclar(*)').eq('sofor_id', uid).eq('aktif', true)),
  ]);
  durum.profil = p || { id: uid, ad: '' };
  roller = { sahip: a || [], sofor: (s || []).filter(x => x.arac && (!x.gecici || !x.gecici_bitis || x.gecici_bitis >= T.bugunStr())) };
  return roller;
}

async function acilis() {
  try { await rolleriYukle(); } catch (e) { hata(e); ekran('giris'); return; }
  T.isle();
  $('#hesapAd').textContent = durum.profil.ad || 'İsimsiz';
  $('#hesapEposta').textContent = durum.kullanici.email || '';
  let mod = localStorage.getItem('mod');
  const sahipVar = roller.sahip.length > 0, soforVar = roller.sofor.length > 0;
  if (mod === 'sahip' && !sahipVar) mod = null;
  if (mod === 'sofor' && !soforVar && localStorage.getItem('yalniz') !== '1') mod = null;
  if (!mod) mod = sahipVar ? 'sahip' : (soforVar || localStorage.getItem('yalniz') === '1') ? 'sofor' : null;
  document.querySelectorAll('.modDegistir').forEach(b => { b.hidden = !(sahipVar && (soforVar)); });
  const bekleyen = localStorage.getItem('bekleyenDavet');
  if (bekleyen) {
    ekran(mod ? (mod === 'sahip' ? 'sahip' : 'sofor') : 'kurulum');
    if (mod) modAc(mod);
    setTimeout(async () => { if (await daveteKatilForm()) { await rolleriYukle(); modAc('sofor'); } else localStorage.removeItem('bekleyenDavet'); }, 400);
    return;
  }
  if (!mod) { ekran('kurulum'); return; }
  modAc(mod);
}
function modAc(mod) {
  localStorage.setItem('mod', mod);
  if (mod === 'sahip') { ekran('sahip'); Sahip.baslat(roller.sahip); }
  else { ekran('sofor'); Sofor.baslat(roller.sofor); }
}
window.Ana = { rolleriYukle, acilis, modAc, roller: () => roller };

document.querySelectorAll('.modDegistir').forEach(b => b.onclick = () => modAc(document.body.dataset.ekran === 'sahip' ? 'sofor' : 'sahip'));
document.addEventListener('click', async e => {
  if (!e.target.closest('.cikisBtn')) return;
  if (!(await T.onayla('Çıkış yapılsın mı?', 'ÇIKIŞ YAP'))) return;
  const n = await T.kuyrukSayisi();
  if (n && !(await T.onayla(`${n} kayıt henüz sunucuya gönderilmedi. Çıkarsan kaybolabilir. Yine de çık?`, 'YİNE DE ÇIK'))) return;
  localStorage.removeItem('mod');
  await sb.auth.signOut(); location.reload();
});

// ---------- Kurulum ----------
async function aracEkleForm() {
  const v = await T.form({ baslik: 'Araç ekle', alanlar: [
    { ad: 'plaka', etiket: 'Plaka (ör. 34 T 1234)', zorunlu: true },
    { ad: 'marka', etiket: 'Marka' }, { ad: 'model', etiket: 'Model' },
    { ad: 'yil', etiket: 'Model yılı', tur: 'sayi', adim: 1 },
    { ad: 'km_son', etiket: 'Güncel km', tur: 'sayi', adim: 1 },
    { ad: 'muayene_tarihi', etiket: 'Muayene bitiş tarihi', tur: 'tarih' },
    { ad: 'sigorta_tarihi', etiket: 'Trafik sigortası bitiş', tur: 'tarih' },
    { ad: 'kasko_tarihi', etiket: 'Kasko bitiş', tur: 'tarih' },
  ], kaydet: 'ARACI EKLE' });
  if (!v) return null;
  const veri = { sahip_id: durum.kullanici.id, plaka: v.plaka.toLocaleUpperCase('tr-TR').replace(/\s+/g, ' '), marka: v.marka || null, model: v.model || null, yil: v.yil || null, km_son: v.km_son || 0,
    muayene_tarihi: v.muayene_tarihi || null, sigorta_tarihi: v.sigorta_tarihi || null, kasko_tarihi: v.kasko_tarihi || null };
  const { data, error } = await sb.from('araclar').insert(veri).select().single();
  if (error) { await T.form({ baslik: 'Araç eklenemedi', aciklama: T.hataMetni(error), alanlar: [], kaydet: 'TAMAM' }); return null; }
  toast('Araç eklendi: ' + data.plaka);
  return data;
}
async function daveteKatilForm() {
  const v = await T.form({ baslik: 'Davet kodu', aciklama: 'Araç sahibinin sana verdiği 6 haneli kodu yaz ve vardiya saatlerini gir.', alanlar: [
    { ad: 'kod', etiket: 'Kod', zorunlu: true, deger: localStorage.getItem('bekleyenDavet') || '' },
    { ad: 'bas', etiket: 'Vardiyan kaçta başlıyor?', tur: 'saat', zorunlu: true },
    { ad: 'bit', etiket: 'Kaçta bitiyor?', tur: 'saat', zorunlu: true },
  ], kaydet: 'KATIL' });
  if (!v) return false;
  if (!v.bas || !v.bit || v.bas === v.bit) { toast('Vardiyanın başlangıç ve bitiş saatini gir'); return daveteKatilForm(); }
  const { error } = await sb.rpc('davete_katil', { p_kod: v.kod, p_bas: v.bas, p_bit: v.bit });
  if (error) { toast(error.message); return false; }
  localStorage.removeItem('bekleyenDavet');
  try { const S = Rehber.durum(); Object.assign(S.ayar, { vardiyaBas: v.bas, vardiyaBit: v.bit, vardiyaSaat: T.vardiyaSure(v.bas, v.bit), vardiyaTip: T.vardiyaTipi(v.bas) }); Rehber.kaydet(true); } catch (e) {}
  toast('Araca katıldın'); return true;
}
window.Ana.aracEkleForm = aracEkleForm;
window.Ana.daveteKatilForm = daveteKatilForm;
$('#kurSahip').onclick = async () => { if (await aracEkleForm()) { await rolleriYukle(); modAc('sahip'); } };
$('#kurSofor').onclick = async () => { if (await daveteKatilForm()) { await rolleriYukle(); modAc('sofor'); } };
$('#kurYalniz').onclick = () => { localStorage.setItem('yalniz', '1'); modAc('sofor'); };
$('#btnDaveteKatil').onclick = async () => { if (await daveteKatilForm()) { await rolleriYukle(); modAc('sofor'); } };

// ---------- Kuyruk göstergesi ----------
T.kuyrukDinleyici.push(n => document.querySelectorAll('.kuyrukChip').forEach(c => { c.hidden = !n; c.textContent = `⇅ ${n} gönderilmeyi bekliyor`; }));
T.kuyrukSayisi().then(n => T.kuyrukDinleyici.forEach(f => f(n))).catch(() => {});
addEventListener('offline', () => toast('İnternet yok. Kayıtlar telefonda bekleyecek.'));
addEventListener('online', () => toast('İnternet geldi, kayıtlar gönderiliyor'));


// ---------- Güncelleme kontrolü ----------
async function guncellemeKontrol(elle) {
  try {
    const r = await fetch('js/ayar.js?k=' + Date.now(), { cache: 'no-store' });
    const m = (await r.text()).match(/SURUM\s*=\s*'([^']+)'/);
    if (m && m[1] !== window.SURUM) {
      const b = document.getElementById('guncelBant') || document.createElement('button');
      b.id = 'guncelBant'; b.textContent = 'Yeni sürüm hazır. Güncellemek için dokun.';
      b.onclick = guncelle; document.body.appendChild(b);
    } else if (elle) toast('Uygulama güncel (' + window.SURUM + ')');
  } catch (e) { if (elle) toast('Kontrol edilemedi, internet bağlantını kontrol et'); }
}
async function guncelle() {
  const b = document.getElementById('guncelBant'); if (b) { b.textContent = 'Güncelleniyor…'; b.disabled = true; }
  const n = await T.kuyrukSayisi().catch(() => 0);
  if (n) await T.isle().catch(() => {});
  try {
    if (navigator.serviceWorker) { const l = await navigator.serviceWorker.getRegistrations(); for (const r of l) await r.unregister().catch(() => {}); }
    if (window.caches) { for (const k of await caches.keys()) await caches.delete(k); }
  } catch (e) {}
  location.replace(location.pathname + '?v=' + Date.now());
}
window.Ana.guncellemeKontrol = guncellemeKontrol;
setTimeout(guncellemeKontrol, 3000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') guncellemeKontrol(); });
document.querySelectorAll('.surumYazi').forEach(e => { e.textContent = 'Sürüm ' + window.SURUM; });
document.addEventListener('click', e => { if (e.target.closest('.guncelBtn')) guncellemeKontrol(true); });

if (/[?&]v=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
// QR ile gelen yeni kullanıcı: doğrudan "Hesap aç"
if (localStorage.getItem('bekleyenDavet')) { const p = document.querySelector('.davetliBilgi'); if (p) p.hidden = false; }
if (kayitIstegi) setTimeout(() => { const b = document.querySelector('#girisSekme [data-s="kayit"]'); if (b) b.click(); }, 0);
if (/[?&](davet|kayit)=/.test(location.search)) history.replaceState(null, '', location.pathname + location.hash);
// Oturum yoksa giriş ekranı
sb.auth.getSession().then(({ data }) => { if (!data.session) ekran('giris'); });
}
