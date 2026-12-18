// Taksi Rehberi — sabit veriler
// Saatlik yoğunluk profilleri: 24 karakter, her biri 0-3 (saat 00..23)
const PROFIL = {
  otogar:     { ad: 'Otogar',            wd: '110012332111111111112221', we: '110012332111111111112221', not: 'Sabah erken otobüs varışları, akşam çıkışlar' },
  havalimani: { ad: 'Havalimanı',        wd: '221123332222222333222332', we: '221123332222222333222332', not: 'Uzun yolculuk ama kuyruk bekleme süresine dikkat' },
  plaza:      { ad: 'İş merkezi',        wd: '000000011111221113332110', we: '000000000000111111110000', not: 'Hafta içi iş çıkışı 17:00-20:00' },
  gece:       { ad: 'Gece hayatı',       wd: '322110000000000000111223', we: '333322000000000000112333', not: 'Cuma-Cumartesi gece çok yoğun, uzun mesafe' },
  avm:        { ad: 'AVM',               wd: '000000000011111112223331', we: '000000000012222333333331', not: 'Kapanış saati (22:00) civarı çıkış' },
  hastane:    { ad: 'Hastane',           wd: '000000013333222221100000', we: '000000001111111110000000', not: 'Hafta içi gündüz, yaşlı ve hasta yolcular' },
  turist:     { ad: 'Turistik / otel',   wd: '110000233222112222223322', we: '110000233222112222223322', not: 'Sabah havalimanı transferi, akşam restoran dönüşü' },
  iskele:     { ad: 'İskele',            wd: '000000123321111123332210', we: '000000001122222222222210', not: 'Vapur inişlerinde kısa ama sık iş' },
  adliye:     { ad: 'Adliye',            wd: '000000000333332211000000', we: '000000000000000000000000', not: 'Hafta içi mesai saatleri' },
  tren:       { ad: 'YHT / tren garı',   wd: '100000123322222222233221', we: '100000123322222222233221', not: 'Hızlı tren varışlarında bavullu yolcu' },
  ozel:       { ad: 'Benim noktam',      wd: '111111111111111111111111', we: '111111111111111111111111', not: 'Kendi eklediğin nokta' },
};

// Konumlar yaklaşıktır. Yaka: A = Avrupa, N = Anadolu
const NOKTALAR = [
  // Avrupa
  { ad: 'Esenler Otogarı', k: 'otogar', y: 'A', lat: 41.0390, lng: 28.8946 },
  { ad: 'Alibeyköy Cep Otogarı', k: 'otogar', y: 'A', lat: 41.0763, lng: 28.9447 },
  { ad: 'İstanbul Havalimanı', k: 'havalimani', y: 'A', lat: 41.2619, lng: 28.7420 },
  { ad: 'Taksim Meydanı', k: 'gece', y: 'A', lat: 41.0369, lng: 28.9850 },
  { ad: 'Beyoğlu / Asmalımescit', k: 'gece', y: 'A', lat: 41.0300, lng: 28.9750 },
  { ad: 'Karaköy', k: 'gece', y: 'A', lat: 41.0225, lng: 28.9770 },
  { ad: 'Beşiktaş Çarşı', k: 'gece', y: 'A', lat: 41.0430, lng: 29.0070 },
  { ad: 'Ortaköy', k: 'gece', y: 'A', lat: 41.0477, lng: 29.0270 },
  { ad: 'Bebek', k: 'gece', y: 'A', lat: 41.0770, lng: 29.0435 },
  { ad: 'Nişantaşı', k: 'avm', y: 'A', lat: 41.0505, lng: 28.9940 },
  { ad: 'Levent (Kanyon / Metrocity)', k: 'plaza', y: 'A', lat: 41.0790, lng: 29.0110 },
  { ad: 'Maslak plazalar', k: 'plaza', y: 'A', lat: 41.1110, lng: 29.0200 },
  { ad: 'Mecidiyeköy / Cevahir', k: 'avm', y: 'A', lat: 41.0630, lng: 28.9925 },
  { ad: 'Zorlu Center', k: 'avm', y: 'A', lat: 41.0670, lng: 29.0170 },
  { ad: 'İstinye Park', k: 'avm', y: 'A', lat: 41.1105, lng: 29.0320 },
  { ad: 'Mall of İstanbul', k: 'avm', y: 'A', lat: 41.0630, lng: 28.8080 },
  { ad: 'Sultanahmet otelleri', k: 'turist', y: 'A', lat: 41.0055, lng: 28.9768 },
  { ad: 'Laleli / Aksaray otelleri', k: 'turist', y: 'A', lat: 41.0105, lng: 28.9550 },
  { ad: 'Eminönü İskelesi', k: 'iskele', y: 'A', lat: 41.0170, lng: 28.9700 },
  { ad: 'Beşiktaş İskelesi', k: 'iskele', y: 'A', lat: 41.0415, lng: 29.0045 },
  { ad: 'Bakırköy Meydanı / Carousel', k: 'avm', y: 'A', lat: 40.9800, lng: 28.8720 },
  // Batı yakası (Bakırköy, Zeytinburnu, Bahçelievler ve çevresi)
  { ad: 'Bakırköy İskelesi', k: 'iskele', y: 'A', lat: 40.9768, lng: 28.8738 },
  { ad: 'Capacity AVM', k: 'avm', y: 'A', lat: 40.9845, lng: 28.8775 },
  { ad: 'Galleria Ataköy', k: 'avm', y: 'A', lat: 40.9778, lng: 28.8560 },
  { ad: 'Marmara Forum', k: 'avm', y: 'A', lat: 41.0005, lng: 28.8860 },
  { ad: 'Olivium AVM (Zeytinburnu)', k: 'avm', y: 'A', lat: 40.9972, lng: 28.9030 },
  { ad: 'Dr. Sadi Konuk Hastanesi', k: 'hastane', y: 'A', lat: 40.9848, lng: 28.8690 },
  { ad: 'Bakırköy Ruh ve Sinir Hastanesi', k: 'hastane', y: 'A', lat: 40.9872, lng: 28.8625 },
  { ad: 'Bahçelievler hastaneleri', k: 'hastane', y: 'A', lat: 41.0000, lng: 28.8590 },
  { ad: 'Bakırköy Adliyesi', k: 'adliye', y: 'A', lat: 40.9895, lng: 28.8712 },
  { ad: 'Merter iş merkezleri', k: 'plaza', y: 'A', lat: 41.0080, lng: 28.8920 },
  { ad: 'Yeşilköy merkez', k: 'gece', y: 'A', lat: 40.9625, lng: 28.8270 },
  { ad: 'Florya sahil', k: 'gece', y: 'A', lat: 40.9690, lng: 28.7930 },
  { ad: 'Başakşehir Şehir Hastanesi', k: 'hastane', y: 'A', lat: 41.1050, lng: 28.7920 },
  { ad: 'Marmara Park AVM', k: 'avm', y: 'A', lat: 40.9970, lng: 28.6640 },
  { ad: 'Çağlayan Adliyesi', k: 'adliye', y: 'A', lat: 41.0702, lng: 28.9814 },
  { ad: 'Çapa Tıp Fakültesi', k: 'hastane', y: 'A', lat: 41.0160, lng: 28.9400 },
  { ad: 'Cerrahpaşa Hastanesi', k: 'hastane', y: 'A', lat: 41.0047, lng: 28.9395 },
  { ad: 'Halkalı Garı', k: 'tren', y: 'A', lat: 41.0176, lng: 28.7660 },
  // Anadolu
  { ad: 'Sabiha Gökçen Havalimanı', k: 'havalimani', y: 'N', lat: 40.8986, lng: 29.3092 },
  { ad: 'Harem Otogarı', k: 'otogar', y: 'N', lat: 41.0080, lng: 29.0160 },
  { ad: 'Kadıköy İskelesi', k: 'iskele', y: 'N', lat: 40.9920, lng: 29.0230 },
  { ad: 'Kadıköy Bahariye / Moda', k: 'gece', y: 'N', lat: 40.9870, lng: 29.0290 },
  { ad: 'Üsküdar İskelesi', k: 'iskele', y: 'N', lat: 41.0270, lng: 29.0150 },
  { ad: 'Ataşehir finans merkezi', k: 'plaza', y: 'N', lat: 40.9920, lng: 29.1240 },
  { ad: 'Kozyatağı plazalar', k: 'plaza', y: 'N', lat: 40.9750, lng: 29.0990 },
  { ad: 'Bağdat Caddesi (Suadiye)', k: 'gece', y: 'N', lat: 40.9620, lng: 29.0820 },
  { ad: 'Akasya AVM', k: 'avm', y: 'N', lat: 41.0010, lng: 29.0560 },
  { ad: 'Emaar Square', k: 'avm', y: 'N', lat: 41.0040, lng: 29.0710 },
  { ad: 'Söğütlüçeşme Garı', k: 'tren', y: 'N', lat: 40.9930, lng: 29.0370 },
  { ad: 'Pendik Garı (YHT)', k: 'tren', y: 'N', lat: 40.8756, lng: 29.2350 },
  { ad: 'Kartal Anadolu Adliyesi', k: 'adliye', y: 'N', lat: 40.8960, lng: 29.1930 },
  { ad: 'Acıbadem / Koşuyolu hastaneleri', k: 'hastane', y: 'N', lat: 41.0080, lng: 29.0450 },
];

// Etkinlik mekanları (maç, konser, fuar)
const MEKANLAR = [
  { ad: 'RAMS Park (Galatasaray)', lat: 41.1035, lng: 28.9907 },
  { ad: 'Tüpraş Stadyumu (Beşiktaş)', lat: 41.0394, lng: 28.9946 },
  { ad: 'Ülker Stadyumu (Fenerbahçe)', lat: 40.9876, lng: 29.0369 },
  { ad: 'Atatürk Olimpiyat Stadı', lat: 41.0745, lng: 28.7656 },
  { ad: 'Ülker Spor ve Etkinlik Salonu', lat: 40.9958, lng: 29.1157 },
  { ad: 'Sinan Erdem Spor Salonu', lat: 40.9925, lng: 28.8323 },
  { ad: 'Volkswagen Arena', lat: 41.1100, lng: 28.9950 },
  { ad: 'Harbiye Cemil Topuzlu Açıkhava', lat: 41.0450, lng: 28.9900 },
  { ad: 'KüçükÇiftlik Park', lat: 41.0435, lng: 28.9920 },
  { ad: 'Zorlu PSM', lat: 41.0670, lng: 29.0170 },
  { ad: 'Lütfi Kırdar Kongre Merkezi', lat: 41.0450, lng: 28.9905 },
  { ad: 'TÜYAP Beylikdüzü', lat: 41.0010, lng: 28.6420 },
  { ad: 'İstanbul Fuar Merkezi (Yeşilköy)', lat: 40.9730, lng: 28.8290 },
  { ad: 'Bostancı Gösteri Merkezi', lat: 40.9590, lng: 29.0950 },
];

const GIDER_TURLERI = ['Yakıt', 'HGS', 'Yemek', 'Köprü / otoyol', 'Yıkama', 'Kira', 'Diğer'];
const SAHIP_GIDER_TURLERI = ['Bakım', 'Lastik', 'Yedek parça', 'Kaza / onarım', 'Sigorta', 'Kasko', 'Muayene', 'Vergi / harç', 'Diğer'];
const DEVIR_KONTROL = [['temiz', 'Araç temiz'], ['tup', 'Yangın tüpü yerinde'], ['stepne', 'Stepne ve kriko yerinde'], ['ilkyardim', 'İlk yardım çantası yerinde'], ['ruhsat', 'Ruhsat araçta'], ['taksimetre', 'Taksimetre çalışıyor']];

// ---------- Akıllı öneri verileri ----------
// Kategori başına varsayılanlar: ortalama bekleme (dk), ortalama ücret (₺), ortalama yolculuk (dk).
// Şoförün kendi seferleri geldikçe bunların yerini kendi verisi alır.
const ONCELIK = {
  otogar:     { bekleme: 20, ucret: 450, surus: 25 },
  havalimani: { bekleme: 70, ucret: 1500, surus: 55 },
  plaza:      { bekleme: 15, ucret: 420, surus: 25 },
  gece:       { bekleme: 10, ucret: 480, surus: 22 },
  avm:        { bekleme: 15, ucret: 380, surus: 20 },
  hastane:    { bekleme: 15, ucret: 330, surus: 18 },
  turist:     { bekleme: 15, ucret: 600, surus: 30 },
  iskele:     { bekleme: 10, ucret: 300, surus: 15 },
  adliye:     { bekleme: 15, ucret: 380, surus: 20 },
  tren:       { bekleme: 20, ucret: 500, surus: 25 },
  cami:       { bekleme: 10, ucret: 330, surus: 18 },
  ozel:       { bekleme: 15, ucret: 400, surus: 20 },
  etkinlik:   { bekleme: 10, ucret: 450, surus: 25 },
};
PROFIL.cami = { ad: 'Cami', wd: '000000000000000000000000', we: '000000000000000000000000', not: 'Cuma namazı ve bayram namazı çıkışı' };
NOKTALAR.push(
  { ad: 'Süleymaniye Camii', k: 'cami', y: 'A', lat: 41.0162, lng: 28.9639 },
  { ad: 'Sultanahmet Camii', k: 'cami', y: 'A', lat: 41.0054, lng: 28.9768 },
  { ad: 'Fatih Camii', k: 'cami', y: 'A', lat: 41.0197, lng: 28.9497 },
  { ad: 'Eyüp Sultan Camii', k: 'cami', y: 'A', lat: 41.0477, lng: 28.9339 },
  { ad: 'Büyük Çamlıca Camii', k: 'cami', y: 'N', lat: 41.0275, lng: 29.0697 },
  { ad: 'Bostancı Garı', k: 'tren', y: 'N', lat: 40.9505, lng: 29.0948 },
);

// Söğütlüçeşme'ye yaklaşık YHT varışları (TCDD tarifesinden, Ekim 2026; değişebilir).
// Pendik ve Bostancı için varış birkaç dakika önce kabul edilir.
const YHT_VARIS = {
  'Söğütlüçeşme Garı': { fark: 0, saatler: ['06:26', '10:07', '10:51', '11:21', '12:01', '13:16', '13:40', '13:59', '15:21', '16:26', '17:06', '17:36', '18:42', '22:58', '23:58'] },
  'Bostancı Garı': { fark: -8, kaynak: 'Söğütlüçeşme Garı' },
  'Pendik Garı (YHT)': { fark: -20, kaynak: 'Söğütlüçeşme Garı' },
};

// Özel günler: yolculuk yoğunluğu (otogar, havalimanı, gar) artar.
const OZEL_GUNLER = [
  { bas: '2026-12-31T18:00', bit: '2027-01-01T05:00', ad: 'Yılbaşı gecesi', etki: { gece: 1.8, turist: 1.4, avm: 1.3 } },
  { bas: '2027-01-22T12:00', bit: '2027-01-24T23:59', ad: 'Yarıyıl tatili başlıyor', etki: { otogar: 1.6, havalimani: 1.4, tren: 1.4 } },
  { bas: '2027-02-05T12:00', bit: '2027-02-07T23:59', ad: 'Tatil dönüşü', etki: { otogar: 1.6, havalimani: 1.4, tren: 1.4 } },
  { bas: '2027-03-05T12:00', bit: '2027-03-08T23:59', ad: 'Ramazan Bayramı öncesi', etki: { otogar: 1.8, havalimani: 1.5, tren: 1.5 } },
  { bas: '2027-03-09T06:30', bit: '2027-03-09T09:30', ad: 'Bayram namazı', etki: { cami: 3 } },
  { bas: '2027-03-11T12:00', bit: '2027-03-14T23:59', ad: 'Bayram dönüşü', etki: { otogar: 1.7, havalimani: 1.5, tren: 1.5 } },
  { bas: '2027-05-13T12:00', bit: '2027-05-15T23:59', ad: 'Kurban Bayramı öncesi', etki: { otogar: 1.8, havalimani: 1.5, tren: 1.5 } },
  { bas: '2027-05-16T06:00', bit: '2027-05-16T09:00', ad: 'Bayram namazı', etki: { cami: 3 } },
  { bas: '2027-05-19T12:00', bit: '2027-05-23T23:59', ad: 'Bayram dönüşü', etki: { otogar: 1.7, havalimani: 1.5, tren: 1.5 } },
];

// Boğazın kabaca hattı (enlem → boylam). Doğusu Anadolu yakası.
const BOGAZ = [[40.90, 28.99], [41.00, 28.995], [41.03, 29.01], [41.045, 29.03], [41.08, 29.055], [41.12, 29.07], [41.17, 29.075], [41.25, 29.12]];
function yakaBul(lat, lng) {
  let s = BOGAZ[0][1];
  for (let i = 1; i < BOGAZ.length; i++) {
    const [a1, b1] = BOGAZ[i - 1], [a2, b2] = BOGAZ[i];
    if (lat <= a2) { s = b1 + (b2 - b1) * Math.max(0, Math.min(1, (lat - a1) / (a2 - a1))); break; }
    s = b2;
  }
  return lng > s ? 'N' : 'A';
}
