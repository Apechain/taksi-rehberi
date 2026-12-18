'use strict';
// Araç sahibi tarafı
window.Sahip = (() => {
  const { sb, $, esc, tl, toast, hata, durum } = T;
  const uid = () => durum.kullanici.id;
  let araclar = [], secili = null, sekme = 'ozet', abone = null;
  const kok = () => $('#sahipIcerik');
  const arac = () => araclar.find(a => a.id === secili) || null;
  const ids = () => secili === 'hepsi' ? araclar.map(a => a.id) : [secili];
  const plakasi = id => (araclar.find(a => a.id === id) || {}).plaka || '—';
  const ayBasi = (o = 0) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + o, 1); };
  const isoGun = d => d.toLocaleDateString('sv-SE');

  // ---------- Başlat ----------
  function baslat(l) {
    araclar = l || [];
    const k = localStorage.getItem('sahipArac');
    secili = (k === 'hepsi' && araclar.length > 1) ? 'hepsi' : (araclar.find(a => a.id === k) || araclar[0] || {}).id || null;
    if (!secili) { kok().innerHTML = '<div class="bosDurum"><p>Henüz aracın yok.</p><button class="orta sari" data-is="aracEkle">+ Araç ekle</button></div>'; return; }
    basCiz(); ciz(); canli(); hatirlatmaKontrol(); aboneYukle();
  }
  async function aboneYukle() {
    try { const { data } = await sb.rpc('abonelik_durumum'); abone = (data && data[0]) || null; } catch (e) { abone = null; }
    aboneBant();
    if (!abone || abone.durum === 'yonetici') return;
    const k = abone.kalan_gun, an = 'aboneHatirlatma' + T.bugunStr();
    if (!localStorage.getItem(an) && (k === 15 || k === 3 || (k <= 3 && k >= 0) || abone.durum === 'ek_sure')) {
      localStorage.setItem(an, '1');
      T.bildirim(abone.durum === 'ek_sure' ? 'Aboneliğin sona erdi' : 'Aboneliğin bitiyor', abone.durum === 'ek_sure' ? `Ek süre bitince yeni kayıt girilemeyecek. ${abone.odeme_bilgisi || ''}` : `${k} gün kaldı. ${abone.odeme_bilgisi || ''}`);
    }
  }
  function aboneYazi() {
    if (!abone) return '';
    const k = abone.kalan_gun;
    if (abone.durum === 'yonetici') return '';
    if (abone.durum === 'bitti') return { sinif: 'bitti', m: 'Aboneliğin sona erdi. Kayıtları görebilirsin ama yeni kayıt girilemiyor.' };
    if (abone.durum === 'ek_sure') return { sinif: 'ekSure', m: `Aboneliğin ${-k} gün önce bitti. ${7 + k} gün ek süren var, sonra yeni kayıt girilemeyecek.` };
    if (k <= 15) return { sinif: 'yakin', m: `${abone.deneme ? 'Deneme süren' : 'Aboneliğin'} ${k === 0 ? 'bugün' : k + ' gün sonra'} bitiyor.` };
    return '';
  }
  function aboneBant() {
    let b = document.getElementById('aboneBant');
    const y = aboneYazi();
    if (!y) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('button'); b.id = 'aboneBant'; b.onclick = () => { sekme = 'hesap'; sekmeIsaretle(); ciz(); }; $('#sahipApp').insertBefore(b, $('#sahipIcerik')); }
    b.className = 'abonelikBant ' + y.sinif; b.textContent = y.m + ' Ayrıntı için dokun.';
  }
  async function aracYenile() {
    const { data } = await sb.from('araclar').select('*').eq('sahip_id', uid()).order('olusturma');
    if (data) araclar = data;
  }
  function sec(id) {
    secili = id; localStorage.setItem('sahipArac', id);
    $('#plakaMenu').hidden = true; basCiz();
    if (id === 'hepsi' && sekme === 'arac') sekme = 'ozet';
    sekmeIsaretle(); ciz();
  }
  function basCiz() { $('#plakaYazi').textContent = secili === 'hepsi' ? `Tüm araçlar (${araclar.length})` : plakasi(secili); }
  $('#plakaSec').onclick = async () => {
    const m = $('#plakaMenu');
    if (!m.hidden) { m.hidden = true; return; }
    m.innerHTML = `${araclar.length > 1 ? `<button data-sec="hepsi" class="${secili === 'hepsi' ? 'secili' : ''}"><span class="plaka kucukPlaka">TÜMÜ</span> Tüm araçlar</button>` : ''}
      ${araclar.map(a => `<button data-sec="${a.id}" class="${a.id === secili ? 'secili' : ''}"><span class="plaka kucukPlaka">${esc(a.plaka)}</span> ${esc([a.marka, a.model].filter(Boolean).join(' '))}<span class="menuRozet" data-rozet="${a.id}"></span></button>`).join('')}
      <button data-is="aracEkle" class="ekleBtn">+ Araç ekle</button>`;
    m.hidden = false;
    // Her araç için açık uyarı sayısı
    try {
      const [ar, od, iz] = await Promise.all([
        sb.from('arizalar').select('arac_id').eq('durum', 'acik').in('arac_id', araclar.map(a => a.id)),
        sb.from('kira_odemeleri').select('arac_id').eq('durum', 'bekliyor').in('arac_id', araclar.map(a => a.id)),
        sb.from('izinler').select('arac_id').eq('durum', 'bekliyor').in('arac_id', araclar.map(a => a.id)),
      ]);
      const say = {};
      for (const x of [...(ar.data || []), ...(od.data || []), ...(iz.data || [])]) say[x.arac_id] = (say[x.arac_id] || 0) + 1;
      for (const [id, n] of Object.entries(say)) { const r = m.querySelector(`[data-rozet="${id}"]`); if (r) r.textContent = n; }
    } catch (e) {}
  };
  $('#plakaMenu').addEventListener('click', e => { const b = e.target.closest('[data-sec]'); if (b) sec(b.dataset.sec); });

  // Alt menü
  function sekmeIsaretle() { document.querySelectorAll('#sahipAlt button').forEach(b => b.classList.toggle('secili', b.dataset.s === sekme)); }
  $('#sahipAlt').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; sekme = b.dataset.s; sekmeIsaretle(); ciz(); });

  async function ciz() {
    const k = kok();
    if (!secili) return;
    k.innerHTML = '<p class="ipucu yukleniyor">Yükleniyor…</p>';
    try {
      if (sekme === 'ozet') await ozet();
      else if (sekme === 'kira') await kira();
      else if (sekme === 'gider') await gider();
      else if (sekme === 'arac') secili === 'hepsi' ? aracSecUyari() : await aracSayfa();
      else if (sekme === 'hesap') hesap();
      else if (sekme === 'yonetim') await yonetim();
      T.fotolariYukle(k);
    } catch (e) { k.innerHTML = `<p class="ipucu">Veriler alınamadı (${esc(e.message || e)}). İnternet bağlantını kontrol et.</p>`; }
    k.scrollTop = 0;
  }
  const oku = (ad, f) => T.oku(`h:${secili}:${ad}`, f);

  const vardiyaRozet = b => b && b.vardiya_bas ? `<span class="rozet ${T.vardiyaTipi(b.vardiya_bas) === 'gece' ? 'vGece' : 'vGunduz'}">${esc(T.vardiyaYazi(b.vardiya_bas, b.vardiya_bit))}</span>` : '';
  // ---------- Ortak veri ----------
  async function ekipHaritasi(aracIdler) {
    const l = await Promise.all(aracIdler.map(a => oku('ekip' + a, () => sb.rpc('arac_ekibi', { p_arac: a }))));
    const m = {}; l.flat().forEach(x => { m[x.kisi_id] = x.ad || 'İsimsiz'; }); return m;
  }

  // ---------- ÖZET ----------
  async function ozet() {
    const I = ids(), bas = ayBasi(0).toISOString(), alti = ayBasi(-5);
    const [acik, ariza, odeme, izin, kayip, bakim, ceza, kiralar, giderler, ekip] = await Promise.all([
      oku('acik', () => sb.from('vardiyalar').select('arac_id, sofor_id, baslangic').in('arac_id', I).is('bitis', null)),
      oku('ariza', () => sb.from('arizalar').select('*').in('arac_id', I).eq('durum', 'acik').order('zaman', { ascending: false })),
      oku('odeme', () => sb.from('kira_odemeleri').select('*').in('arac_id', I).eq('durum', 'bekliyor')),
      oku('izin', () => sb.from('izinler').select('*').in('arac_id', I).eq('durum', 'bekliyor')),
      oku('kayip', () => sb.from('kayip_esyalar').select('*').in('arac_id', I).eq('durum', 'bekliyor')),
      oku('bakim', () => sb.from('bakim_kalemleri').select('*').in('arac_id', I)),
      oku('ceza', () => sb.from('cezalar').select('*').in('arac_id', I).eq('durum', 'odenmedi')),
      oku('kira6', () => sb.from('vardiya_kiralari').select('arac_id, tutar, tarih').in('arac_id', I).gte('tarih', alti.toISOString())),
      oku('gider6', () => sb.from('sahip_giderleri').select('arac_id, tutar, tarih').in('arac_id', I).gte('tarih', isoGun(alti))),
      ekipHaritasi(I),
    ]);
    const ad = id => ekip[id] || '—';
    // Uyarılar
    const u = [];
    for (const x of ariza) u.push({ ik: 'uyari', s: x.aciliyet === 'acil' ? 0 : 1, sinif: 'acik', m: `${x.aciliyet === 'acil' ? 'ACİL arıza' : 'Arıza'}: ${x.aciklama}`, alt: `${plakasi(x.arac_id)} · ${ad(x.bildiren)} · ${T.tarihSaat(x.zaman)}`, git: ['arac', x.arac_id] });
    for (const x of odeme) u.push({ ik: 'cuzdan', s: 2, sinif: 'bekliyor', m: `Kira ödemesi onay bekliyor: ${tl(x.tutar)}`, alt: `${plakasi(x.arac_id)} · ${ad(x.sofor_id)}`, git: ['kira', x.arac_id] });
    for (const x of izin) u.push({ ik: 'takvim', s: 2, sinif: 'bekliyor', m: `İzin isteği: ${T.tarih(x.bas_tarih)} – ${T.tarih(x.bit_tarih)}`, alt: `${plakasi(x.arac_id)} · ${ad(x.sofor_id)}`, git: ['arac', x.arac_id] });
    for (const x of kayip) u.push({ ik: 'canta', s: 3, sinif: 'bekliyor', m: `Kayıp eşya: ${x.aciklama}`, alt: `${plakasi(x.arac_id)} · ${T.tarihSaat(x.zaman)}`, git: ['arac', x.arac_id] });
    for (const x of ceza) u.push({ ik: 'ceza', s: 3, sinif: 'bekliyor', m: `Ödenmemiş ceza: ${tl(x.tutar)}`, alt: `${plakasi(x.arac_id)} · ${x.sofor_id ? ad(x.sofor_id) : 'şoför bulunamadı'}`, git: ['arac', x.arac_id] });
    for (const a of araclar.filter(a => I.includes(a.id))) {
      for (const [k, y] of [['muayene_tarihi', 'Muayene'], ['sigorta_tarihi', 'Trafik sigortası'], ['kasko_tarihi', 'Kasko']]) {
        const g = T.gunKaldi(a[k]);
        if (g != null && g <= 30) u.push({ ik: 'takvim', s: g < 0 ? 0 : 2, sinif: g < 0 ? 'acik' : 'bekliyor', m: `${y} ${g < 0 ? -g + ' gün önce bitti' : g + ' gün sonra bitiyor'}`, alt: `${a.plaka} · ${T.tarih(a[k])}`, git: ['arac', a.id] });
      }
      for (const b of bakim.filter(b => b.arac_id === a.id)) {
        const d = Sofor.bakimDurum(b, a.km_son);
        if (d.kisa === 'GEÇTİ' || d.kisa === 'YAKLAŞTI') u.push({ ik: 'anahtar', s: d.kisa === 'GEÇTİ' ? 1 : 3, sinif: d.sinif, m: `Bakım: ${b.ad} (${d.yazi})`, alt: a.plaka, git: ['arac', a.id] });
      }
    }
    u.sort((a, b) => a.s - b.s);
    // Kârlılık
    const ayAnahtar = t => String(t).slice(0, 7);
    const aylar = []; for (let i = 5; i >= 0; i--) { const d = ayBasi(-i); aylar.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); }
    const gelir = {}, gidr = {};
    for (const x of kiralar) gelir[ayAnahtar(new Date(x.tarih).toLocaleDateString('sv-SE'))] = (gelir[ayAnahtar(new Date(x.tarih).toLocaleDateString('sv-SE'))] || 0) + +x.tutar;
    for (const x of giderler) gidr[ayAnahtar(x.tarih)] = (gidr[ayAnahtar(x.tarih)] || 0) + +x.tutar;
    const buAy = aylar[5], net = (gelir[buAy] || 0) - (gidr[buAy] || 0);
    const maxv = Math.max(1, ...aylar.map(m => Math.max(gelir[m] || 0, gidr[m] || 0)));
    // Araç kartları (tüm araçlar)
    const kartlar = secili === 'hepsi' ? araclar.map(a => {
      const v = acik.find(x => x.arac_id === a.id);
      const n = u.filter(x => x.git[1] === a.id).length;
      const g = (kiralar.filter(x => x.arac_id === a.id && new Date(x.tarih) >= ayBasi(0)).reduce((t, x) => t + +x.tutar, 0)) - (giderler.filter(x => x.arac_id === a.id && x.tarih >= isoGun(ayBasi(0))).reduce((t, x) => t + +x.tutar, 0));
      return `<button class="aracKart ozetArac" data-sec="${a.id}">
        <span class="oaUst"><span class="plaka">${esc(a.plaka)}</span>${v ? '<span class="durumHap yolda"><i></i>yolda</span>' : '<span class="durumHap">boşta</span>'}</span>
        <span class="oaKisi"><strong>${v ? esc(ad(v.sofor_id)) : 'Kimsede değil'}</strong><small>${v ? `${T.tarihSaat(v.baslangic)}'den beri` : 'Teslim alınınca görünür'}</small></span>
        <span class="oaAlt"><span><small>Bu ay net</small><b class="${g < 0 ? 'negatif' : ''}">${tl(g)}</b></span>${n ? `<span class="rozet acik">${n} uyarı</span>` : '<span class="rozet cozuldu">sorun yok</span>'}</span>
      </button>`;
    }).join('') : '';
    const v = secili !== 'hepsi' ? acik[0] : null;
    const bugun0 = new Date(); bugun0.setHours(0, 0, 0, 0);
    const bugunKira = kiralar.filter(x => new Date(x.tarih) >= bugun0).reduce((t, x) => t + +x.tutar, 0);
    const sa = new Date().getHours(), selam = sa < 6 ? 'İyi geceler' : sa < 12 ? 'Günaydın' : sa < 18 ? 'İyi günler' : 'İyi akşamlar';
    const basHarf = n => String(n || '?').split(/\s+/).map(x => x[0]).slice(0, 2).join('').toLocaleUpperCase('tr-TR');
    const ilkAd = (durum.profil.ad || '').split(/\s+/)[0];
    const hero = secili !== 'hepsi' ? `<div class="hero">
        <div class="heroUst"><span class="kEtiket">${v ? 'Şu an araçta' : 'Araç durumu'}</span>${v ? '<span class="canli"><i></i>yolda</span>' : '<span class="bosta">boşta</span>'}</div>
        <div class="heroKisi"><span class="avatar${v ? '' : ' bos'}">${v ? esc(basHarf(ad(v.sofor_id))) : ikon('arac')}</span>
          <div><strong>${v ? esc(ad(v.sofor_id)) : 'Kimsede değil'}</strong><small>${v ? `${T.tarihSaat(v.baslangic)}'den beri` : 'Teslim alınınca burada görünür'}</small></div></div>
        <div class="heroRakam">
          <div><small>Bugünkü kira</small><b>${tl(bugunKira)}</b></div>
          <div><small>Bu ay net</small><b class="${net < 0 ? 'negatif' : ''}">${tl(net)}</b></div>
          <div><small>Kilometre</small><b>${(arac().km_son || 0).toLocaleString('tr-TR')}</b></div>
        </div></div>` : `<div class="hero">
        <div class="heroUst"><span class="kEtiket">Tüm araçlar</span><span class="${acik.length ? 'canli' : 'bosta'}">${acik.length ? '<i></i>' : ''}${acik.length}/${araclar.length} yolda</span></div>
        <div class="heroRakam ikiRakam">
          <div><small>Bugünkü kira</small><b>${tl(bugunKira)}</b></div>
          <div><small>Bu ay net</small><b class="${net < 0 ? 'negatif' : ''}">${tl(net)}</b></div>
        </div></div>
      <div class="bolumBaslik"><h3>Araçlarım</h3><small>detay için dokun</small></div>
      <div class="aracKartlar">${kartlar}</div>`;
    kok().innerHTML = `
      <div class="selam"><span>${selam}${ilkAd ? ',' : ''}</span><h1>${esc(ilkAd || 'Hoş geldin')}</h1><small>${new Date().toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })}</small></div>
      ${hero}
      <div class="bolumBaslik"><h3>Dikkat edilecekler</h3>${u.length ? `<span class="sayac">${u.length}</span>` : ''}</div>
      <div class="kart liste2">${u.map(x => `<button class="satir2" data-git="${x.git[0]}" data-arac="${x.git[1]}"><span class="ikonKutu ${x.sinif}">${ikon(x.ik || 'uyari')}</span><span class="satir2Metin"><strong>${esc(x.m)}</strong><small>${esc(x.alt)}</small></span>${ikon('ileri', 'ok')}</button>`).join('') || `<div class="bosSatir">${ikon('onay')}<span>Her şey yolunda</span></div>`}</div>
      <div class="bolumBaslik"><h3>Kârlılık</h3><small>${secili === 'hepsi' ? 'tüm araçlar · ' : ''}son 6 ay</small></div>
      <div class="kart">
        <div class="ayGrafik">${aylar.map(m => `<div class="ayKolon${m === buAy ? ' buAy' : ''}"><div class="kolonlar"><i class="gelirK" style="height:${((gelir[m] || 0) / maxv * 100).toFixed(1)}%"></i><i class="giderK" style="height:${((gidr[m] || 0) / maxv * 100).toFixed(1)}%"></i></div><span>${new Date(m + '-01T12:00').toLocaleDateString('tr-TR', { month: 'short' })}</span><small>${tl((gelir[m] || 0) - (gidr[m] || 0))}</small></div>`).join('')}</div>
        <p class="lejantSatir"><span><i class="lejant gelirK"></i>kira geliri</span><span><i class="lejant giderK"></i>gider</span><span>altında net</span></p>
      </div>`;
  }
  kok().addEventListener('click', e => {
    const s = e.target.closest('[data-sec]'); if (s) { sec(s.dataset.sec); return; }
    const g = e.target.closest('[data-git]');
    if (g) { if (secili === 'hepsi' || g.dataset.arac !== secili) { secili = g.dataset.arac; localStorage.setItem('sahipArac', secili); basCiz(); } sekme = g.dataset.git; sekmeIsaretle(); ciz(); }
  });

  // ---------- KİRA ----------
  async function kira() {
    const I = ids();
    const [baglar, kiralar, odemeler, ekip] = await Promise.all([
      oku('bag', () => sb.from('arac_soforleri').select('*').in('arac_id', I).order('baslangic')),
      oku('kiraT', () => sb.from('vardiya_kiralari').select('*').in('arac_id', I).order('tarih', { ascending: false })),
      oku('odemeT', () => sb.from('kira_odemeleri').select('*').in('arac_id', I).order('tarih', { ascending: false })),
      ekipHaritasi(I),
    ]);
    const ad = id => ekip[id] || '—';
    const anahtar = x => x.arac_id + '|' + x.sofor_id;
    const ozet = {};
    for (const b of baglar) ozet[anahtar(b)] = { b, kira: 0, odenen: 0, bekleyen: 0, vardiya: 0 };
    for (const k of kiralar) { const o = ozet[anahtar(k)]; if (o) { o.kira += +k.tutar; o.vardiya++; } }
    for (const p of odemeler) { const o = ozet[anahtar(p)]; if (!o) continue; if (p.durum === 'onaylandi') o.odenen += +p.tutar; if (p.durum === 'bekliyor') o.bekleyen += +p.tutar; }
    const bekleyen = odemeler.filter(p => p.durum === 'bekliyor');
    const toplamBorc = Object.values(ozet).reduce((t, o) => t + o.kira - o.odenen, 0);
    kok().innerHTML = `
      <div class="kart"><div class="net"><span>Toplam alacak</span><strong class="${toplamBorc > 0 ? 'negatif' : ''}">${tl(toplamBorc)}</strong><small>${Object.keys(ozet).length} şoför</small></div></div>
      ${bekleyen.length ? `<h3>Onay bekleyen ödemeler</h3><ul class="liste">${bekleyen.map(p => `<li><div><strong>${tl(p.tutar)}</strong> · ${esc(ad(p.sofor_id))}<small>${secili === 'hepsi' ? esc(plakasi(p.arac_id)) + ' · ' : ''}${T.tarihSaat(p.tarih)}${p.aciklama ? ' · ' + esc(p.aciklama) : ''}</small></div><div class="dugmeler"><button class="kucukBtn yesilBtn" data-is="onay" data-id="${p.id}">Onayla</button><button class="kucukBtn" data-is="ret" data-id="${p.id}">Reddet</button></div></li>`).join('')}</ul>` : ''}
      <h3>Şoför başına</h3>
      <p class="ipucu">Şoför ödemeyi uygulamadan bildirirse yukarıda "Onay bekleyen" olarak çıkar, sadece Onayla'ya basarsın. <b>Elden ödeme gir</b> sadece şoför bildirmediyse kullanılır.</p>
      ${Object.values(ozet).map(o => `<div class="kart">
        <div class="satir"><strong>${esc(ad(o.b.sofor_id))} ${vardiyaRozet(o.b)}${o.b.aktif ? '' : ' <span class="rozet">ayrıldı</span>'}${o.b.gecici ? ' <span class="rozet bekliyor">yedek</span>' : ''}</strong><strong class="${o.kira - o.odenen > 0 ? 'negatif' : ''}">${tl(o.kira - o.odenen)}</strong></div>
        <div class="satir kucuk"><span>${secili === 'hepsi' ? esc(plakasi(o.b.arac_id)) + ' · ' : ''}Vardiya başı ${tl(o.b.kira_tutari)}</span><span>${o.vardiya} vardiya · ${tl(o.kira)}</span></div>
        <div class="satir kucuk"><span>Onaylı ödeme ${tl(o.odenen)}</span><span>${o.bekleyen ? 'bekleyen ' + tl(o.bekleyen) : ''}</span></div>
        <div class="ikili"><button class="orta cizgili" data-is="odemeAl" data-arac="${o.b.arac_id}" data-sofor="${o.b.sofor_id}">Elden ödeme gir</button><button class="orta cizgili" data-is="kiraTutar" data-id="${o.b.id}" data-tutar="${o.b.kira_tutari}">Kirayı değiştir</button></div>
      </div>`).join('') || '<p class="ipucu">Henüz şoför yok. Araç sekmesinden davet kodu oluştur.</p>'}
      <h3>Son vardiya kiraları</h3>
      <p class="ipucu">O vardiya için farklı anlaştıysanız tutara dokunup düzeltebilirsin.</p>
      <ul class="liste">${kiralar.slice(0, 40).map(k => `<li><div><strong>${esc(ad(k.sofor_id))}</strong><small>${secili === 'hepsi' ? esc(plakasi(k.arac_id)) + ' · ' : ''}${T.tarihSaat(k.tarih)}</small></div><button class="kucukBtn" data-is="vardiyaKira" data-id="${k.vardiya_id}" data-tutar="${k.tutar}">${tl(k.tutar)} ✎</button></li>`).join('') || '<li class="ipucu">Henüz vardiya yok.</li>'}</ul>
      <h3>Ödeme geçmişi</h3>
      <ul class="liste">${odemeler.filter(p => p.durum !== 'bekliyor').slice(0, 30).map(p => `<li><div><strong>${tl(p.tutar)}</strong> · ${esc(ad(p.sofor_id))} <span class="rozet ${p.durum}">${Sofor.durumYazi(p.durum)}</span><small>${T.tarihSaat(p.tarih)}${p.aciklama ? ' · ' + esc(p.aciklama) : ''}</small></div><button class="sil" data-is="odemeSil" data-id="${p.id}" aria-label="Sil">✕</button></li>`).join('')}</ul>`;
  }

  // ---------- GİDERLER ----------
  let giderAy = 'buay';
  async function gider() {
    const I = ids();
    let q = sb.from('sahip_giderleri').select('*').in('arac_id', I).order('tarih', { ascending: false });
    const ay = giderAy === 'buay' ? isoGun(ayBasi(0)).slice(0, 7) : giderAy;
    if (ay !== 'hepsi') { const [y, m] = ay.split('-').map(Number); q = q.gte('tarih', isoGun(new Date(y, m - 1, 1))).lt('tarih', isoGun(new Date(y, m, 1))); }
    const l = await oku('gider' + ay, () => q);
    const tur = {}; for (const g of l) tur[g.tur] = (tur[g.tur] || 0) + +g.tutar;
    const top = l.reduce((t, g) => t + +g.tutar, 0);
    kok().innerHTML = `
      <button class="orta sari" data-is="giderEkle">+ Gider / fatura ekle</button>
      <select id="giderAySec" class="tamSec"><option value="buay">Bu ay</option>${Sofor.aySecenekleri().slice(1).map(([d, y]) => `<option value="${d}"${giderAy === d ? ' selected' : ''}>${esc(y)}</option>`).join('')}<option value="hepsi"${giderAy === 'hepsi' ? ' selected' : ''}>Tümü</option></select>
      <div class="kart"><div class="net"><span>Toplam gider</span><strong>${tl(top)}</strong><small>${l.length} kayıt</small></div>
        ${Object.entries(tur).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="satir kucuk"><span>${esc(k)}</span><span>${tl(v)}</span></div>`).join('')}</div>
      <button class="orta cizgili" data-is="muhasebe">Excel / rapor indir</button>
      <ul class="liste">${l.map(g => `<li><div><strong>${tl(g.tutar)}</strong> · ${esc(g.tur)}<small>${secili === 'hepsi' ? esc(plakasi(g.arac_id)) + ' · ' : ''}${T.tarih(g.tarih)}${g.km ? ' · ' + g.km.toLocaleString('tr-TR') + ' km' : ''}${g.aciklama ? ' · ' + esc(g.aciklama) : ''}</small>${g.fis_foto ? `<div class="fotoSatir">${T.fotoHtml([g.fis_foto])}</div>` : ''}</div><button class="sil" data-is="giderSil" data-id="${g.id}" aria-label="Sil">✕</button></li>`).join('') || '<li class="ipucu">Bu dönemde gider yok.</li>'}</ul>`;
    $('#giderAySec').value = giderAy;
    $('#giderAySec').onchange = e => { giderAy = e.target.value; ciz(); };
  }
  async function giderEkle(varsayilan = {}) {
    const aracSec = secili === 'hepsi' ? [{ ad: 'arac', etiket: 'Araç', tur: 'secim', secenekler: araclar.map(a => [a.id, a.plaka]) }] : [];
    const v = await T.form({ baslik: 'Gider / fatura', alanlar: [...aracSec,
      { ad: 'tur', etiket: 'Tür', tur: 'secim', secenekler: SAHIP_GIDER_TURLERI.map(x => [x, x]), deger: varsayilan.tur },
      { ad: 'tutar', etiket: 'Tutar (₺)', tur: 'sayi', zorunlu: true, deger: varsayilan.tutar },
      { ad: 'tarih', etiket: 'Tarih', tur: 'tarih', zorunlu: true, deger: T.bugunStr() },
      { ad: 'km', etiket: 'Araç km (isteğe bağlı)', tur: 'sayi', adim: 1, deger: varsayilan.km },
      { ad: 'aciklama', etiket: 'Açıklama', deger: varsayilan.aciklama },
      { ad: 'fis', etiket: 'Fiş / fatura fotoğrafı', tur: 'foto' }] });
    if (!v || !(v.tutar >= 0)) return false;
    const a = v.arac || secili;
    const f = v.fis[0] ? await T.fotoHazirla(v.fis[0], `kisi/${uid()}/fis`) : null;
    await T.kuyrugaEkle({ tablo: 'sahip_giderleri', tur: 'insert', fotolar: f ? [f] : [], veri: { id: T.uuid(), arac_id: a, sahip_id: uid(), tur: v.tur, tutar: v.tutar, tarih: v.tarih, km: v.km || null, aciklama: v.aciklama || null, fis_foto: f } });
    toast('Gider kaydedildi'); return true;
  }
  async function muhasebe() {
    const kapsam = secili === 'hepsi' ? 'Tüm araçlar' : plakasi(secili);
    const v = await Rapor.secimFormu('Muhasebe ve rapor', `${kapsam} için kira gelirleri ve giderler.`, Sofor.aySecenekleri());
    if (!v) return;
    const ne = v.ne; if (!ne.excel && !ne.gorsel && !ne.fis) { toast('Bir şey seçmedin'); return; }
    const [y, m] = v.ay.split('-').map(Number), a = new Date(y, m - 1, 1), z = new Date(y, m, 1), I = ids();
    const [k, o, g, e] = await Promise.all([
      sb.from('vardiya_kiralari').select('*').in('arac_id', I).gte('tarih', a.toISOString()).lt('tarih', z.toISOString()).order('tarih'),
      sb.from('kira_odemeleri').select('*').in('arac_id', I).eq('durum', 'onaylandi').gte('tarih', a.toISOString()).lt('tarih', z.toISOString()).order('tarih'),
      sb.from('sahip_giderleri').select('*').in('arac_id', I).gte('tarih', isoGun(a)).lt('tarih', isoGun(z)).order('tarih'),
      ekipHaritasi(I),
    ]);
    if (k.error || o.error || g.error) return hata(k.error || o.error || g.error);
    const ad = id => e[id] || '—', gunStr = t => new Date(t).toLocaleDateString('sv-SE');
    const gelir = k.data.reduce((t, x) => t + +x.tutar, 0), gider = g.data.reduce((t, x) => t + +x.tutar, 0), net = gelir - gider;
    // Şoför bazında
    const sof = {};
    for (const x of k.data) { const an = x.arac_id + '|' + x.sofor_id; sof[an] = sof[an] || { a: x.arac_id, s: x.sofor_id, n: 0, kira: 0, odenen: 0 }; sof[an].n++; sof[an].kira += +x.tutar; }
    for (const x of o.data) { const an = x.arac_id + '|' + x.sofor_id; sof[an] = sof[an] || { a: x.arac_id, s: x.sofor_id, n: 0, kira: 0, odenen: 0 }; sof[an].odenen += +x.tutar; }
    const sofL = Object.values(sof).sort((p, q) => q.kira - p.kira);
    // Gider dağılımı
    const tur = {}; for (const x of g.data) { tur[x.tur] = tur[x.tur] || { n: 0, t: 0 }; tur[x.tur].n++; tur[x.tur].t += +x.tutar; }
    const turL = Object.entries(tur).sort((p, q) => q[1].t - p[1].t);
    // Araç bazında
    const arL = I.map(id => { const ge = k.data.filter(x => x.arac_id === id).reduce((t, x) => t + +x.tutar, 0), gi = g.data.filter(x => x.arac_id === id).reduce((t, x) => t + +x.tutar, 0); return [plakasi(id), ge, gi, ge - gi]; });
    const fisler = [];
    const giderSat = g.data.map(x => {
      const dosya = x.fis_foto ? `${x.tarih}_${plakasi(x.arac_id).replace(/\s+/g, '')}_${x.tur.replace(/[^\wçğıöşüÇĞİÖŞÜ]+/g, '-')}_${x.id.slice(0, 6)}.jpg` : '';
      if (x.fis_foto) fisler.push({ yol: x.fis_foto, ad: dosya });
      return [x.tarih, plakasi(x.arac_id), x.tur, x.aciklama || '', x.km || null, +x.tutar, dosya];
    });
    const dosyaAdi = `hesap-ozeti-${kapsam.replace(/\s+/g, '')}-${v.ay}`;
    const altYazi = `${Rapor.ayAdi(v.ay)} · ${durum.profil.ad || ''} · hazırlanma ${T.tarih(new Date())}`;
    if (ne.excel) await Rapor.excel(dosyaAdi, [
      { ad: 'Özet', baslik: `Aylık hesap özeti — ${kapsam}`, alt: altYazi,
        kolonlar: [{ baslik: 'Kalem', genislik: 30 }, { baslik: 'Tutar', tur: 'para', genislik: 18 }],
        satirlar: [['Kira geliri', gelir], ['Toplam gider', gider], ['Net', net]],
        ekTablolar: [
          { baslik: 'Şoför bazında kira', toplam: true, kolonlar: [{ baslik: 'Şoför' }, { baslik: 'Plaka' }, { baslik: 'Vardiya', tur: 'sayi', topla: true }, { baslik: 'Kira', tur: 'para' }, { baslik: 'Alınan ödeme', tur: 'para' }, { baslik: 'Kalan', tur: 'para' }],
            satirlar: sofL.map(x => [ad(x.s), plakasi(x.a), x.n, x.kira, x.odenen, x.kira - x.odenen]) },
          { baslik: 'Gider dağılımı', toplam: true, kolonlar: [{ baslik: 'Tür' }, { baslik: 'Kayıt', tur: 'sayi', topla: true }, { baslik: 'Tutar', tur: 'para' }], satirlar: turL.map(([t, x]) => [t, x.n, x.t]) },
          ...(I.length > 1 ? [{ baslik: 'Araç bazında', toplam: true, kolonlar: [{ baslik: 'Plaka' }, { baslik: 'Kira geliri', tur: 'para' }, { baslik: 'Gider', tur: 'para' }, { baslik: 'Net', tur: 'para' }], satirlar: arL }] : []),
        ] },
      { ad: 'Kira gelirleri', baslik: 'Vardiya kiraları', alt: altYazi, toplam: true,
        kolonlar: [{ baslik: 'Tarih', tur: 'tarih' }, { baslik: 'Saat', genislik: 9 }, { baslik: 'Plaka', genislik: 13 }, { baslik: 'Şoför' }, { baslik: 'Tutar', tur: 'para' }],
        satirlar: k.data.map(x => [gunStr(x.tarih), new Date(x.tarih).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }), plakasi(x.arac_id), ad(x.sofor_id), +x.tutar]) },
      { ad: 'Alınan ödemeler', baslik: 'Onaylı kira ödemeleri', alt: altYazi, toplam: true,
        kolonlar: [{ baslik: 'Tarih', tur: 'tarih' }, { baslik: 'Plaka', genislik: 13 }, { baslik: 'Şoför' }, { baslik: 'Not', genislik: 28 }, { baslik: 'Tutar', tur: 'para' }],
        satirlar: o.data.map(x => [gunStr(x.tarih), plakasi(x.arac_id), ad(x.sofor_id), x.aciklama || '', +x.tutar]) },
      { ad: 'Giderler', baslik: 'Giderler ve faturalar', alt: altYazi, toplam: true,
        kolonlar: [{ baslik: 'Tarih', tur: 'tarih' }, { baslik: 'Plaka', genislik: 13 }, { baslik: 'Tür', genislik: 16 }, { baslik: 'Açıklama', genislik: 30 }, { baslik: 'Km', tur: 'sayi', genislik: 11 }, { baslik: 'Tutar', tur: 'para' }, { baslik: 'Fiş dosyası', genislik: 40 }],
        satirlar: giderSat },
    ]);
    if (ne.gorsel) await Rapor.gorsel(dosyaAdi, {
      ust: 'Taksi Rehberi · Aylık hesap özeti', baslik: kapsam, alt: `${Rapor.ayAdi(v.ay)} · ${durum.profil.ad || ''}`,
      kutular: [{ etiket: 'Kira geliri', deger: tl(gelir) }, { etiket: 'Gider', deger: tl(gider) }, { etiket: 'Net', deger: tl(net), ton: 'vurgu' }],
      bolumler: [
        { baslik: 'Şoför bazında kira', kolonlar: [{ baslik: 'Şoför', oran: 2.2 }, { baslik: 'Vardiya', hiza: 'sag', oran: 1 }, { baslik: 'Kira', hiza: 'sag', oran: 1.5 }, { baslik: 'Ödenen', hiza: 'sag', oran: 1.5 }, { baslik: 'Kalan', hiza: 'sag', oran: 1.5 }],
          satirlar: sofL.map(x => [ad(x.s) + (I.length > 1 ? ' · ' + plakasi(x.a) : ''), x.n, tl(x.kira), tl(x.odenen), { yazi: tl(x.kira - x.odenen), renk: x.kira - x.odenen > 0 ? '#c62828' : '#1b7f3b' }]),
          toplam: sofL.length ? ['Toplam', sofL.reduce((t, x) => t + x.n, 0), tl(sofL.reduce((t, x) => t + x.kira, 0)), tl(sofL.reduce((t, x) => t + x.odenen, 0)), tl(sofL.reduce((t, x) => t + x.kira - x.odenen, 0))] : null },
        { baslik: 'Gider dağılımı', cubuk: 2, kolonlar: [{ baslik: 'Tür', oran: 2.4 }, { baslik: 'Kayıt', hiza: 'sag', oran: 1 }, { baslik: 'Tutar', hiza: 'sag', oran: 1.6 }, { baslik: 'Pay', hiza: 'sag', oran: 1 }],
          satirlar: turL.map(([t, x]) => [t, x.n, { yazi: tl(x.t), sayi: x.t }, '%' + Math.round(x.t / (gider || 1) * 100)]),
          toplam: turL.length ? ['Toplam', g.data.length, tl(gider), '%100'] : null },
        ...(I.length > 1 ? [{ baslik: 'Araç bazında', kolonlar: [{ baslik: 'Plaka', oran: 2 }, { baslik: 'Kira geliri', hiza: 'sag', oran: 1.5 }, { baslik: 'Gider', hiza: 'sag', oran: 1.5 }, { baslik: 'Net', hiza: 'sag', oran: 1.5 }],
          satirlar: arL.map(r => [r[0], tl(r[1]), tl(r[2]), { yazi: tl(r[3]), renk: r[3] < 0 ? '#c62828' : '#1b7f3b' }]) }] : []),
      ],
    });
    if (ne.fis) await Rapor.fisZip(`fisler-${kapsam.replace(/\s+/g, '')}-${v.ay}`, fisler);
  }

  // ---------- ARAÇ ----------
  function aracSecUyari() {
    kok().innerHTML = `<p class="ipucu">Bir araç seç:</p><div class="aracKartlar">${araclar.map(a => `<button class="aracKart" data-sec="${a.id}"><span class="plaka">${esc(a.plaka)}</span><span>${esc([a.marka, a.model].filter(Boolean).join(' '))}</span></button>`).join('')}</div>`;
  }
  async function aracSayfa() {
    const a = arac(), A = a.id;
    const [baglar, davetler, izinler, arizalar, bakim, cezalar, kayip, devirler, ekip] = await Promise.all([
      oku('bag', () => sb.from('arac_soforleri').select('*').eq('arac_id', A).order('baslangic')),
      oku('davet', () => sb.from('davetler').select('*').eq('arac_id', A).is('kullanan', null).gt('son_kullanma', new Date().toISOString())),
      oku('izinA', () => sb.from('izinler').select('*').eq('arac_id', A).order('bas_tarih', { ascending: false }).limit(20)),
      oku('arizaA', () => sb.from('arizalar').select('*').eq('arac_id', A).order('durum').order('zaman', { ascending: false }).limit(30)),
      oku('bakimA', () => sb.from('bakim_kalemleri').select('*').eq('arac_id', A).order('ad')),
      oku('cezaA', () => sb.from('cezalar').select('*').eq('arac_id', A).order('zaman', { ascending: false }).limit(30)),
      oku('kayipA', () => sb.from('kayip_esyalar').select('*').eq('arac_id', A).order('zaman', { ascending: false }).limit(20)),
      oku('devirA', () => sb.from('vardiyalar').select('*').eq('arac_id', A).order('baslangic', { ascending: false }).limit(15)),
      ekipHaritasi([A]),
    ]);
    const ad = id => ekip[id] || '—';
    const bolum = (id, baslik, rozet, icerik, acik = false) => `<details class="bolum" id="b-${id}"${acik ? ' open' : ''}><summary>${baslik}${rozet ? ` <span class="rozet acik">${rozet}</span>` : ''}</summary>${icerik}</details>`;
    const acikAriza = arizalar.filter(x => x.durum === 'acik').length, bekIzin = izinler.filter(x => x.durum === 'bekliyor').length;
    const bekKayip = kayip.filter(x => x.durum === 'bekliyor').length, odenmemis = cezalar.filter(x => x.durum === 'odenmedi').length;
    const bakimUyari = bakim.filter(b => Sofor.bakimDurum(b, a.km_son).kisa !== 'iyi').length;
    kok().innerHTML = `
      <div class="plakaKart"><span class="plaka">${esc(a.plaka)}</span><span>${esc([a.marka, a.model, a.yil].filter(Boolean).join(' '))} · ${(a.km_son || 0).toLocaleString('tr-TR')} km</span></div>
      <div class="kart">${Sofor.tarihSatir('Muayene', a.muayene_tarihi)}${Sofor.tarihSatir('Trafik sigortası', a.sigorta_tarihi)}${Sofor.tarihSatir('Kasko', a.kasko_tarihi)}
        <button class="orta cizgili" data-is="aracDuzenle">Bilgileri ve tarihleri düzenle</button></div>

      ${bolum('sofor', 'Şoförler', '', `
        <ul class="liste soforListe">${baglar.map(b => `<li><div><strong>${esc(ad(b.sofor_id))}</strong> ${vardiyaRozet(b)}${b.aktif ? '' : ' <span class="rozet">ayrıldı</span>'}${b.gecici ? ` <span class="rozet bekliyor">yedek${b.gecici_bitis ? ' · ' + T.tarih(b.gecici_bitis) + "'e kadar" : ''}</span>` : ''}<small>Vardiya başı ${tl(b.kira_tutari)} · ${T.tarih(b.baslangic)}'den beri</small></div>
          <div class="dugmeler">${b.aktif ? `<button class="kucukBtn" data-is="vardiyaTipi" data-id="${b.id}" data-bas="${T.saatKisa(b.vardiya_bas)}" data-bit="${T.saatKisa(b.vardiya_bit)}">Vardiya</button><button class="kucukBtn" data-is="kiraTutar" data-id="${b.id}" data-tutar="${b.kira_tutari}">Kira</button><button class="kucukBtn" data-is="soforCikar" data-id="${b.id}">Çıkar</button>` : `<button class="kucukBtn" data-is="soforGeri" data-id="${b.id}">Geri al</button>`}</div></li>`).join('') || '<li class="ipucu">Henüz şoför yok.</li>'}</ul>
        ${davetler.map(d => `<div class="davetKutu"><span>Bekleyen davet${d.gecici ? ' (yedek)' : ''}:</span><strong class="kod">${esc(d.kod)}</strong><small>${tl(d.kira_tutari)} · ${T.tarih(d.son_kullanma)}'e kadar geçerli</small><button class="kucukBtn" data-is="davetSil" data-id="${esc(d.kod)}">İptal</button></div>`).join('')}
        <div class="ikili"><button class="orta sari" data-is="davet">+ Şoför davet et</button><button class="orta cizgili" data-is="davetYedek">+ Yedek şoför</button></div>`, !baglar.length)}

      ${bolum('izin', 'İzinler', bekIzin, `<ul class="liste">${izinler.map(i => `<li><div><strong>${esc(ad(i.sofor_id))}</strong> · ${T.tarih(i.bas_tarih)} – ${T.tarih(i.bit_tarih)} <span class="rozet ${i.durum}">${Sofor.durumYazi(i.durum)}</span><small>${esc(i.aciklama || '')}${i.yedek_not ? ' · Yedek: ' + esc(i.yedek_not) : ''}</small></div>${i.durum === 'bekliyor' ? `<div class="dugmeler"><button class="kucukBtn yesilBtn" data-is="izinOnay" data-id="${i.id}">Onayla</button><button class="kucukBtn" data-is="izinRet" data-id="${i.id}">Reddet</button></div>` : ''}</li>`).join('') || '<li class="ipucu">İzin isteği yok.</li>'}</ul>`, bekIzin > 0)}

      ${bolum('ariza', 'Arızalar', acikAriza, `<ul class="liste">${arizalar.map(x => `<li><div><strong>${esc(x.aciklama)}</strong> <span class="rozet ${x.durum}">${x.durum === 'acik' ? (x.aciliyet === 'acil' ? 'ACİL' : 'açık') : 'çözüldü'}</span><small>${T.tarihSaat(x.zaman)} · ${esc(ad(x.bildiren))}${x.cozum_notu ? ' · ' + esc(x.cozum_notu) : ''}</small><div class="fotoSatir">${T.fotoHtml(x.fotolar)}</div></div>${x.durum === 'acik' ? `<button class="kucukBtn yesilBtn" data-is="arizaCoz" data-id="${x.id}">Çözüldü</button>` : ''}</li>`).join('') || '<li class="ipucu">Arıza kaydı yok.</li>'}</ul>`, acikAriza > 0)}

      ${bolum('bakim', 'Bakım takibi', bakimUyari, `<ul class="liste">${bakim.map(b => { const d = Sofor.bakimDurum(b, a.km_son); return `<li><div><strong>${esc(b.ad)}</strong> <span class="rozet ${d.sinif}">${d.kisa}</span><small>${esc(d.yazi)} · her ${[b.aralik_km ? b.aralik_km.toLocaleString('tr-TR') + ' km' : '', b.aralik_ay ? b.aralik_ay + ' ay' : ''].filter(Boolean).join(' / ')} · son: ${b.son_km != null ? b.son_km.toLocaleString('tr-TR') + ' km' : '—'}${b.son_tarih ? ', ' + T.tarih(b.son_tarih) : ''}</small></div><div class="dugmeler"><button class="kucukBtn yesilBtn" data-is="bakimYapildi" data-id="${b.id}">Yapıldı</button><button class="sil" data-is="bakimSil" data-id="${b.id}" aria-label="Sil">✕</button></div></li>`; }).join('') || '<li class="ipucu">Bakım kalemi yok. Aşağıdan hazır listeyi ekleyebilirsin.</li>'}</ul>
        <div class="ikili"><button class="orta sari" data-is="bakimEkle">+ Kalem ekle</button>${bakim.length ? '' : '<button class="orta cizgili" data-is="bakimHazir">Hazır liste</button>'}</div>`, bakimUyari > 0)}

      ${bolum('ceza', 'Cezalar (trafik, HGS)', odenmemis, `<p class="ipucu">Cezanın tarih ve saatini gir, o saatte aracı kullanan şoför otomatik bulunur.</p>
        <ul class="liste">${cezalar.map(c => `<li><div><strong>${tl(c.tutar)}</strong> · ${c.tur === 'hgs' ? 'HGS' : c.tur === 'trafik' ? 'Trafik' : 'Diğer'} <span class="rozet ${c.durum === 'odenmedi' ? 'bekliyor' : 'cozuldu'}">${({ odenmedi: 'ödenmedi', odendi: 'ödendi', sofore_yansitildi: 'şoföre yansıtıldı' })[c.durum]}</span><small>${T.tarihSaat(c.zaman)} · ${c.sofor_id ? 'Şoför: <b>' + esc(ad(c.sofor_id)) + '</b>' : 'O saatte araç kimsede değildi'}${c.aciklama ? ' · ' + esc(c.aciklama) : ''}</small><div class="fotoSatir">${T.fotoHtml([c.foto])}</div></div><button class="kucukBtn" data-is="cezaDurum" data-id="${c.id}" data-durum="${c.durum}">Durum</button></li>`).join('') || '<li class="ipucu">Ceza kaydı yok.</li>'}</ul>
        <button class="orta sari" data-is="cezaEkle">+ Ceza ekle</button>`, odenmemis > 0)}

      ${bolum('kayip', 'Kayıp eşya', bekKayip, `<ul class="liste">${kayip.map(k => `<li><div><strong>${esc(k.aciklama)}</strong> <span class="rozet ${k.durum === 'bekliyor' ? 'bekliyor' : 'cozuldu'}">${k.durum === 'bekliyor' ? 'bekliyor' : 'teslim edildi'}</span><small>${T.tarihSaat(k.zaman)} · bulan ${esc(ad(k.bulan))}${k.teslim_notu ? ' · ' + esc(k.teslim_notu) : ''}</small><div class="fotoSatir">${T.fotoHtml([k.foto])}</div></div>${k.durum === 'bekliyor' ? `<button class="kucukBtn yesilBtn" data-is="kayipTeslim" data-id="${k.id}">Teslim</button>` : ''}</li>`).join('') || '<li class="ipucu">Kayıt yok.</li>'}</ul>`, bekKayip > 0)}

      ${bolum('devir', 'Devir geçmişi', '', `<ul class="liste">${devirler.map(d => { const eksik = [...DEVIR_KONTROL.filter(([k]) => d.bas_kontrol && Object.keys(d.bas_kontrol).length && !d.bas_kontrol[k]).map(([, y]) => y)]; return `<li><div><strong>${esc(ad(d.sofor_id))}</strong> · ${T.tarihSaat(d.baslangic)} → ${d.bitis ? T.tarihSaat(d.bitis) : '<b>devam ediyor</b>'}<small>${d.bas_km ?? '—'} → ${d.bit_km ?? '—'} km${d.bit_km && d.bas_km ? ' (' + (d.bit_km - d.bas_km).toLocaleString('tr-TR') + ' km)' : ''} · yakıt ${Sofor.yakitYazi(d.bas_yakit)} → ${Sofor.yakitYazi(d.bit_yakit)}${eksik.length ? ' · <span class="negatif">Eksik: ' + esc(eksik.join(', ')) + '</span>' : ''}${d.bas_not ? '<br>Alırken: ' + esc(d.bas_not) : ''}${d.bit_not ? '<br>Bırakırken: ' + esc(d.bit_not) : ''}</small><div class="fotoSatir">${T.fotoHtml(d.bas_fotolar)}</div>${(d.bit_fotolar || []).length ? `<div class="fotoSatir">${T.fotoHtml(d.bit_fotolar)}</div>` : ''}</div></li>`; }).join('') || '<li class="ipucu">Henüz devir yok.</li>'}</ul>`)}

      ${bolum('gecmis', 'Geçmiş kayıtlar', '', `<p class="ipucu">Seçtiğin tarihler arasındaki tüm kayıtlar: giderler, arızalar, cezalar, devirler, izinler, kayıp eşyalar.</p>
        <div class="gecmisFiltre">
          <select id="gecmisAralik" class="tamSec">${[['son3', 'Son 3 ay'], ['son12', 'Son 12 ay'], ['buyil', 'Bu yıl'], ['gecenyil', 'Geçen yıl'], ['hepsi', 'Tüm kayıtlar'], ['ozel', 'Tarih seçerek']].map(([d, y]) => `<option value="${d}"${gecmisSecim.aralik === d ? ' selected' : ''}>${y}</option>`).join('')}</select>
          <div class="ikili ozelTarih"${gecmisSecim.aralik === 'ozel' ? '' : ' hidden'}><label>Başlangıç<input id="gecmisBas" type="date" value="${esc(gecmisSecim.bas)}"></label><label>Bitiş<input id="gecmisBit" type="date" value="${esc(gecmisSecim.bit)}"></label></div>
          <select id="gecmisTur" class="tamSec">${['hepsi', 'Gider', 'Arıza', 'Ceza', 'Devir', 'İzin', 'Kayıp eşya'].map(t => `<option value="${t}">${t === 'hepsi' ? 'Tüm kayıt türleri' : t}</option>`).join('')}</select>
          <button class="orta sari" data-is="gecmisGoster">Göster</button>
        </div>
        <div id="gecmisSonuc"></div>`)}

      <button class="orta cizgili" data-is="rapor">Araç geçmiş raporu indir</button>
      <button class="orta cizgili tehlike" data-is="aracSil">Aracı sil</button>`;
  }
  kok().addEventListener('change', e => {
    if (e.target.id === 'gecmisAralik') { const o = kok().querySelector('.ozelTarih'); if (o) o.hidden = e.target.value !== 'ozel'; }
  });
  // Fotoğrafa dokununca büyüt
  document.addEventListener('click', e => {
    const i = e.target.closest('img.kucukFoto'); if (!i || !i.src || i.closest('.formDlg')) return;
    const d = document.createElement('dialog'); d.className = 'fotoBuyuk'; d.innerHTML = `<img src="${i.src}" alt="fotoğraf"><form method="dialog"><button class="orta sari">Kapat</button></form>`;
    document.body.appendChild(d); d.addEventListener('close', () => d.remove()); d.showModal();
  });

  // ---------- Eylemler ----------
  kok().addEventListener('click', async e => {
    const b = e.target.closest('[data-is]'); if (!b) return;
    const is = b.dataset.is, id = b.dataset.id;
    try {
      const sonra = await eylem(is, id, b);
      if (sonra !== false) setTimeout(ciz, 700);
    } catch (x) { hata(x); }
  });
  $('#plakaMenu').addEventListener('click', async e => { if (e.target.closest('[data-is="aracEkle"]')) { $('#plakaMenu').hidden = true; await aracEkle(); } });
  async function aracEkle() {
    if (abone && abone.durum !== 'yonetici') {
      const engel = abone.durum === 'bitti' || abone.durum === 'ek_sure' ? 'Aboneliğin süresi dolmuş. Yeni araç eklemek için aboneliğini yenile.' : abone.arac_sayisi >= abone.arac_limiti ? `Paketin ${abone.arac_limiti} araçla sınırlı. Daha fazla araç eklemek için paketini yükselt.` : null;
      if (engel) { await T.form({ baslik: 'Araç eklenemiyor', aciklama: engel, ust: abone.odeme_bilgisi ? `<div class="bilgiKutu odemeBilgi">${esc(abone.odeme_bilgisi)}</div>` : '', alanlar: [], kaydet: 'Tamam' }); return false; }
    }
    const a = await Ana.aracEkleForm(); if (a) { await aracYenile(); await aboneYukle(); sec(a.id); } return false;
  }

  const guncelle = (tablo, id, veri, anahtar = 'id') => T.kuyrugaEkle({ tablo, tur: 'update', esit: { [anahtar]: id }, veri });
  async function eylem(is, id, b) {
    const A = secili;
    switch (is) {
      case 'aracEkle': return aracEkle();
      case 'onay': {
        const { data: p } = await sb.from('kira_odemeleri').select('*').eq('id', id).maybeSingle();
        if (p) {
          const { data: ayni } = await sb.from('kira_odemeleri').select('tutar, tarih').eq('arac_id', p.arac_id).eq('sofor_id', p.sofor_id).eq('durum', 'onaylandi').eq('tutar', p.tutar).gte('tarih', new Date(Date.parse(p.tarih) - 2 * 864e5).toISOString());
          if (ayni && ayni.length && !(await T.onayla(`Bu şoförden ${T.tarihSaat(ayni[0].tarih)} tarihinde aynı tutarda (${tl(p.tutar)}) onaylı bir ödeme zaten kayıtlı. Bu aynı ödemeyse Reddet demelisin, yoksa iki kez sayılır. Yine de onaylansın mı?`, 'Evet, ayrı ödeme'))) return false;
        }
        return guncelle('kira_odemeleri', id, { durum: 'onaylandi' });
      }
      case 'ret': return guncelle('kira_odemeleri', id, { durum: 'reddedildi' });
      case 'odemeSil': if (await T.onayla('Bu ödeme kaydı silinsin mi?', 'Sil')) return T.kuyrugaEkle({ tablo: 'kira_odemeleri', tur: 'delete', esit: { id } }); return false;
      case 'odemeAl': {
        const { data: bek } = await sb.from('kira_odemeleri').select('tutar').eq('arac_id', b.dataset.arac).eq('sofor_id', b.dataset.sofor).eq('durum', 'bekliyor');
        if (bek && bek.length && !(await T.onayla(`Bu şoförün onay bekleyen ${bek.length} ödeme bildirimi var (${bek.map(x => tl(x.tutar)).join(', ')}). Aynı ödemeyse onu onaylaman yeterli; burada tekrar girersen iki kez sayılır. Yine de ayrı bir ödeme olarak girilsin mi?`, 'Evet, ayrı ödeme'))) return false;
        const v = await T.form({ baslik: 'Elden ödeme gir', aciklama: 'Şoförün uygulamadan bildirmediği bir ödemeyi kaydeder. Onaylı olarak eklenir ve borçtan düşülür.', alanlar: [{ ad: 'tutar', etiket: 'Tutar (₺)', tur: 'sayi', zorunlu: true }, { ad: 'aciklama', etiket: 'Not' }] });
        if (!v || !(v.tutar > 0)) return false;
        return T.kuyrugaEkle({ tablo: 'kira_odemeleri', tur: 'insert', veri: { id: T.uuid(), arac_id: b.dataset.arac, sofor_id: b.dataset.sofor, tutar: v.tutar, aciklama: v.aciklama || null, durum: 'onaylandi' } });
      }
      case 'kiraTutar': {
        const v = await T.form({ baslik: 'Vardiya başı kira', aciklama: 'Bundan sonraki vardiyalar bu tutarla yazılır. Geçmiş vardiyalar değişmez.', alanlar: [{ ad: 't', etiket: 'Tutar (₺)', tur: 'sayi', zorunlu: true, deger: b.dataset.tutar }] });
        if (!v) return false; return guncelle('arac_soforleri', id, { kira_tutari: v.t });
      }
      case 'vardiyaKira': {
        const v = await T.form({ baslik: 'Bu vardiyanın kirası', alanlar: [{ ad: 't', etiket: 'Tutar (₺)', tur: 'sayi', zorunlu: true, deger: b.dataset.tutar }] });
        if (!v) return false; return guncelle('vardiya_kiralari', id, { tutar: v.t }, 'vardiya_id');
      }
      case 'giderEkle': return giderEkle();
      case 'giderSil': if (await T.onayla('Bu gider silinsin mi?', 'Sil')) return T.kuyrugaEkle({ tablo: 'sahip_giderleri', tur: 'delete', esit: { id } }); return false;
      case 'muhasebe': await muhasebe(); return false;
      case 'aracDuzenle': {
        const a = arac();
        const v = await T.form({ baslik: 'Araç bilgileri', alanlar: [
          { ad: 'plaka', etiket: 'Plaka', zorunlu: true, deger: a.plaka }, { ad: 'marka', etiket: 'Marka', deger: a.marka }, { ad: 'model', etiket: 'Model', deger: a.model },
          { ad: 'yil', etiket: 'Model yılı', tur: 'sayi', adim: 1, deger: a.yil }, { ad: 'km_son', etiket: 'Güncel km', tur: 'sayi', adim: 1, deger: a.km_son },
          { ad: 'muayene_tarihi', etiket: 'Muayene bitiş', tur: 'tarih', deger: a.muayene_tarihi }, { ad: 'sigorta_tarihi', etiket: 'Trafik sigortası bitiş', tur: 'tarih', deger: a.sigorta_tarihi },
          { ad: 'kasko_tarihi', etiket: 'Kasko bitiş', tur: 'tarih', deger: a.kasko_tarihi }] });
        if (!v) return false;
        const veri = { plaka: v.plaka.toLocaleUpperCase('tr-TR'), marka: v.marka || null, model: v.model || null, yil: v.yil || null, km_son: v.km_son || 0, muayene_tarihi: v.muayene_tarihi || null, sigorta_tarihi: v.sigorta_tarihi || null, kasko_tarihi: v.kasko_tarihi || null };
        const { error } = await sb.from('araclar').update(veri).eq('id', A); if (error) throw error;
        Object.assign(a, veri); basCiz(); return true;
      }
      case 'davet': case 'davetYedek': {
        const yedek = is === 'davetYedek';
        const v = await T.form({ baslik: yedek ? 'Yedek şoför davet et' : 'Şoför davet et', aciklama: 'Bir kod oluşturacağım. Şoför uygulamada hesap açıp bu kodu girince araca bağlanır. Kod 7 gün geçerli, tek kullanımlık.',
          alanlar: [{ ad: 'kira', etiket: 'Vardiya başı kira (₺)', tur: 'sayi', zorunlu: true }, ...(yedek ? [{ ad: 'bitis', etiket: 'Yedeklik bitiş tarihi', tur: 'tarih', zorunlu: true }] : [])], kaydet: 'Kod oluştur' });
        if (!v) return false;
        const { data, error } = await sb.rpc('davet_olustur', { p_arac: A, p_kira: v.kira, p_gecici: yedek, p_gecici_bitis: yedek ? v.bitis : null });
        if (error) throw error;
        const link = Rapor.uygulamaAdresi() + '?davet=' + encodeURIComponent(data);
        await Rapor.qrGoster({ baslik: `Davet kodu: ${data}`, aciklama: `Şoför telefonunun kamerasıyla bu QR'ı okutsun ya da bağlantıyı açsın. Hesap açınca ${plakasi(A)} aracına kod kendiliğinden girilir. Kod 7 gün geçerli, tek kullanımlık.`,
          metin: link, dosya: `davet-${plakasi(A).replace(/\s+/g, '')}-${data}`,
          kart: { ust: 'ŞOFÖR DAVETİ', baslik: plakasi(A), alt: [`Davet kodun: ${data}`, 'Hesap aç, araca otomatik bağlan.'], maddeler: ['Fotoğraflı araç teslim alma / etme', 'Kira ödemesi ve borç takibi', 'Müşteri noktaları haritası', 'Sefer ve kazanç takibi', 'Arıza ve kayıp eşya bildirimi'], cagri: ['Kameranla', 'okut,', 'araca katıl'], vurgu: 'Kod: ' + data },
          paylasMetni: `Taksi Rehberi davetin: ${plakasi(A)} aracı. Bu bağlantıyı aç, hesap aç ve araca otomatik katıl (kod: ${data}): ${link}` });
        return true;
      }
      case 'davetSil': { const { error } = await sb.from('davetler').delete().eq('kod', id); if (error) throw error; return true; }
      case 'soforCikar': if (!(await T.onayla('Şoför bu araçtan çıkarılsın mı? Geçmiş kayıtları silinmez.', 'Çıkar'))) return false; return guncelle('arac_soforleri', id, { aktif: false, bitis: new Date().toISOString() });
      case 'soforGeri': return guncelle('arac_soforleri', id, { aktif: true, bitis: null });
      case 'vardiyaTipi': {
        const v = await T.form({ baslik: 'Şoförün vardiya saatleri', alanlar: [{ ad: 'bas', etiket: 'Başlangıç', tur: 'saat', zorunlu: true, deger: b.dataset.bas }, { ad: 'bit', etiket: 'Bitiş', tur: 'saat', zorunlu: true, deger: b.dataset.bit }] });
        if (!v || !v.bas || !v.bit || v.bas === v.bit) return false;
        return guncelle('arac_soforleri', id, { vardiya_bas: v.bas, vardiya_bit: v.bit });
      }
      case 'izinOnay': {
        const v = await T.form({ baslik: 'İzni onayla', alanlar: [{ ad: 'yedek', etiket: 'Yedek şoför / not (isteğe bağlı)' }], kaydet: 'Onayla' });
        if (!v) return false; return guncelle('izinler', id, { durum: 'onaylandi', yedek_not: v.yedek || null });
      }
      case 'izinRet': return guncelle('izinler', id, { durum: 'reddedildi' });
      case 'arizaCoz': {
        const v = await T.form({ baslik: 'Arıza çözüldü', alanlar: [{ ad: 'not', etiket: 'Ne yapıldı?' }, { ad: 'masraf', etiket: 'Masraf (₺, varsa gidere eklenir)', tur: 'sayi' }], kaydet: 'Kaydet' });
        if (!v) return false;
        await guncelle('arizalar', id, { durum: 'cozuldu', cozum_notu: v.not || null });
        if (v.masraf > 0) await T.kuyrugaEkle({ tablo: 'sahip_giderleri', tur: 'insert', veri: { id: T.uuid(), arac_id: A, sahip_id: uid(), tur: 'Bakım', tutar: v.masraf, tarih: T.bugunStr(), km: arac().km_son, aciklama: 'Arıza: ' + (v.not || '') } });
        return true;
      }
      case 'bakimEkle': {
        const v = await T.form({ baslik: 'Bakım kalemi', aciklama: 'Km ya da ay aralığından en az birini gir.', alanlar: [
          { ad: 'ad', etiket: 'Ad (ör. Yağ değişimi)', zorunlu: true }, { ad: 'aralik_km', etiket: 'Kaç km\'de bir', tur: 'sayi', adim: 1 }, { ad: 'aralik_ay', etiket: 'Kaç ayda bir', tur: 'sayi', adim: 1 },
          { ad: 'son_km', etiket: 'En son kaç km\'de yapıldı', tur: 'sayi', adim: 1, deger: arac().km_son }, { ad: 'son_tarih', etiket: 'En son tarih', tur: 'tarih', deger: T.bugunStr() }] });
        if (!v) return false;
        return T.kuyrugaEkle({ tablo: 'bakim_kalemleri', tur: 'insert', veri: { id: T.uuid(), arac_id: A, ad: v.ad, aralik_km: v.aralik_km || null, aralik_ay: v.aralik_ay || null, son_km: v.son_km ?? null, son_tarih: v.son_tarih || null } });
      }
      case 'bakimHazir': {
        const km = arac().km_son || 0, bugun = T.bugunStr();
        const l = [['Motor yağı ve filtre', 10000, 12], ['Hava filtresi', 20000, 12], ['Polen filtresi', 15000, 12], ['Fren balatası', 30000, null], ['Lastik rotasyonu', 10000, null], ['Triger seti', 90000, 60], ['Antifriz', null, 24], ['Klima gazı', null, 24]];
        return T.kuyrugaEkle({ tablo: 'bakim_kalemleri', tur: 'insert', veri: l.map(([ad, k, ay]) => ({ id: T.uuid(), arac_id: A, ad, aralik_km: k, aralik_ay: ay, son_km: km, son_tarih: bugun })) }).then(() => toast('Hazır liste eklendi. Son yapılış km\'lerini "Yapıldı" ile güncelleyebilirsin.'));
      }
      case 'bakimYapildi': {
        const v = await T.form({ baslik: 'Bakım yapıldı', alanlar: [{ ad: 'km', etiket: 'Km', tur: 'sayi', adim: 1, zorunlu: true, deger: arac().km_son }, { ad: 'tarih', etiket: 'Tarih', tur: 'tarih', zorunlu: true, deger: T.bugunStr() }, { ad: 'masraf', etiket: 'Masraf (₺, varsa gidere eklenir)', tur: 'sayi' }, { ad: 'fis', etiket: 'Fiş / fatura', tur: 'foto' }] });
        if (!v) return false;
        await guncelle('bakim_kalemleri', id, { son_km: v.km, son_tarih: v.tarih });
        if (v.masraf > 0) {
          const ad = (b.closest('li').querySelector('strong') || {}).textContent || 'Bakım';
          const f = v.fis[0] ? await T.fotoHazirla(v.fis[0], `kisi/${uid()}/fis`) : null;
          await T.kuyrugaEkle({ tablo: 'sahip_giderleri', tur: 'insert', fotolar: f ? [f] : [], veri: { id: T.uuid(), arac_id: A, sahip_id: uid(), tur: 'Bakım', tutar: v.masraf, tarih: v.tarih, km: v.km, aciklama: ad, fis_foto: f } });
        }
        return true;
      }
      case 'bakimSil': if (await T.onayla('Bakım kalemi silinsin mi?', 'Sil')) return T.kuyrugaEkle({ tablo: 'bakim_kalemleri', tur: 'delete', esit: { id } }); return false;
      case 'cezaEkle': {
        const v = await T.form({ baslik: 'Ceza ekle', alanlar: [
          { ad: 'tur', etiket: 'Tür', tur: 'secim', secenekler: [['trafik', 'Trafik cezası'], ['hgs', 'HGS / OGS geçiş cezası'], ['diger', 'Diğer']] },
          { ad: 'zaman', etiket: 'Cezanın tarihi ve saati', tur: 'zaman', zorunlu: true }, { ad: 'tutar', etiket: 'Tutar (₺)', tur: 'sayi', zorunlu: true },
          { ad: 'aciklama', etiket: 'Açıklama (ör. hız, kırmızı ışık)' }, { ad: 'foto', etiket: 'Ceza tutanağı fotoğrafı', tur: 'foto' }] });
        if (!v) return false;
        const f = v.foto[0] ? await T.fotoHazirla(v.foto[0], `arac/${A}/ceza`) : null;
        await T.kuyrugaEkle({ tablo: 'cezalar', tur: 'insert', fotolar: f ? [f] : [], veri: { id: T.uuid(), arac_id: A, tur: v.tur, zaman: new Date(v.zaman).toISOString(), tutar: v.tutar, aciklama: v.aciklama || null, foto: f } });
        toast('Ceza eklendi, şoför otomatik bulunacak'); return true;
      }
      case 'cezaDurum': {
        const v = await T.form({ baslik: 'Ceza durumu', alanlar: [{ ad: 'd', etiket: 'Durum', tur: 'secim', deger: b.dataset.durum, secenekler: [['odenmedi', 'Ödenmedi'], ['odendi', 'Ödendi'], ['sofore_yansitildi', 'Şoföre yansıtıldı']] }] });
        if (!v) return false; return guncelle('cezalar', id, { durum: v.d });
      }
      case 'kayipTeslim': {
        const v = await T.form({ baslik: 'Teslim edildi', alanlar: [{ ad: 'not', etiket: 'Kime, nasıl teslim edildi?', zorunlu: true }] });
        if (!v) return false; return guncelle('kayip_esyalar', id, { durum: 'teslim_edildi', teslim_notu: v.not });
      }
      case 'rapor': await rapor(); return false;
      case 'tanitimQr':
        await Rapor.qrGoster({ baslik: 'Taksi Rehberi', aciklama: 'Müşteri telefonunun kamerasıyla okutsun. Doğrudan hesap açma ekranı açılır, 60 gün ücretsiz dener.',
          metin: Rapor.uygulamaAdresi() + '?kayit=1', dosya: 'taksi-rehberi-tanitim', kart: true,
          paylasMetni: 'Taksi Rehberi: kira, devir, bakım, ceza ve kazanç takibi tek uygulamada. 60 gün ücretsiz dene: ' + Rapor.uygulamaAdresi() + '?kayit=1' });
        return false;
      case 'yonetimAc': sekme = 'yonetim'; await ciz(); return false;
      case 'yonetimGeri': sekme = 'hesap'; sekmeIsaretle(); await ciz(); return false;
      case 'odemeBilgiDuzenle': {
        const v = await T.form({ baslik: 'Ödeme bilgisi', aciklama: 'Sahiplerin abonelik ekranında ve süre bitince gördüğü yazı. IBAN, telefon, WhatsApp gibi.', alanlar: [{ ad: 'd', etiket: 'Metin', tur: 'yazi', zorunlu: true, deger: abone && abone.odeme_bilgisi }] });
        if (!v) return false;
        const { error } = await sb.rpc('yonetici_ayar', { p_anahtar: 'odeme_bilgisi', p_deger: v.d }); if (error) throw error;
        abone.odeme_bilgisi = v.d; await ciz(); return false;
      }
      case 'aboneUzat': case 'aboneDuzenle': {
        const x = yonetimListe.find(r => r.sahip_id === id); if (!x) return false;
        let yeni = { bitis: x.bitis, limit: x.arac_limiti, deneme: x.deneme, notlar: x.notlar || '' };
        if (is === 'aboneUzat') {
          const t = new Date(Math.max(Date.parse(x.bitis + 'T12:00'), Date.now())); t.setFullYear(t.getFullYear() + 1);
          if (!(await T.onayla(`${x.ad || x.eposta} için abonelik 1 yıl uzatılsın mı? Yeni bitiş: ${T.tarih(t)}`, '1 yıl uzat'))) return false;
          yeni.bitis = t.toLocaleDateString('sv-SE'); yeni.deneme = false;
          yeni.notlar = (yeni.notlar ? yeni.notlar + '\n' : '') + `${T.tarih(new Date())}: 1 yıl uzatıldı`;
        } else {
          const v = await T.form({ baslik: x.ad || x.eposta, aciklama: x.eposta, alanlar: [
            { ad: 'bitis', etiket: 'Abonelik bitiş tarihi', tur: 'tarih', zorunlu: true, deger: x.bitis },
            { ad: 'limit', etiket: 'Araç sınırı', tur: 'sayi', adim: 1, zorunlu: true, deger: x.arac_limiti },
            { ad: 'deneme', etiket: 'Hâlâ deneme sürümünde', tur: 'onay', deger: x.deneme },
            { ad: 'notlar', etiket: 'Notlar (ödeme, telefon…)', tur: 'yazi', deger: x.notlar }] });
          if (!v) return false;
          yeni = { bitis: v.bitis, limit: Math.max(0, Math.round(v.limit || 0)), deneme: v.deneme, notlar: v.notlar };
        }
        const { error } = await sb.rpc('yonetici_abonelik', { p_sahip: id, p_bitis: yeni.bitis, p_limit: yeni.limit, p_deneme: yeni.deneme, p_notlar: yeni.notlar || null });
        if (error) throw error; toast('Abonelik güncellendi'); await ciz(); return false;
      }
      case 'gecmisGoster':
        gecmisSecim = { aralik: $('#gecmisAralik').value, bas: $('#gecmisBas').value, bit: $('#gecmisBit').value };
        await gecmisGoster(); return false;
      case 'aracSil': {
        const a = arac();
        const v = await T.form({ baslik: 'Aracı sil', aciklama: `${a.plaka} ve ona ait TÜM kayıtlar (vardiyalar, kira, giderler, fotoğraf kayıtları) kalıcı olarak silinir. Geri alınamaz. Onaylamak için plakayı yaz.`, alanlar: [{ ad: 'p', etiket: 'Plaka', zorunlu: true }], kaydet: 'Kalıcı olarak sil' });
        if (!v) return false;
        if (v.p.replace(/\s/g, '').toLocaleUpperCase('tr-TR') !== a.plaka.replace(/\s/g, '')) { toast('Plaka eşleşmedi, silinmedi'); return false; }
        const { error } = await sb.from('araclar').delete().eq('id', A); if (error) throw error;
        await aracYenile(); toast('Araç silindi');
        if (!araclar.length) { await Ana.rolleriYukle(); Ana.acilis(); return false; }
        sec(araclar[0].id); return false;
      }
      case 'bildirimIzni': {
        if (!('Notification' in window)) { toast('Bu tarayıcı bildirim desteklemiyor'); return false; }
        const r = await Notification.requestPermission(); toast(r === 'granted' ? 'Bildirimler açık' : 'İzin verilmedi'); return false;
      }
      case 'adDegistir': {
        const v = await T.form({ baslik: 'Adın', alanlar: [{ ad: 'ad', etiket: 'Ad soyad', zorunlu: true, deger: durum.profil.ad }] });
        if (!v) return false;
        const { error } = await sb.from('profiller').update({ ad: v.ad }).eq('id', uid()); if (error) throw error;
        durum.profil.ad = v.ad; return true;
      }
      case 'daveteKatil': if (await Ana.daveteKatilForm()) { await Ana.rolleriYukle(); Ana.modAc('sofor'); } return false;
      case 'soforMod': Ana.modAc('sofor'); return false;
    }
    return false;
  }

  // ---------- Yönetici paneli ----------
  let yonetimListe = [];
  async function yonetim() {
    const { data, error } = await sb.rpc('yonetici_liste');
    if (error) throw error;
    yonetimListe = data || [];
    const bugun = T.bugunStr();
    const durumu = x => x.bitis < bugun ? (T.gunKaldi(x.bitis) >= -7 ? ['ekSure', 'ek sürede'] : ['bitti', 'bitti']) : x.deneme ? ['deneme', 'deneme'] : ['aktif', 'aktif'];
    const say = { aktif: 0, deneme: 0, ekSure: 0, bitti: 0 }; let arac = 0;
    for (const x of yonetimListe) { say[durumu(x)[0]]++; arac += x.arac_sayisi; }
    kok().innerHTML = `
      <button class="kucukBtn" data-is="yonetimGeri">‹ Hesaba dön</button>
      <h2 class="yonetimBaslik">Yönetici paneli</h2>
      <div class="ozetIzgara">
        <div><b>${yonetimListe.length}</b><span>sahip</span></div><div><b>${arac}</b><span>araç</span></div>
        <div><b>${say.aktif}</b><span>ücretli</span></div><div><b>${say.deneme}</b><span>denemede</span></div>
        <div class="${say.ekSure ? 'uyariYazi' : ''}"><b>${say.ekSure}</b><span>ek sürede</span></div><div class="${say.bitti ? 'negatif' : ''}"><b>${say.bitti}</b><span>bitti</span></div>
      </div>
      <div class="kart"><div class="satir"><strong>Ödeme bilgisi</strong><button class="kucukBtn" data-is="odemeBilgiDuzenle">Düzenle</button></div><div class="bilgiKutu odemeBilgi">${esc(abone && abone.odeme_bilgisi || '')}</div><p class="ipucu">Sahipler bu yazıyı abonelik ekranında ve süre bitince görür.</p></div>
      <button class="orta sari" data-is="tanitimQr">${ikon('qr')}<span>Müşteriye göster (QR)</span></button>
      <h3>Sahipler</h3>
      ${yonetimListe.map(x => { const [d, dy] = durumu(x); const k = T.gunKaldi(x.bitis); return `<div class="kart aboneKart ${d}">
        <div class="satir"><strong>${esc(x.ad || 'İsimsiz')}</strong><span class="rozet ${d === 'aktif' ? 'cozuldu' : d === 'deneme' ? 'bekliyor' : 'acik'}">${dy}</span></div>
        <div class="kucuk">${esc(x.eposta || '')}${x.plakalar ? ' · ' + esc(x.plakalar) : ''}</div>
        <div class="satir kucuk"><span>Araç ${x.arac_sayisi} / ${x.arac_limiti}</span><span>Bitiş ${T.tarih(x.bitis)} (${k < 0 ? -k + ' gün geçti' : k + ' gün kaldı'})</span></div>
        <div class="satir kucuk"><span>Kayıt ${T.tarih(x.kayit)}</span><span>Son giriş ${x.son_giris ? T.tarihSaat(x.son_giris) : '—'}</span></div>
        ${x.notlar ? `<div class="kucuk notlar">${esc(x.notlar)}</div>` : ''}
        <div class="ikili"><button class="orta sari" data-is="aboneUzat" data-id="${x.sahip_id}">+1 yıl</button><button class="orta cizgili" data-is="aboneDuzenle" data-id="${x.sahip_id}">Düzenle</button></div>
      </div>`; }).join('') || '<p class="ipucu">Henüz senden başka araç sahibi yok.</p>'}`;
  }

  // ---------- HESAP ----------
  function hesap() {
    const r = Ana.roller();
    kok().innerHTML = `
      <div class="kart"><div class="satir"><strong>${esc(durum.profil.ad || 'İsimsiz')}</strong><span class="kucuk">${esc(durum.kullanici.email || '')}</span></div>
        <button class="orta cizgili" data-is="adDegistir">Adımı değiştir</button></div>
      ${abone && abone.durum !== 'yonetici' ? `<h3>Aboneliğim</h3>
      <div class="kart">
        <div class="satir"><span>Paket</span><strong>${abone.deneme ? 'Ücretsiz deneme' : 'Yıllık abonelik'}</strong></div>
        <div class="satir"><span>Araç</span><strong>${abone.arac_sayisi} / ${abone.arac_limiti}</strong></div>
        <div class="satir"><span>Bitiş</span><strong class="${abone.kalan_gun < 0 ? 'negatif' : abone.kalan_gun <= 15 ? 'uyariYazi' : ''}">${T.tarih(abone.bitis)} · ${abone.kalan_gun < 0 ? -abone.kalan_gun + ' gün geçti' : abone.kalan_gun + ' gün kaldı'}</strong></div>
        ${abone.durum === 'ek_sure' ? '<p class="uyariYazi">Ek süredesin. Süre bitince kayıtlar sadece görüntülenebilir.</p>' : abone.durum === 'bitti' ? '<p class="negatif">Abonelik bitti. Kayıtlar sadece görüntülenebilir.</p>' : ''}
        <p class="ipucu">Yenilemek ya da araç sınırını artırmak için:</p>
        <div class="bilgiKutu odemeBilgi">${esc(abone.odeme_bilgisi || '')}</div>
      </div>` : ''}
      ${abone && abone.yonetici ? '<button class="orta" data-is="yonetimAc">' + ikon('ozet') + '<span>Yönetici paneli</span></button>' : ''}
      <button class="orta cizgili" data-is="tanitimQr">${ikon('qr')}<span>Uygulamayı tanıt (QR)</span></button>
      <h3>Araçlarım</h3>
      <div class="aracKartlar">${araclar.map(a => `<button class="aracKart" data-sec="${a.id}"><span class="plaka">${esc(a.plaka)}</span><span>${esc([a.marka, a.model].filter(Boolean).join(' '))}</span></button>`).join('')}</div>
      <button class="orta sari" data-is="aracEkle">+ Araç ekle</button>
      <h3>Diğer</h3>
      <button class="orta cizgili" data-is="bildirimIzni">Bildirimlere izin ver</button>
      ${r.sofor.length ? '<button class="orta cizgili" data-is="soforMod">Şoför ekranına geç</button>' : '<button class="orta cizgili" data-is="daveteKatil">Ben de şoförüm (davet kodu gir)</button>'}
      <button class="orta cizgili cikisBtn">Çıkış yap</button>
      <button class="orta cizgili guncelBtn">Güncellemeyi kontrol et</button>
      <p class="ipucu">Sürüm ${esc(window.SURUM || '')}</p>
      <p class="imza">Powered by <b>PORTAKAL</b></p>
      <p class="ipucu">Bildirimler uygulama açıkken ya da arka planda yakın zamanda açıkken gelir. Telefon uzun süre kilitliyse uygulamayı açınca "Dikkat edilecekler" listesinde görürsün.</p>`;
  }

  // ---------- Tarih aralığı ----------
  function aralikAlanlari(varsayilan = 'hepsi') {
    return [
      { ad: 'aralik', etiket: 'Dönem', tur: 'secim', deger: varsayilan, secenekler: [['hepsi', 'Tüm kayıtlar'], ['son3', 'Son 3 ay'], ['son12', 'Son 12 ay'], ['buyil', 'Bu yıl'], ['gecenyil', 'Geçen yıl'], ['ozel', 'Tarih seçerek']] },
      { ad: 'bas', etiket: 'Başlangıç (Tarih seçerek için)', tur: 'tarih' },
      { ad: 'bit', etiket: 'Bitiş (Tarih seçerek için)', tur: 'tarih', deger: T.bugunStr() },
    ];
  }
  // [bas, bit) döner; bit hariç. Her biri { iso, gun } ya da null
  function aralikCoz(v) {
    const d = new Date(), yil = d.getFullYear();
    const nok = dt => dt ? { iso: dt.toISOString(), gun: dt.toLocaleDateString('sv-SE') } : null;
    const gunSonu = str => { const x = new Date(str + 'T00:00:00'); x.setDate(x.getDate() + 1); return x; };
    switch (v.aralik) {
      case 'son3': return [nok(new Date(yil, d.getMonth() - 3, d.getDate())), null];
      case 'son12': return [nok(new Date(yil - 1, d.getMonth(), d.getDate())), null];
      case 'buyil': return [nok(new Date(yil, 0, 1)), null];
      case 'gecenyil': return [nok(new Date(yil - 1, 0, 1)), nok(new Date(yil, 0, 1))];
      case 'ozel':
        if (!v.bas || !v.bit) { toast('Başlangıç ve bitiş tarihini seç'); return null; }
        if (v.bit < v.bas) { toast('Bitiş, başlangıçtan önce olamaz'); return null; }
        return [nok(new Date(v.bas + 'T00:00:00')), nok(gunSonu(v.bit))];
      default: return [null, null];
    }
  }
  function aralikYazi(v, bas, bit) {
    if (v.aralik === 'hepsi') return 'tüm kayıtlar';
    const son = bit ? new Date(Date.parse(bit.gun + 'T12:00') - 864e5) : new Date();
    return `${bas ? T.tarih(bas.gun) : 'başlangıç'} – ${T.tarih(son)}`;
  }

  // ---------- Geçmiş kayıtlar (uygulama içinde) ----------
  let gecmisSecim = { aralik: 'son3', bas: '', bit: T.bugunStr() };
  async function gecmisGoster() {
    const A = secili, kutu = $('#gecmisSonuc'); if (!kutu) return;
    const ar0 = aralikCoz(gecmisSecim); if (!ar0) return;
    const [bas, bit] = ar0;
    kutu.innerHTML = '<p class="ipucu">Yükleniyor…</p>';
    const tz = (q, k) => { if (bas) q = q.gte(k, bas.iso); if (bit) q = q.lt(k, bit.iso); return q; };
    const tg = (q, k) => { if (bas) q = q.gte(k, bas.gun); if (bit) q = q.lt(k, bit.gun); return q; };
    try {
      const [g, ar, cz, ke, dv, iz, ek] = await Promise.all([
        tg(sb.from('sahip_giderleri').select('*').eq('arac_id', A), 'tarih'),
        tz(sb.from('arizalar').select('*').eq('arac_id', A), 'zaman'),
        tz(sb.from('cezalar').select('*').eq('arac_id', A), 'zaman'),
        tz(sb.from('kayip_esyalar').select('*').eq('arac_id', A), 'zaman'),
        tz(sb.from('vardiyalar').select('*').eq('arac_id', A), 'baslangic'),
        tg(sb.from('izinler').select('*').eq('arac_id', A), 'bas_tarih'),
        ekipHaritasi([A]),
      ]);
      const h = [g, ar, cz, ke, dv, iz].find(r => r.error); if (h) throw h.error;
      const ad = id => ek[id] || '—';
      const olay = [];
      for (const x of g.data) olay.push({ t: Date.parse(x.tarih + 'T12:00'), tur: 'Gider', sinif: '', baslik: `${x.tur} · ${tl(x.tutar)}`, alt: [x.aciklama, x.km ? x.km.toLocaleString('tr-TR') + ' km' : ''].filter(Boolean).join(' · '), foto: [x.fis_foto] });
      for (const x of ar.data) olay.push({ t: Date.parse(x.zaman), tur: 'Arıza', sinif: x.durum === 'acik' ? 'acik' : 'cozuldu', baslik: x.aciklama, alt: `${ad(x.bildiren)} · ${x.durum === 'acik' ? 'açık' : 'çözüldü'}${x.cozum_notu ? ' · ' + x.cozum_notu : ''}`, foto: x.fotolar });
      for (const x of cz.data) olay.push({ t: Date.parse(x.zaman), tur: 'Ceza', sinif: 'bekliyor', baslik: `${x.tur === 'hgs' ? 'HGS' : x.tur === 'trafik' ? 'Trafik' : 'Diğer'} · ${tl(x.tutar)}`, alt: `${x.sofor_id ? ad(x.sofor_id) : 'şoför yok'}${x.aciklama ? ' · ' + x.aciklama : ''}`, foto: [x.foto] });
      for (const x of ke.data) olay.push({ t: Date.parse(x.zaman), tur: 'Kayıp eşya', sinif: '', baslik: x.aciklama, alt: `bulan ${ad(x.bulan)}${x.teslim_notu ? ' · ' + x.teslim_notu : ''}`, foto: [x.foto] });
      for (const x of dv.data) olay.push({ t: Date.parse(x.baslangic), tur: 'Devir', sinif: '', baslik: `${ad(x.sofor_id)} teslim aldı`, alt: `${x.bas_km ?? '—'} → ${x.bit_km ?? '—'} km${x.bitis ? ' · ' + T.tarihSaat(x.bitis) + "'de bıraktı" : ' · devam ediyor'}${x.bas_not ? ' · ' + x.bas_not : ''}${x.bit_not ? ' · ' + x.bit_not : ''}`, foto: [...(x.bas_fotolar || []), ...(x.bit_fotolar || [])] });
      for (const x of iz.data) olay.push({ t: Date.parse(x.bas_tarih + 'T12:00'), tur: 'İzin', sinif: '', baslik: `${ad(x.sofor_id)} · ${T.tarih(x.bas_tarih)} – ${T.tarih(x.bit_tarih)}`, alt: Sofor.durumYazi(x.durum) + (x.yedek_not ? ' · Yedek: ' + x.yedek_not : ''), foto: [] });
      olay.sort((p, q) => q.t - p.t);
      const filtre = $('#gecmisTur') ? $('#gecmisTur').value : 'hepsi';
      const l = filtre === 'hepsi' ? olay : olay.filter(o => o.tur === filtre);
      let sonAy = '';
      kutu.innerHTML = `<p class="ipucu">${l.length} kayıt · ${esc(aralikYazi(gecmisSecim, bas, bit))}</p>`;
      // ul içine yerleştir
      const ul = document.createElement('ul'); ul.className = 'liste zamanCizelgesi';
      sonAy = '';
      ul.innerHTML = l.map(o => {
        const ay = new Date(o.t).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
        const ust = ay !== sonAy ? `<li class="ayBaslik">${esc(ay)}</li>` : ''; sonAy = ay;
        return `${ust}<li><div><strong><span class="rozet ${o.sinif}">${esc(o.tur)}</span> ${esc(o.baslik)}</strong><small>${T.tarihSaat(o.t)}${o.alt ? ' · ' + esc(o.alt) : ''}</small><div class="fotoSatir">${T.fotoHtml(o.foto)}</div></div></li>`;
      }).join('') || '<li class="ipucu">Bu dönemde kayıt yok.</li>';
      kutu.appendChild(ul);
      T.fotolariYukle(kutu);
    } catch (e) { kutu.innerHTML = `<p class="ipucu">Kayıtlar alınamadı: ${esc(e.message || e)}</p>`; }
  }

  // ---------- Araç geçmiş raporu (PDF / JPEG / Excel) ----------
  async function rapor() {
    const a = arac(), A = a.id;
    const v = await T.form({ baslik: 'Araç geçmiş raporu', aciklama: `${a.plaka} için bakım, onarım, arıza ve km geçmişi. Aracı satarken ya da servise giderken kullanabilirsin.`, kaydet: 'İndir', alanlar: [
      ...aralikAlanlari(),
      { ad: 'ne', etiket: 'İndirilecekler', tur: 'cokluonay', deger: { pdf: true }, secenekler: [['pdf', 'PDF'], ['jpeg', 'Görsel (JPEG)'], ['excel', 'Excel tablosu (.xlsx)']] }] });
    if (!v) return;
    const ne = v.ne; if (!ne.pdf && !ne.jpeg && !ne.excel) { toast('Bir şey seçmedin'); return; }
    const ar0 = aralikCoz(v); if (!ar0) return;
    const [bas, bit] = ar0;
    toast('Rapor hazırlanıyor…');
    const tz = (q, k) => { if (bas) q = q.gte(k, bas.iso); if (bit) q = q.lt(k, bit.iso); return q; };
    const tg = (q, k) => { if (bas) q = q.gte(k, bas.gun); if (bit) q = q.lt(k, bit.gun); return q; };
    const [g, ar, bk, dv, cz] = await Promise.all([
      tg(sb.from('sahip_giderleri').select('*').eq('arac_id', A), 'tarih').order('tarih'),
      tz(sb.from('arizalar').select('*').eq('arac_id', A), 'zaman').order('zaman'),
      sb.from('bakim_kalemleri').select('*').eq('arac_id', A).order('ad'),
      tz(sb.from('vardiyalar').select('baslangic, bitis, bas_km, bit_km').eq('arac_id', A), 'baslangic').order('baslangic'),
      tz(sb.from('cezalar').select('zaman, tur, tutar, durum').eq('arac_id', A), 'zaman').order('zaman'),
    ]);
    const donemYazi = aralikYazi(v, bas, bit);
    const hataVar = [g, ar, bk, dv, cz].find(r => r.error); if (hataVar) return hata(hataVar.error);
    const bakimTur = ['Bakım', 'Lastik', 'Yedek parça', 'Kaza / onarım', 'Muayene'];
    const bakimlar = g.data.filter(x => bakimTur.includes(x.tur));
    const bakimTop = bakimlar.reduce((t, x) => t + +x.tutar, 0);
    const ilk = dv.data.find(x => x.bas_km);
    const aracAd = [a.marka, a.model, a.yil].filter(Boolean).join(' ');
    const tarihDurum = t => { if (!t) return 'girilmemiş'; const gk = T.gunKaldi(t); return `${T.tarih(t)} (${gk < 0 ? -gk + ' gün geçti' : gk + ' gün kaldı'})`; };
    // Aylık km
    const aylikKm = {};
    for (const d of dv.data) if (d.bas_km && d.bit_km && d.bit_km > d.bas_km) { const ay = new Date(d.baslangic).toLocaleDateString('sv-SE').slice(0, 7); aylikKm[ay] = (aylikKm[ay] || 0) + (d.bit_km - d.bas_km); }
    const kmL = Object.entries(aylikKm).sort().slice(-12);
    const dosyaAdi = `arac-gecmis-raporu-${a.plaka.replace(/\s+/g, '')}-${v.aralik === 'hepsi' ? 'tum-kayitlar' : (bas ? bas.gun : 'baslangic') + '_' + (bit ? new Date(Date.parse(bit.gun + 'T12:00') - 864e5).toLocaleDateString('sv-SE') : T.bugunStr())}`;
    const bilgi = [['Rapor dönemi', donemYazi], ['Plaka', a.plaka], ['Araç', aracAd || '—'], ['Güncel km', (a.km_son || 0).toLocaleString('tr-TR')],
      ['Takip başlangıcı', ilk ? `${ilk.bas_km.toLocaleString('tr-TR')} km · ${T.tarih(ilk.baslangic)}` : '—'],
      ['Muayene', tarihDurum(a.muayene_tarihi)], ['Trafik sigortası', tarihDurum(a.sigorta_tarihi)], ['Kasko', tarihDurum(a.kasko_tarihi)]];
    if (ne.pdf || ne.jpeg) {
      const tuval = await Rapor.gorsel(dosyaAdi, {
        ust: 'Taksi Rehberi · Araç geçmiş raporu', baslik: a.plaka, alt: `${aracAd ? aracAd + ' · ' : ''}${(a.km_son || 0).toLocaleString('tr-TR')} km · Dönem: ${donemYazi}`,
        kutular: [{ etiket: 'Güncel km', deger: (a.km_son || 0).toLocaleString('tr-TR') }, { etiket: 'Bakım / onarım', deger: tl(bakimTop), alt: bakimlar.length + ' kayıt' }, { etiket: 'Arıza kaydı', deger: String(ar.data.length), alt: ar.data.filter(x => x.durum === 'acik').length + ' açık', ton: 'vurgu' }],
        bolumler: [
          { baslik: 'Araç bilgileri', kolonlar: [{ baslik: 'Kalem', oran: 1.3 }, { baslik: 'Bilgi', oran: 2.7 }], satirlar: bilgi.map(([k, d]) => [k, { yazi: d, renk: /geçti/.test(d) ? '#c62828' : null }]) },
          { baslik: 'Bakım ve onarım geçmişi', kolonlar: [{ baslik: 'Tarih', oran: 1.2 }, { baslik: 'Km', hiza: 'sag', oran: 1 }, { baslik: 'İşlem', oran: 2.6 }, { baslik: 'Tutar', hiza: 'sag', oran: 1.2 }],
            satirlar: bakimlar.map(x => [T.tarih(x.tarih), x.km ? x.km.toLocaleString('tr-TR') : '—', x.tur + (x.aciklama ? ': ' + x.aciklama : ''), tl(x.tutar)]),
            toplam: bakimlar.length ? ['Toplam', '', bakimlar.length + ' işlem', tl(bakimTop)] : null },
          { baslik: 'Periyodik bakım durumu', kolonlar: [{ baslik: 'Kalem', oran: 1.8 }, { baslik: 'Son yapılış', oran: 1.6 }, { baslik: 'Durum', oran: 2 }],
            satirlar: bk.data.map(b => { const d = Sofor.bakimDurum(b, a.km_son); return [b.ad, `${b.son_km != null ? b.son_km.toLocaleString('tr-TR') + ' km' : ''}${b.son_tarih ? ' · ' + T.tarih(b.son_tarih) : ''}`, { yazi: d.yazi, renk: d.kisa === 'GEÇTİ' ? '#c62828' : d.kisa === 'YAKLAŞTI' ? '#b26a00' : '#1b7f3b' }]; }) },
          { baslik: 'Arıza kayıtları', kolonlar: [{ baslik: 'Tarih', oran: 1.2 }, { baslik: 'Arıza', oran: 2.6 }, { baslik: 'Durum', oran: 1.4 }],
            satirlar: ar.data.map(x => [T.tarih(x.zaman), x.aciklama + (x.cozum_notu ? ' → ' + x.cozum_notu : ''), { yazi: x.durum === 'acik' ? 'Açık' : 'Çözüldü', renk: x.durum === 'acik' ? '#c62828' : '#1b7f3b' }]) },
          ...(kmL.length ? [{ baslik: 'Aylık kullanım (km)', cubuk: 1, kolonlar: [{ baslik: 'Ay', oran: 2 }, { baslik: 'Km', hiza: 'sag', oran: 1.5 }], satirlar: kmL.map(([m, k]) => [Rapor.ayAdi(m), { yazi: k.toLocaleString('tr-TR') + ' km', sayi: k }]) }] : []),
        ],
        dipnot: `Dönem: ${donemYazi}. Ceza kayıtları: ${cz.data.length} adet, toplam ${tl(cz.data.reduce((t, x) => t + +x.tutar, 0))}. Bu rapor Taksi Rehberi kayıtlarından hazırlanmıştır.`,
      }, { tuval: true });
      if (ne.jpeg) { const blob = await new Promise(ok => tuval.toBlob(ok, 'image/jpeg', 0.92)); T.indir(dosyaAdi + '.jpg', blob); }
      if (ne.pdf) await Rapor.pdf(dosyaAdi, tuval);
    }
    if (ne.excel) {
      const alt = `${aracAd ? aracAd + ' · ' : ''}Dönem: ${donemYazi} · Rapor tarihi ${T.tarih(new Date())}`;
      await Rapor.excel(dosyaAdi, [
        { ad: 'Araç bilgileri', baslik: `Araç geçmiş raporu — ${a.plaka}`, alt, kolonlar: [{ baslik: 'Kalem', genislik: 22 }, { baslik: 'Bilgi', genislik: 40 }], satirlar: bilgi },
        { ad: 'Bakım ve onarım', baslik: 'Bakım ve onarım geçmişi', alt, toplam: true,
          kolonlar: [{ baslik: 'Tarih', tur: 'tarih' }, { baslik: 'Km', tur: 'sayi', genislik: 11 }, { baslik: 'Tür', genislik: 16 }, { baslik: 'Açıklama', genislik: 34 }, { baslik: 'Tutar', tur: 'para' }],
          satirlar: bakimlar.map(x => [x.tarih, x.km || null, x.tur, x.aciklama || '', +x.tutar]) },
        { ad: 'Bakım durumu', baslik: 'Periyodik bakım durumu', alt,
          kolonlar: [{ baslik: 'Kalem', genislik: 24 }, { baslik: 'Aralık (km)', tur: 'sayi' }, { baslik: 'Aralık (ay)', tur: 'sayi' }, { baslik: 'Son km', tur: 'sayi' }, { baslik: 'Son tarih', tur: 'tarih' }, { baslik: 'Durum', genislik: 30 }],
          satirlar: bk.data.map(b => [b.ad, b.aralik_km, b.aralik_ay, b.son_km, b.son_tarih, Sofor.bakimDurum(b, a.km_son).yazi]) },
        { ad: 'Arızalar', baslik: 'Arıza kayıtları', alt,
          kolonlar: [{ baslik: 'Tarih', tur: 'tarih' }, { baslik: 'Arıza', genislik: 36 }, { baslik: 'Aciliyet', genislik: 11 }, { baslik: 'Durum', genislik: 11 }, { baslik: 'Çözüm', genislik: 30 }],
          satirlar: ar.data.map(x => [x.zaman, x.aciklama, x.aciliyet === 'acil' ? 'Acil' : 'Normal', x.durum === 'acik' ? 'Açık' : 'Çözüldü', x.cozum_notu || '']) },
        { ad: 'Km geçmişi', baslik: 'Vardiya km kayıtları', alt,
          kolonlar: [{ baslik: 'Tarih', tur: 'tarih' }, { baslik: 'Başlangıç km', tur: 'sayi' }, { baslik: 'Bitiş km', tur: 'sayi' }, { baslik: 'Yapılan km', tur: 'sayi', topla: true }], toplam: true,
          satirlar: dv.data.map(d => [d.baslangic, d.bas_km, d.bit_km, d.bas_km && d.bit_km ? d.bit_km - d.bas_km : null]) },
        { ad: 'Cezalar', baslik: 'Ceza kayıtları', alt, toplam: true,
          kolonlar: [{ baslik: 'Tarih', tur: 'tarih' }, { baslik: 'Tür', genislik: 12 }, { baslik: 'Durum', genislik: 18 }, { baslik: 'Tutar', tur: 'para' }],
          satirlar: cz.data.map(c => [c.zaman, c.tur === 'hgs' ? 'HGS' : c.tur === 'trafik' ? 'Trafik' : 'Diğer', ({ odenmedi: 'Ödenmedi', odendi: 'Ödendi', sofore_yansitildi: 'Şoföre yansıtıldı' })[c.durum], +c.tutar]) },
      ]);
    }
  }

  // ---------- Canlı bildirimler ----------
  let kanal = null;
  function canli() {
    if (kanal) return;
    const metin = {
      arizalar: p => [p.aciliyet === 'acil' ? '⚠ ACİL ARIZA' : 'Arıza bildirildi', `${plakasi(p.arac_id)}: ${p.aciklama}`],
      kira_odemeleri: p => p.durum === 'bekliyor' ? ['Kira ödemesi bildirildi', `${plakasi(p.arac_id)}: ${tl(p.tutar)}`] : null,
      izinler: p => ['İzin isteği', `${plakasi(p.arac_id)}: ${p.bas_tarih} – ${p.bit_tarih}`],
      kayip_esyalar: p => ['Kayıp eşya kaydedildi', `${plakasi(p.arac_id)}: ${p.aciklama}`],
      vardiyalar: p => ['Araç teslim alındı', `${plakasi(p.arac_id)} · ${p.bas_km || ''} km`],
    };
    kanal = sb.channel('sahip-' + uid());
    for (const t of Object.keys(metin)) kanal.on('postgres_changes', { event: 'INSERT', schema: 'public', table: t }, p => {
      if (!araclar.some(a => a.id === p.new.arac_id)) return;
      const m = metin[t](p.new); if (m) T.bildirim(m[0], m[1]);
      if (sekme === 'ozet') ciz();
    });
    kanal.subscribe();
  }
  // Uygulama açılışında tarih hatırlatmaları (günde bir)
  function hatirlatmaKontrol() {
    const an = 'sahipHatirlatma' + T.bugunStr();
    if (localStorage.getItem(an)) return;
    localStorage.setItem(an, '1');
    const l = [];
    for (const a of araclar) for (const [k, y] of [['muayene_tarihi', 'muayene'], ['sigorta_tarihi', 'sigorta'], ['kasko_tarihi', 'kasko']]) {
      const g = T.gunKaldi(a[k]); if (g != null && g <= 15) l.push(`${a.plaka} ${y} ${g < 0 ? 'geçti' : g + ' gün'}`);
    }
    if (l.length) T.bildirim('Yaklaşan tarihler', l.join(', '));
  }

  return { baslat };
})();
