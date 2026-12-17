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
  { ad: 'Bakırköy merkez', k: 'avm', y: 'A', lat: 40.9800, lng: 28.8720 },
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
