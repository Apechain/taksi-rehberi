'use strict';
// Şoför tarafı: araç bağlantısı, devir, kira, arıza, kayıp eşya, izin, ceza, senkron
window.Sofor = (() => {
  const { sb, $, esc, tl, toast, hata, durum } = T;
  let baglar = [], bag = null; // aktif araç bağlantısı
  const R = window.Rehber;
  const uid = () => durum.kullanici.id;
  const kmTl = m => (m / 1000);

  // ---------- Başlat ----------
  async function baslat(b) {
    baglar = b || [];
    const kayitli = localStorage.getItem('soforArac');
    bag = baglar.find(x => x.arac_id === kayitli) || baglar[0] || null;
    R.devirModu = !!bag;
    $('#altArac').hidden = !bag;
    document.querySelector('#alt').classList.toggle('bes', !!bag);
    if (bag) {
      const S = R.durum();
      S.ayar.kiraTip = 'gunluk'; S.ayar.kiraTutar = +bag.kira_tutari || 0;
      if (bag.vardiya_bas) Object.assign(S.ayar, { vardiyaBas: T.saatKisa(bag.vardiya_bas), vardiyaBit: T.saatKisa(bag.vardiya_bit), vardiyaSaat: T.vardiyaSure(bag.vardiya_bas, bag.vardiya_bit), vardiyaTip: T.vardiyaTipi(bag.vardiya_bas) });
      R.kaydet(true);
    }
    R.baslat(); R.ciz();
    senkron().catch(e => console.warn(e));
    canli();
  }

  // ---------- Sunucu ↔ telefon senkronu ----------
  const seferSunucu = s => ({ id: s.id, sofor_id: uid(), arac_id: s.arac || (bag && bag.arac_id) || null, binis: new Date(s.b).toISOString(), inis: s.s ? new Date(s.s).toISOString() : null,
    ucret: s.ucret ?? null, odeme: s.odeme || null, km: s.km ? +(kmTl(s.km)).toFixed(3) : 0, p_lat: s.pLat, p_lng: s.pLng, d_lat: s.dLat ?? null, d_lng: s.dLng ?? null });
  const seferYerel = r => ({ id: r.id, b: Date.parse(r.binis), s: r.inis ? Date.parse(r.inis) : null, ucret: r.ucret != null ? +r.ucret : null, odeme: r.odeme, km: (+r.km || 0) * 1000, pLat: r.p_lat, pLng: r.p_lng, dLat: r.d_lat, dLng: r.d_lng, arac: r.arac_id });
  const uuidMu = x => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
  const giderSunucu = g => ({ id: g.id, sofor_id: uid(), arac_id: (bag && bag.arac_id) || null, tarih: new Date(g.t).toLocaleDateString('sv-SE'), tur: g.tur, tutar: g.tutar, aciklama: g.not || null, fis_foto: g.fis || null });
  const giderYerel = r => ({ id: r.id, t: Date.parse(r.olusturma || (r.tarih + 'T12:00:00')), tur: r.tur, tutar: +r.tutar, not: r.aciklama || '', fis: r.fis_foto });

  async function senkron() {
    if (!navigator.onLine) return;
    const once = new Date(Date.now() - 120 * 864e5).toISOString();
    const [s, g] = await Promise.all([
      sb.from('seferler').select('*').eq('sofor_id', uid()).gte('binis', once),
      sb.from('sofor_giderleri').select('*').eq('sofor_id', uid()).gte('tarih', once.slice(0, 10)),
    ]);
    if (s.error || g.error) return;
    const n = R.birlestir((s.data || []).map(seferYerel), (g.data || []).map(giderYerel));
    if (n) toast(`${n} kayıt sunucudan alındı`);
    // Telefonda olup sunucuda olmayanları gönder
    const sv = new Set((s.data || []).map(x => x.id)), gv = new Set((g.data || []).map(x => x.id));
    const S = R.durum(), sinir = Date.now() - 120 * 864e5;
    const eksikS = S.seferler.filter(x => x.s && x.b > sinir && !sv.has(x.id));
    if (eksikS.length) await T.kuyrugaEkle({ tablo: 'seferler', tur: 'upsert', veri: eksikS.map(seferSunucu) });
    const eksikG = S.giderler.filter(x => uuidMu(x.id) && x.t > sinir && !gv.has(x.id));
    if (eksikG.length) await T.kuyrugaEkle({ tablo: 'sofor_giderleri', tur: 'upsert', veri: eksikG.map(giderSunucu) });
  }

  // ---------- Rehber kancaları ----------
  R.kancalar.sefer = s => { if (durum.kullanici) { if (bag) s.arac = bag.arac_id; T.kuyrugaEkle({ tablo: 'seferler', tur: 'upsert', veri: seferSunucu(s) }); } };
  R.kancalar.seferSil = id => { if (durum.kullanici) T.kuyrugaEkle({ tablo: 'seferler', tur: 'delete', esit: { id } }); };
  R.kancalar.gider = async (g, dosya) => {
    if (!durum.kullanici) return;
    const fotolar = [];
    if (dosya) { g.fis = await T.fotoHazirla(dosya, `kisi/${uid()}/fis`); fotolar.push(g.fis); R.kaydet(true); }
    T.kuyrugaEkle({ tablo: 'sofor_giderleri', tur: 'upsert', veri: giderSunucu(g), fotolar });
  };
  R.kancalar.giderSil = id => { if (durum.kullanici && uuidMu(id)) T.kuyrugaEkle({ tablo: 'sofor_giderleri', tur: 'delete', esit: { id } }); };
  R.kancalar.devir = tur => devir(tur);
  R.kancalar.ayar = async ayar => {
    if (!bag || !durum.kullanici || (ayar.vardiyaBas === T.saatKisa(bag.vardiya_bas) && ayar.vardiyaBit === T.saatKisa(bag.vardiya_bit))) return;
    const { error } = await sb.rpc('vardiya_saatim', { p_arac: bag.arac_id, p_bas: ayar.vardiyaBas, p_bit: ayar.vardiyaBit });
    if (error) toast('Vardiya saatlerin sunucuya kaydedilemedi'); else { bag.vardiya_bas = ayar.vardiyaBas; bag.vardiya_bit = ayar.vardiyaBit; toast('Vardiyan güncellendi: ' + T.vardiyaYazi(ayar.vardiyaBas, ayar.vardiyaBit)); }
  };
  $('#giderFis').addEventListener('change', e => {
    const on = $('#giderFisOn'); on.innerHTML = '';
    const f = e.target.files[0]; if (f) { const i = document.createElement('img'); i.className = 'kucukFoto'; i.src = URL.createObjectURL(f); on.appendChild(i); }
  });

  // ---------- Devir (teslim al / teslim et) ----------
  async function sonVardiyalar(n = 1) {
    const { data } = await sb.from('vardiyalar').select('*').eq('arac_id', bag.arac_id).order('baslangic', { ascending: false }).limit(n);
    return data || [];
  }
  async function devir(tur) {
    if (!bag) return;
    if (tur === 'et' && R.acikSefer()) { toast('Önce açık seferi bitir'); return; }
    let onceki = null, kmSon = bag.arac.km_son || 0;
    try {
      const { data: a } = await sb.from('araclar').select('km_son').eq('id', bag.arac_id).single();
      if (a) kmSon = a.km_son;
      onceki = (await sonVardiyalar(1))[0] || null;
    } catch (e) {}
    const oncekiFoto = onceki ? (onceki.bitis ? onceki.bit_fotolar : onceki.bas_fotolar) : [];
    const ust = tur === 'al' && oncekiFoto && oncekiFoto.length
      ? `<div class="bilgiKutu"><b>Önceki teslimdeki fotoğraflar</b> (karşılaştır):<div class="fotoSatir">${T.fotoHtml(oncekiFoto)}</div>${onceki.bit_not || onceki.bas_not ? `<p>Not: ${esc(onceki.bit_not || onceki.bas_not)}</p>` : ''}</div>` : '';
    const v = await T.form({
      baslik: tur === 'al' ? `${bag.arac.plaka} — Teslim al` : `${bag.arac.plaka} — Teslim et`,
      aciklama: tur === 'al' ? 'Aracı kontrol et, 4 yönden fotoğrafını çek. Önceki şoförle aradaki farkı bu kayıt çözer.' : 'Aracı bırakmadan önce 4 yönden fotoğraf çek.',
      ust,
      alanlar: [
        { ad: 'km', etiket: `Kilometre (son kayıt ${kmSon.toLocaleString('tr-TR')})`, tur: 'sayi', adim: 1, zorunlu: true, deger: kmSon || '' },
        { ad: 'yakit', etiket: 'Yakıt seviyesi', tur: 'yakit', deger: 50 },
        { ad: 'on', etiket: 'Ön', tur: 'foto', zorunlu: true },
        { ad: 'arka', etiket: 'Arka', tur: 'foto', zorunlu: true },
        { ad: 'sol', etiket: 'Sol yan', tur: 'foto', zorunlu: true },
        { ad: 'sag', etiket: 'Sağ yan', tur: 'foto', zorunlu: true },
        { ad: 'kontrol', etiket: 'Kontrol listesi', tur: 'cokluonay', secenekler: DEVIR_KONTROL },
        { ad: 'not', etiket: 'Hasar ya da not (varsa)', tur: 'yazi' },
      ],
      kaydet: tur === 'al' ? 'Teslim aldım' : 'Teslim ettim',
    });
    if (!v) return;
    if (v.km < kmSon - 5 && !(await T.onayla(`Girdiğin km (${v.km}) son kayıttan (${kmSon}) düşük. Yine de kaydedilsin mi?`))) return;
    toast('Fotoğraflar hazırlanıyor…');
    const fotolar = [];
    for (const k of ['on', 'arka', 'sol', 'sag']) if (v[k][0]) fotolar.push(await T.fotoHazirla(v[k][0], `arac/${bag.arac_id}/devir`));
    const zaman = new Date().toISOString();
    if (tur === 'al') {
      const id = T.uuid();
      localStorage.setItem('sunucuVardiya', id);
      await T.kuyrugaEkle({ tablo: 'vardiyalar', tur: 'insert', fotolar, veri: { id, arac_id: bag.arac_id, sofor_id: uid(), baslangic: zaman, bas_km: v.km, bas_yakit: +v.yakit, bas_fotolar: fotolar, bas_kontrol: v.kontrol, bas_not: v.not || null } });
      R.vardiyaBaslat();
      const k = R.konum && R.konum();
      if (k && !R.durum().ayar.teslimLat) { R.teslimNoktasiAyarla(k.lat, k.lng, true); toast('Bu konum teslim noktası olarak kaydedildi'); }
      const eksik = DEVIR_KONTROL.filter(([k]) => !v.kontrol[k]).map(([, y]) => y);
      if (eksik.length) toast('Eksik işaretlendi: ' + eksik.join(', '));
    } else {
      let id = localStorage.getItem('sunucuVardiya');
      if (!id) {
        const { data } = await sb.from('vardiyalar').select('id').eq('arac_id', bag.arac_id).eq('sofor_id', uid()).is('bitis', null).order('baslangic', { ascending: false }).limit(1);
        id = data && data[0] && data[0].id;
      }
      if (id) await T.kuyrugaEkle({ tablo: 'vardiyalar', tur: 'update', esit: { id }, fotolar, veri: { bitis: zaman, bit_km: v.km, bit_yakit: +v.yakit, bit_fotolar: fotolar, bit_kontrol: v.kontrol, bit_not: v.not || null } });
      else toast('Açık vardiya bulunamadı, sadece telefonda kapatıldı');
      localStorage.removeItem('sunucuVardiya');
      if (R.vardiya()) R.vardiyaBitir();
    }
    if (document.querySelector('#v-arac.aktif')) aracCiz();
  }

  // ---------- Araç sekmesi ----------
  document.querySelector('#alt').addEventListener('click', e => { const b = e.target.closest('button'); if (b && b.dataset.v === 'arac') aracCiz(); });

  async function aracCiz() {
    const kok = $('#sAracIcerik');
    if (!bag) { kok.innerHTML = '<p class="ipucu">Bir araca bağlı değilsin. Ayarlar → Davet kodu gir.</p>'; return; }
    const a = bag.arac_id;
    let v;
    try {
      const q = (k, f) => T.oku(`s:${a}:${k}`, f);
      const [arac, ekip, acik, kiralar, odemeler, arizalar, bakim, cezalar, kayip, izinler, devirler] = await Promise.all([
        q('arac', () => sb.from('araclar').select('*').eq('id', a).single()),
        q('ekip', () => sb.rpc('arac_ekibi', { p_arac: a })),
        q('acik', () => sb.from('vardiyalar').select('sofor_id, baslangic').eq('arac_id', a).is('bitis', null).order('baslangic', { ascending: false }).limit(1)),
        q('kira', () => sb.from('vardiya_kiralari').select('tutar, tarih').eq('arac_id', a).eq('sofor_id', uid()).order('tarih', { ascending: false })),
        q('odeme', () => sb.from('kira_odemeleri').select('*').eq('arac_id', a).eq('sofor_id', uid()).order('tarih', { ascending: false })),
        q('ariza', () => sb.from('arizalar').select('*').eq('arac_id', a).order('zaman', { ascending: false }).limit(20)),
        q('bakim', () => sb.from('bakim_kalemleri').select('*').eq('arac_id', a).order('ad')),
        q('ceza', () => sb.from('cezalar').select('*').eq('arac_id', a).eq('sofor_id', uid()).order('zaman', { ascending: false })),
        q('kayip', () => sb.from('kayip_esyalar').select('*').eq('arac_id', a).order('zaman', { ascending: false }).limit(20)),
        q('izin', () => sb.from('izinler').select('*').eq('arac_id', a).eq('sofor_id', uid()).order('bas_tarih', { ascending: false }).limit(10)),
        q('devir', () => sb.from('vardiyalar').select('*').eq('arac_id', a).order('baslangic', { ascending: false }).limit(6)),
      ]);
      v = { arac, ekip, acik, kiralar, odemeler, arizalar, bakim, cezalar, kayip, izinler, devirler };
      try { const r = await sb.rpc('arac_abonelik_durumu', { p_arac: a }); v.abone = r.data; } catch (e) {}
    } catch (e) { kok.innerHTML = '<p class="ipucu">Veriler alınamadı. İnternet bağlantını kontrol et.</p>'; return; }
    const ad = id => (v.ekip.find(x => x.kisi_id === id) || {}).ad || '—';
    const kiraTop = v.kiralar.reduce((t, x) => t + +x.tutar, 0);
    const odenen = v.odemeler.filter(x => x.durum === 'onaylandi').reduce((t, x) => t + +x.tutar, 0);
    const bekleyen = v.odemeler.filter(x => x.durum === 'bekliyor').reduce((t, x) => t + +x.tutar, 0);
    const borc = kiraTop - odenen;
    const simdi = v.acik[0];
    kok.innerHTML = `
      ${baglar.length > 1 ? `<select id="sAracSec" class="tamSec">${baglar.map(b => `<option value="${b.arac_id}"${b === bag ? ' selected' : ''}>${esc(b.arac.plaka)}</option>`).join('')}</select>` : ''}
      <div class="plakaKart"><span class="plaka">${esc(v.arac.plaka)}</span><span>${esc([v.arac.marka, v.arac.model].filter(Boolean).join(' '))}</span></div>
      ${v.abone === 'bitti' ? '<div class="abonelikBant bitti"><b>Bu aracın aboneliği sona erdi.</b> Kayıtları görebilirsin ama yeni devir, kira ya da arıza kaydı girilemiyor. Araç sahibine haber ver.</div>' : v.abone === 'ek_sure' ? '<div class="abonelikBant ekSure"><b>Aracın aboneliği bitti, ek süredesin.</b> Birkaç gün içinde yenilenmezse yeni kayıt girilemeyecek. Araç sahibine haber ver.</div>' : ''}
      <div class="kart">
        <div class="satir"><span>Şu an</span><strong>${simdi ? esc(ad(simdi.sofor_id)) + ' · ' + T.tarihSaat(simdi.baslangic) + "'den beri" : 'Kimsede değil'}</strong></div>
        <div class="satir"><span>Vardiyam</span><strong>${esc(T.vardiyaYazi(bag.vardiya_bas, bag.vardiya_bit) || '—')}</strong></div>
        <div class="satir"><span>Kilometre</span><strong>${(v.arac.km_son || 0).toLocaleString('tr-TR')}</strong></div>
        ${tarihSatir('Muayene', v.arac.muayene_tarihi)}${tarihSatir('Trafik sigortası', v.arac.sigorta_tarihi)}${tarihSatir('Kasko', v.arac.kasko_tarihi)}
      </div>

      <h3>Kiram</h3>
      <div class="kart">
        <div class="net"><span>Borcum</span><strong class="${borc > 0 ? 'negatif' : ''}">${tl(borc)}</strong><small>Vardiya başı ${tl(bag.kira_tutari)} · ${v.kiralar.length} vardiya · onaylı ödeme ${tl(odenen)}${bekleyen ? ` · onay bekleyen ${tl(bekleyen)}` : ''}</small></div>
        <button class="orta sari" data-is="odeme">${ikon('cuzdan')}<span>Kira ödedim</span></button>
        <ul class="liste">${v.odemeler.slice(0, 8).map(o => `<li><div><strong>${tl(o.tutar)}</strong> <span class="rozet ${o.durum}">${durumYazi(o.durum)}</span><small>${T.tarihSaat(o.tarih)}${o.aciklama ? ' · ' + esc(o.aciklama) : ''}</small></div>${o.durum === 'bekliyor' ? `<button class="sil" data-is="odemeSil" data-id="${o.id}" aria-label="Sil">✕</button>` : ''}</li>`).join('')}</ul>
      </div>

      <div class="ikili">
        <button class="orta kirmiziBtn" data-is="ariza">${ikon('uyari')}<span>Arıza bildir</span></button>
        <button class="orta" data-is="kayip">${ikon('canta')}<span>Kayıp eşya</span></button>
      </div>
      <button class="orta cizgili" data-is="izin">${ikon('takvim')}<span>İzin iste</span></button>

      ${v.arizalar.length ? `<h3>Arızalar</h3><ul class="liste">${v.arizalar.map(x => `<li><div><strong>${esc(x.aciklama)}</strong> <span class="rozet ${x.durum}">${x.durum === 'acik' ? (x.aciliyet === 'acil' ? 'ACİL · açık' : 'açık') : 'çözüldü'}</span><small>${T.tarihSaat(x.zaman)} · ${esc(ad(x.bildiren))}${x.cozum_notu ? ' · ' + esc(x.cozum_notu) : ''}</small><div class="fotoSatir">${T.fotoHtml(x.fotolar)}</div></div></li>`).join('')}</ul>` : ''}

      ${v.bakim.length ? `<h3>Bakım durumu</h3><ul class="liste">${v.bakim.map(b => { const d = bakimDurum(b, v.arac.km_son); return `<li><div><strong>${esc(b.ad)}</strong><small>${esc(d.yazi)}</small></div><span class="rozet ${d.sinif}">${d.kisa}</span></li>`; }).join('')}</ul>` : ''}

      ${v.cezalar.length ? `<h3>Cezalarım</h3><ul class="liste">${v.cezalar.map(c => `<li><div><strong>${tl(c.tutar)}</strong> ${c.tur === 'hgs' ? 'HGS' : c.tur === 'trafik' ? 'Trafik' : 'Diğer'} <span class="rozet">${cezaDurum(c.durum)}</span><small>${T.tarihSaat(c.zaman)}${c.aciklama ? ' · ' + esc(c.aciklama) : ''}</small><div class="fotoSatir">${T.fotoHtml([c.foto])}</div></div></li>`).join('')}</ul>` : ''}

      ${v.izinler.length ? `<h3>İzin isteklerim</h3><ul class="liste">${v.izinler.map(i => `<li><div><strong>${T.tarih(i.bas_tarih)} – ${T.tarih(i.bit_tarih)}</strong> <span class="rozet ${i.durum}">${durumYazi(i.durum)}</span><small>${esc(i.aciklama || '')}${i.yedek_not ? ' · Yedek: ' + esc(i.yedek_not) : ''}</small></div>${i.durum === 'bekliyor' ? `<button class="sil" data-is="izinSil" data-id="${i.id}" aria-label="Sil">✕</button>` : ''}</li>`).join('')}</ul>` : ''}

      ${v.kayip.length ? `<h3>Kayıp eşyalar</h3><ul class="liste">${v.kayip.map(k => `<li><div><strong>${esc(k.aciklama)}</strong> <span class="rozet ${k.durum}">${k.durum === 'bekliyor' ? 'sahibini bekliyor' : 'teslim edildi'}</span><small>${T.tarihSaat(k.zaman)} · bulan ${esc(ad(k.bulan))}${k.teslim_notu ? ' · ' + esc(k.teslim_notu) : ''}</small><div class="fotoSatir">${T.fotoHtml([k.foto])}</div></div>${k.durum === 'bekliyor' ? `<button class="kucukBtn" data-is="kayipTeslim" data-id="${k.id}">Teslim</button>` : ''}</li>`).join('')}</ul>` : ''}

      <h3>Son devirler</h3>
      <ul class="liste">${v.devirler.map(d => `<li><div><strong>${esc(ad(d.sofor_id))}</strong> · ${T.tarihSaat(d.baslangic)} → ${d.bitis ? T.tarihSaat(d.bitis) : 'devam ediyor'}<small>${d.bas_km ?? '—'} → ${d.bit_km ?? '—'} km · yakıt ${yakitYazi(d.bas_yakit)} → ${yakitYazi(d.bit_yakit)}${d.bas_not ? ' · ' + esc(d.bas_not) : ''}${d.bit_not ? ' · ' + esc(d.bit_not) : ''}</small><div class="fotoSatir">${T.fotoHtml([...(d.bas_fotolar || []), ...(d.bit_fotolar || [])].slice(0, 8))}</div></div></li>`).join('') || '<li class="ipucu">Henüz devir yok.</li>'}</ul>
    `;
    T.fotolariYukle(kok);
  }
  const yakitYazi = y => y == null ? '—' : { 0: 'boş', 25: '¼', 50: '½', 75: '¾', 100: 'dolu' }[y] ?? y + '%';
  const durumYazi = d => ({ bekliyor: 'onay bekliyor', onaylandi: 'onaylandı', reddedildi: 'reddedildi' }[d] || d);
  const cezaDurum = d => ({ odenmedi: 'ödenmedi', odendi: 'ödendi', sofore_yansitildi: 'sana yansıtıldı' }[d] || d);
  function tarihSatir(ad, t) {
    if (!t) return `<div class="satir kucuk"><span>${ad}</span><span>girilmemiş</span></div>`;
    const g = T.gunKaldi(t);
    return `<div class="satir kucuk"><span>${ad}</span><span class="${g < 0 ? 'negatif' : g <= 30 ? 'uyariYazi' : ''}">${T.tarih(t)} · ${g < 0 ? -g + ' gün geçti' : g + ' gün kaldı'}</span></div>`;
  }
  function bakimDurum(b, km) {
    const kalanlar = [];
    if (b.aralik_km && b.son_km != null) kalanlar.push({ v: b.son_km + b.aralik_km - (km || 0), t: 'km' });
    if (b.aralik_ay && b.son_tarih) { const d = new Date(b.son_tarih); d.setMonth(d.getMonth() + b.aralik_ay); kalanlar.push({ v: Math.ceil((d - new Date()) / 864e5), t: 'gün' }); }
    if (!kalanlar.length) return { yazi: 'Son yapılış bilgisi yok', kisa: '?', sinif: '' };
    const kotu = kalanlar.some(k => k.v < 0), yakin = kalanlar.some(k => (k.t === 'km' ? k.v <= 1000 : k.v <= 30));
    return { yazi: kalanlar.map(k => k.v < 0 ? `${(-k.v).toLocaleString('tr-TR')} ${k.t} geçti` : `${k.v.toLocaleString('tr-TR')} ${k.t} kaldı`).join(' · '), kisa: kotu ? 'GEÇTİ' : yakin ? 'YAKLAŞTI' : 'iyi', sinif: kotu ? 'acik' : yakin ? 'bekliyor' : 'cozuldu' };
  }

  $('#sAracIcerik').addEventListener('change', e => {
    if (e.target.id !== 'sAracSec') return;
    bag = baglar.find(b => b.arac_id === e.target.value) || bag;
    localStorage.setItem('soforArac', bag.arac_id);
    const S = R.durum(); S.ayar.kiraTutar = +bag.kira_tutari || 0; R.kaydet(true);
    aracCiz();
  });
  $('#sAracIcerik').addEventListener('click', async e => {
    const b = e.target.closest('[data-is]'); if (!b) return;
    const a = bag.arac_id, is = b.dataset.is, id = b.dataset.id;
    try {
      if (is === 'odeme') {
        const v = await T.form({ baslik: 'Kira ödemesi', aciklama: 'Sahip onaylayınca borcundan düşülür.', alanlar: [{ ad: 'tutar', etiket: 'Tutar (₺)', tur: 'sayi', zorunlu: true, deger: bag.kira_tutari }, { ad: 'aciklama', etiket: 'Not (ör. elden, IBAN)' }] });
        if (!v || !(v.tutar > 0)) return;
        await T.kuyrugaEkle({ tablo: 'kira_odemeleri', tur: 'insert', veri: { id: T.uuid(), arac_id: a, sofor_id: uid(), tutar: v.tutar, aciklama: v.aciklama || null } });
        toast('Ödeme bildirildi, sahip onaylayacak');
      } else if (is === 'odemeSil') {
        if (!(await T.onayla('Bu ödeme bildirimi silinsin mi?', 'Sil'))) return;
        await T.kuyrugaEkle({ tablo: 'kira_odemeleri', tur: 'delete', esit: { id } });
      } else if (is === 'ariza') {
        const v = await T.form({ baslik: 'Arıza bildir', aciklama: 'Sahibe hemen bildirilir.', alanlar: [
          { ad: 'aciklama', etiket: 'Ne oldu? (ör. frenden ses geliyor)', tur: 'yazi', zorunlu: true },
          { ad: 'aciliyet', etiket: 'Durum', tur: 'secim', secenekler: [['normal', 'Araç kullanılabilir'], ['acil', 'ACİL – araç kullanılamaz']] },
          { ad: 'fotolar', etiket: 'Fotoğraf (isteğe bağlı)', tur: 'fotolar' }] });
        if (!v) return;
        const f = []; for (const d of v.fotolar) f.push(await T.fotoHazirla(d, `arac/${a}/ariza`));
        await T.kuyrugaEkle({ tablo: 'arizalar', tur: 'insert', fotolar: f, veri: { id: T.uuid(), arac_id: a, bildiren: uid(), aciklama: v.aciklama, aciliyet: v.aciliyet, fotolar: f } });
        toast('Arıza bildirildi');
      } else if (is === 'kayip') {
        const v = await T.form({ baslik: 'Kayıp eşya', alanlar: [
          { ad: 'aciklama', etiket: 'Ne bulundu, nerede? (ör. arka koltukta siyah cüzdan)', tur: 'yazi', zorunlu: true },
          { ad: 'foto', etiket: 'Fotoğraf', tur: 'foto' }] });
        if (!v) return;
        const f = v.foto[0] ? await T.fotoHazirla(v.foto[0], `arac/${a}/kayip`) : null;
        await T.kuyrugaEkle({ tablo: 'kayip_esyalar', tur: 'insert', fotolar: f ? [f] : [], veri: { id: T.uuid(), arac_id: a, bulan: uid(), aciklama: v.aciklama, foto: f } });
        toast('Kayıp eşya kaydedildi');
      } else if (is === 'kayipTeslim') {
        const v = await T.form({ baslik: 'Teslim edildi', alanlar: [{ ad: 'not', etiket: 'Kime, nasıl teslim edildi?', zorunlu: true }] });
        if (!v) return;
        await T.kuyrugaEkle({ tablo: 'kayip_esyalar', tur: 'update', esit: { id }, veri: { durum: 'teslim_edildi', teslim_notu: v.not } });
      } else if (is === 'izin') {
        const v = await T.form({ baslik: 'İzin iste', alanlar: [
          { ad: 'bas', etiket: 'Başlangıç', tur: 'tarih', zorunlu: true, deger: T.bugunStr() },
          { ad: 'bit', etiket: 'Bitiş', tur: 'tarih', zorunlu: true, deger: T.bugunStr() },
          { ad: 'aciklama', etiket: 'Sebep (isteğe bağlı)' }] });
        if (!v) return;
        if (v.bit < v.bas) { toast('Bitiş, başlangıçtan önce olamaz'); return; }
        await T.kuyrugaEkle({ tablo: 'izinler', tur: 'insert', veri: { id: T.uuid(), arac_id: a, sofor_id: uid(), bas_tarih: v.bas, bit_tarih: v.bit, aciklama: v.aciklama || null } });
        toast('İzin isteği gönderildi');
      } else if (is === 'izinSil') {
        if (!(await T.onayla('İzin isteği geri çekilsin mi?', 'Geri çek'))) return;
        await T.kuyrugaEkle({ tablo: 'izinler', tur: 'delete', esit: { id } });
      }
      setTimeout(aracCiz, 900);
    } catch (x) { hata(x); }
  });

  // ---------- Muhasebe ve rapor (şoför) ----------
  $('#btnSoforMuhasebe').onclick = async () => {
    const v = await Rapor.secimFormu('Muhasebe ve rapor', 'Seçtiğin ayın gelir ve giderleri.', aySecenekleri());
    if (!v) return;
    const ne = v.ne; if (!ne.excel && !ne.gorsel && !ne.fis) { toast('Bir şey seçmedin'); return; }
    const [y, m] = v.ay.split('-').map(Number);
    const a = new Date(y, m - 1, 1).getTime(), z = new Date(y, m, 1).getTime();
    const S = R.durum();
    const seferler = S.seferler.filter(s => s.s && s.ucret && s.s >= a && s.s < z);
    const giderler = S.giderler.filter(g => g.t >= a && g.t < z).sort((p, q) => p.t - q.t);
    // Kira (araca bağlıysa sunucudan)
    let kiralar = [];
    if (bag && navigator.onLine) {
      const r = await sb.from('vardiya_kiralari').select('tutar, tarih, arac_id').eq('sofor_id', uid()).gte('tarih', new Date(a).toISOString()).lt('tarih', new Date(z).toISOString()).order('tarih');
      kiralar = r.data || [];
    }
    const gunStr = t => new Date(t).toLocaleDateString('sv-SE');
    const gunluk = {};
    for (const s of seferler) { const g = gunStr(s.s); const o = gunluk[g] = gunluk[g] || { n: 0, Nakit: 0, Kart: 0, Uygulama: 0, t: 0, km: 0 }; o.n++; o[s.odeme in o ? s.odeme : 'Nakit'] += s.ucret; o.t += s.ucret; o.km += (s.km || 0) / 1000; }
    const gunL = Object.entries(gunluk).sort();
    const brut = seferler.reduce((t, s) => t + s.ucret, 0);
    const kira = kiralar.reduce((t, x) => t + +x.tutar, 0);
    const gid = giderler.filter(g => g.tur !== 'Kira').reduce((t, g) => t + g.tutar, 0) + (kiralar.length ? 0 : giderler.filter(g => g.tur === 'Kira').reduce((t, g) => t + g.tutar, 0));
    const toplamGider = gid + kira, net = brut - toplamGider;
    const tur = {}; if (kira) tur['Araç kirası'] = { n: kiralar.length, t: kira };
    for (const g of giderler) { if (kiralar.length && g.tur === 'Kira') continue; tur[g.tur] = tur[g.tur] || { n: 0, t: 0 }; tur[g.tur].n++; tur[g.tur].t += g.tutar; }
    const turL = Object.entries(tur).sort((p, q) => q[1].t - p[1].t);
    const fisler = [];
    const giderSat = giderler.map(g => {
      const tarih = gunStr(g.t);
      const dosya = g.fis ? `${tarih}_${g.tur.replace(/[^\wçğıöşüÇĞİÖŞÜ]+/g, '-')}_${g.id.slice(0, 6)}.jpg` : '';
      if (g.fis) fisler.push({ yol: g.fis, ad: dosya });
      return [tarih, g.tur, g.not || '', g.tutar, dosya];
    });
    const kim = durum.profil && durum.profil.ad || 'Şoför';
    const dosyaAdi = `kazanc-ozeti-${v.ay}`;
    const altYazi = `${Rapor.ayAdi(v.ay)} · ${kim}${bag ? ' · ' + bag.arac.plaka : ''} · ${seferler.length} sefer, ${gunL.length} gün · hazırlanma ${T.tarih(new Date())}`;
    if (ne.excel) await Rapor.excel(dosyaAdi, [
      { ad: 'Özet', baslik: `Aylık kazanç özeti — ${kim}`, alt: altYazi,
        kolonlar: [{ baslik: 'Kalem', genislik: 30 }, { baslik: 'Tutar', tur: 'para', genislik: 18 }],
        satirlar: [['Brüt gelir', brut], ['Toplam gider (kira dahil)', toplamGider], ['Net kazanç', net]],
        ekTablolar: [{ baslik: 'Gider dağılımı', toplam: true, kolonlar: [{ baslik: 'Tür' }, { baslik: 'Kayıt', tur: 'sayi', topla: true }, { baslik: 'Tutar', tur: 'para' }], satirlar: turL.map(([t, x]) => [t, x.n, x.t]) }] },
      { ad: 'Günlük gelir', baslik: 'Günlük gelir', alt: altYazi, toplam: true,
        kolonlar: [{ baslik: 'Tarih', tur: 'tarih' }, { baslik: 'Sefer', tur: 'sayi', topla: true, genislik: 9 }, { baslik: 'Km', tur: 'sayi', topla: true, genislik: 9 }, { baslik: 'Nakit', tur: 'para' }, { baslik: 'Kart', tur: 'para' }, { baslik: 'Uygulama', tur: 'para' }, { baslik: 'Toplam', tur: 'para' }],
        satirlar: gunL.map(([g, o]) => [g, o.n, Math.round(o.km), o.Nakit, o.Kart, o.Uygulama, o.t]) },
      { ad: 'Giderler', baslik: 'Giderler', alt: altYazi, toplam: true,
        kolonlar: [{ baslik: 'Tarih', tur: 'tarih' }, { baslik: 'Tür', genislik: 16 }, { baslik: 'Açıklama', genislik: 30 }, { baslik: 'Tutar', tur: 'para' }, { baslik: 'Fiş dosyası', genislik: 36 }],
        satirlar: giderSat },
      ...(kiralar.length ? [{ ad: 'Araç kirası', baslik: 'Vardiya kiraları', alt: altYazi, toplam: true,
        kolonlar: [{ baslik: 'Tarih', tur: 'tarih' }, { baslik: 'Saat', genislik: 9 }, { baslik: 'Tutar', tur: 'para' }],
        satirlar: kiralar.map(x => [gunStr(x.tarih), new Date(x.tarih).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }), +x.tutar]) }] : []),
    ]);
    if (ne.gorsel) await Rapor.gorsel(dosyaAdi, {
      ust: 'Taksi Rehberi · Aylık kazanç özeti', baslik: kim, alt: `${Rapor.ayAdi(v.ay)}${bag ? ' · ' + bag.arac.plaka : ''} · ${seferler.length} sefer · ${gunL.length} gün`,
      kutular: [{ etiket: 'Brüt gelir', deger: T.tl(brut) }, { etiket: 'Gider', deger: T.tl(toplamGider), alt: kira ? 'kira dahil' : '' }, { etiket: 'Net kazanç', deger: T.tl(net), ton: 'vurgu' }],
      bolumler: [
        { baslik: 'Gider dağılımı', cubuk: 2, kolonlar: [{ baslik: 'Tür', oran: 2.4 }, { baslik: 'Kayıt', hiza: 'sag', oran: 1 }, { baslik: 'Tutar', hiza: 'sag', oran: 1.6 }, { baslik: 'Pay', hiza: 'sag', oran: 1 }],
          satirlar: turL.map(([t, x]) => [t, x.n, { yazi: T.tl(x.t), sayi: x.t }, '%' + Math.round(x.t / (toplamGider || 1) * 100)]),
          toplam: turL.length ? ['Toplam', turL.reduce((t, [, x]) => t + x.n, 0), T.tl(toplamGider), '%100'] : null },
        { baslik: 'Ödeme şekline göre gelir', cubuk: 1, kolonlar: [{ baslik: 'Ödeme', oran: 2 }, { baslik: 'Tutar', hiza: 'sag', oran: 1.6 }, { baslik: 'Pay', hiza: 'sag', oran: 1 }],
          satirlar: ['Nakit', 'Kart', 'Uygulama'].map(o => { const t = gunL.reduce((s, [, x]) => s + x[o], 0); return [o, { yazi: T.tl(t), sayi: t }, '%' + Math.round(t / (brut || 1) * 100)]; }).filter(r => r[1].sayi > 0) },
      ],
    });
    if (ne.fis) await Rapor.fisZip(`fisler-${v.ay}`, fisler);
  };
  function aySecenekleri() {
    const l = [], d = new Date();
    for (let i = 0; i < 12; i++) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); l.push([`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`, x.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })]); }
    return l;
  }

  // ---------- Canlı güncellemeler ----------
  let kanal = null;
  function canli() {
    if (kanal || !bag) return;
    kanal = sb.channel('sofor-' + uid())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'kira_odemeleri', filter: `sofor_id=eq.${uid()}` }, p => {
        if (p.new.durum === 'onaylandi') T.bildirim('Kira ödemen onaylandı', tl(p.new.tutar));
        else if (p.new.durum === 'reddedildi') T.bildirim('Kira ödemen reddedildi', tl(p.new.tutar));
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'izinler', filter: `sofor_id=eq.${uid()}` }, p => {
        if (p.new.durum !== 'bekliyor') T.bildirim('İzin isteğin ' + durumYazi(p.new.durum), `${p.new.bas_tarih} – ${p.new.bit_tarih}`);
      })
      .subscribe();
  }

  return { baslat, aySecenekleri, bakimDurum, tarihSatir, yakitYazi, durumYazi, cezaDurum };
})();
