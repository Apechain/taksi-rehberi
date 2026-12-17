-- Taksi Yönetim: şema
create extension if not exists pgcrypto;

-- Profiller
create table public.profiller (
  id uuid primary key references auth.users(id) on delete cascade,
  ad text not null default '',
  telefon text,
  olusturma timestamptz not null default now()
);

-- Araçlar
create table public.araclar (
  id uuid primary key default gen_random_uuid(),
  sahip_id uuid not null references auth.users(id) on delete cascade,
  plaka text not null,
  marka text, model text, yil int,
  muayene_tarihi date, sigorta_tarihi date, kasko_tarihi date,
  km_son int not null default 0,
  olusturma timestamptz not null default now()
);
create index on public.araclar(sahip_id);

-- Araç-şoför bağlantısı
create table public.arac_soforleri (
  id uuid primary key default gen_random_uuid(),
  arac_id uuid not null references public.araclar(id) on delete cascade,
  sofor_id uuid not null references auth.users(id) on delete cascade,
  kira_tutari numeric(12,2) not null default 0,
  aktif boolean not null default true,
  gecici boolean not null default false,
  gecici_bitis date,
  baslangic timestamptz not null default now(),
  bitis timestamptz,
  unique (arac_id, sofor_id)
);
create index on public.arac_soforleri(sofor_id);

-- Davet kodları
create table public.davetler (
  kod text primary key,
  arac_id uuid not null references public.araclar(id) on delete cascade,
  olusturan uuid not null references auth.users(id) on delete cascade,
  kira_tutari numeric(12,2) not null default 0,
  gecici boolean not null default false,
  gecici_bitis date,
  son_kullanma timestamptz not null default now() + interval '7 days',
  kullanan uuid references auth.users(id),
  olusturma timestamptz not null default now()
);

-- Vardiyalar (teslim alma = başlangıç, teslim etme = bitiş)
create table public.vardiyalar (
  id uuid primary key default gen_random_uuid(),
  arac_id uuid not null references public.araclar(id) on delete cascade,
  sofor_id uuid not null references auth.users(id) on delete cascade,
  baslangic timestamptz not null default now(),
  bitis timestamptz,
  bas_km int, bit_km int,
  bas_yakit int check (bas_yakit between 0 and 100),
  bit_yakit int check (bit_yakit between 0 and 100),
  bas_fotolar text[] not null default '{}',
  bit_fotolar text[] not null default '{}',
  bas_kontrol jsonb not null default '{}',
  bit_kontrol jsonb not null default '{}',
  bas_not text, bit_not text
);
create index on public.vardiyalar(arac_id, baslangic desc);
create index on public.vardiyalar(sofor_id, baslangic desc);

-- Vardiya kirası (ayrı tablo: diğer şoför göremesin)
create table public.vardiya_kiralari (
  vardiya_id uuid primary key references public.vardiyalar(id) on delete cascade,
  arac_id uuid not null references public.araclar(id) on delete cascade,
  sofor_id uuid not null references auth.users(id) on delete cascade,
  tutar numeric(12,2) not null default 0,
  tarih timestamptz not null default now()
);
create index on public.vardiya_kiralari(arac_id, sofor_id);

-- Kira ödemeleri
create table public.kira_odemeleri (
  id uuid primary key default gen_random_uuid(),
  arac_id uuid not null references public.araclar(id) on delete cascade,
  sofor_id uuid not null references auth.users(id) on delete cascade,
  tutar numeric(12,2) not null check (tutar > 0),
  tarih timestamptz not null default now(),
  aciklama text,
  durum text not null default 'bekliyor' check (durum in ('bekliyor','onaylandi','reddedildi')),
  karar_zamani timestamptz
);
create index on public.kira_odemeleri(arac_id, sofor_id);

-- Arızalar
create table public.arizalar (
  id uuid primary key default gen_random_uuid(),
  arac_id uuid not null references public.araclar(id) on delete cascade,
  bildiren uuid not null references auth.users(id) on delete cascade,
  zaman timestamptz not null default now(),
  aciklama text not null,
  aciliyet text not null default 'normal' check (aciliyet in ('normal','acil')),
  fotolar text[] not null default '{}',
  durum text not null default 'acik' check (durum in ('acik','cozuldu')),
  cozum_notu text
);
create index on public.arizalar(arac_id, zaman desc);

-- Sahip giderleri (sadece sahip)
create table public.sahip_giderleri (
  id uuid primary key default gen_random_uuid(),
  arac_id uuid not null references public.araclar(id) on delete cascade,
  sahip_id uuid not null references auth.users(id) on delete cascade,
  tarih date not null default current_date,
  tur text not null,
  tutar numeric(12,2) not null check (tutar >= 0),
  aciklama text,
  km int,
  fis_foto text,
  olusturma timestamptz not null default now()
);
create index on public.sahip_giderleri(arac_id, tarih desc);

-- Şoför giderleri (sadece şoför)
create table public.sofor_giderleri (
  id uuid primary key default gen_random_uuid(),
  sofor_id uuid not null references auth.users(id) on delete cascade,
  arac_id uuid references public.araclar(id) on delete set null,
  tarih date not null default current_date,
  tur text not null,
  tutar numeric(12,2) not null check (tutar >= 0),
  aciklama text,
  fis_foto text,
  olusturma timestamptz not null default now()
);
create index on public.sofor_giderleri(sofor_id, tarih desc);

-- Seferler (sadece şoför)
create table public.seferler (
  id text primary key,
  sofor_id uuid not null references auth.users(id) on delete cascade,
  arac_id uuid references public.araclar(id) on delete set null,
  binis timestamptz not null,
  inis timestamptz,
  ucret numeric(12,2),
  odeme text,
  km numeric(8,3),
  p_lat double precision, p_lng double precision,
  d_lat double precision, d_lng double precision
);
create index on public.seferler(sofor_id, binis desc);

-- Bakım kalemleri
create table public.bakim_kalemleri (
  id uuid primary key default gen_random_uuid(),
  arac_id uuid not null references public.araclar(id) on delete cascade,
  ad text not null,
  aralik_km int,
  aralik_ay int,
  son_km int,
  son_tarih date,
  olusturma timestamptz not null default now()
);

-- Cezalar (trafik, HGS, diğer)
create table public.cezalar (
  id uuid primary key default gen_random_uuid(),
  arac_id uuid not null references public.araclar(id) on delete cascade,
  tur text not null default 'trafik' check (tur in ('trafik','hgs','diger')),
  zaman timestamptz not null,
  tutar numeric(12,2) not null default 0,
  aciklama text,
  foto text,
  sofor_id uuid references auth.users(id) on delete set null,
  durum text not null default 'odenmedi' check (durum in ('odenmedi','odendi','sofore_yansitildi')),
  olusturma timestamptz not null default now()
);
create index on public.cezalar(arac_id, zaman desc);

-- Kayıp eşya
create table public.kayip_esyalar (
  id uuid primary key default gen_random_uuid(),
  arac_id uuid not null references public.araclar(id) on delete cascade,
  bulan uuid not null references auth.users(id) on delete cascade,
  zaman timestamptz not null default now(),
  aciklama text not null,
  foto text,
  durum text not null default 'bekliyor' check (durum in ('bekliyor','teslim_edildi')),
  teslim_notu text
);

-- İzin istekleri
create table public.izinler (
  id uuid primary key default gen_random_uuid(),
  arac_id uuid not null references public.araclar(id) on delete cascade,
  sofor_id uuid not null references auth.users(id) on delete cascade,
  bas_tarih date not null,
  bit_tarih date not null,
  aciklama text,
  durum text not null default 'bekliyor' check (durum in ('bekliyor','onaylandi','reddedildi')),
  yedek_not text,
  olusturma timestamptz not null default now(),
  check (bit_tarih >= bas_tarih)
);
