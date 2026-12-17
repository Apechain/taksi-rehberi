-- Taksi Yönetim: yardımcı fonksiyonlar, tetikleyiciler, RPC ve erişim kuralları

-- ---------- Yardımcılar ----------
create or replace function public.try_uuid(t text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin return t::uuid; exception when others then return null; end $$;

create or replace function public.arac_sahibi_mi(a uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.araclar where id = a and sahip_id = auth.uid())
$$;

create or replace function public.arac_soforu_mu(a uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.arac_soforleri
    where arac_id = a and sofor_id = auth.uid() and aktif
      and (not gecici or gecici_bitis is null or gecici_bitis >= current_date))
$$;

create or replace function public.araci_gorebilir(a uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.arac_sahibi_mi(a) or public.arac_soforu_mu(a)
$$;

-- İki kullanıcı aynı araçta mı? (isimleri görmek için)
create or replace function public.ortak_arac(diger uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.araclar a
    left join public.arac_soforleri s on s.arac_id = a.id
    where (a.sahip_id = auth.uid() and (s.sofor_id = diger or a.sahip_id = diger))
       or (s.sofor_id = auth.uid() and s.aktif and (a.sahip_id = diger or exists (
            select 1 from public.arac_soforleri s2 where s2.arac_id = a.id and s2.sofor_id = diger and s2.aktif)))
  )
$$;

-- ---------- Yeni kullanıcı → profil ----------
create or replace function public.yeni_kullanici() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiller (id, ad, telefon)
  values (new.id, coalesce(new.raw_user_meta_data->>'ad', ''), new.raw_user_meta_data->>'telefon')
  on conflict (id) do nothing;
  return new;
end $$;
create trigger yeni_kullanici_tetik after insert on auth.users
  for each row execute function public.yeni_kullanici();

-- ---------- Vardiya tetikleyicileri ----------
create or replace function public.vardiya_eklendi() returns trigger
language plpgsql security definer set search_path = '' as $$
declare k numeric;
begin
  -- Aynı araçta açık kalan önceki vardiyayı kapat
  update public.vardiyalar set
    bitis = new.baslangic,
    bit_km = coalesce(bit_km, new.bas_km),
    bit_yakit = coalesce(bit_yakit, new.bas_yakit),
    bit_fotolar = case when cardinality(bit_fotolar) = 0 then new.bas_fotolar else bit_fotolar end,
    bit_not = coalesce(bit_not, 'Otomatik kapandı: araç yeni şoföre teslim edildi')
  where arac_id = new.arac_id and id <> new.id and bitis is null;
  -- Kira kaydı
  select kira_tutari into k from public.arac_soforleri where arac_id = new.arac_id and sofor_id = new.sofor_id;
  insert into public.vardiya_kiralari (vardiya_id, arac_id, sofor_id, tutar, tarih)
  values (new.id, new.arac_id, new.sofor_id, coalesce(k, 0), new.baslangic)
  on conflict (vardiya_id) do nothing;
  -- Km
  update public.araclar set km_son = greatest(km_son, coalesce(new.bas_km, 0)) where id = new.arac_id;
  return new;
end $$;
create trigger vardiya_eklendi_tetik after insert on public.vardiyalar
  for each row execute function public.vardiya_eklendi();

create or replace function public.vardiya_guncellendi() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.araclar set km_son = greatest(km_son, coalesce(new.bit_km, 0), coalesce(new.bas_km, 0)) where id = new.arac_id;
  return new;
end $$;
create trigger vardiya_guncellendi_tetik after update on public.vardiyalar
  for each row execute function public.vardiya_guncellendi();

-- Şoför vardiyasının sahibini/aracını değiştiremesin
create or replace function public.vardiya_koru() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not public.arac_sahibi_mi(old.arac_id) then
    if new.sofor_id <> old.sofor_id or new.arac_id <> old.arac_id or new.baslangic <> old.baslangic then
      raise exception 'Bu alanlar değiştirilemez';
    end if;
  end if;
  return new;
end $$;
create trigger vardiya_koru_tetik before update on public.vardiyalar
  for each row execute function public.vardiya_koru();

-- ---------- Ceza → şoför eşleştirme ----------
create or replace function public.ceza_sofor_bul() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.zaman is distinct from old.zaman then
    select v.sofor_id into new.sofor_id from public.vardiyalar v
    where v.arac_id = new.arac_id and v.baslangic <= new.zaman and (v.bitis is null or v.bitis >= new.zaman)
    order by v.baslangic desc limit 1;
  end if;
  return new;
end $$;
create trigger ceza_sofor_tetik before insert or update on public.cezalar
  for each row execute function public.ceza_sofor_bul();

-- ---------- Kira ödemesi: şoför sadece "bekliyor" girebilir ----------
create or replace function public.odeme_koru() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not public.arac_sahibi_mi(new.arac_id) then
    if tg_op = 'INSERT' then new.durum := 'bekliyor'; new.karar_zamani := null;
    else raise exception 'Sadece araç sahibi değiştirebilir'; end if;
  elsif new.durum <> 'bekliyor' and (tg_op = 'INSERT' or old.durum is distinct from new.durum) then
    new.karar_zamani := now();
  end if;
  return new;
end $$;
create trigger odeme_koru_tetik before insert or update on public.kira_odemeleri
  for each row execute function public.odeme_koru();

-- İzin: şoför durumu değiştiremesin
create or replace function public.izin_koru() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not public.arac_sahibi_mi(new.arac_id) then
    if tg_op = 'INSERT' then new.durum := 'bekliyor'; new.yedek_not := null;
    elsif old.durum <> 'bekliyor' or new.durum <> old.durum or new.yedek_not is distinct from old.yedek_not then
      raise exception 'Karar verilmiş izin değiştirilemez';
    end if;
  end if;
  return new;
end $$;
create trigger izin_koru_tetik before insert or update on public.izinler
  for each row execute function public.izin_koru();

-- ---------- RPC'ler ----------
create or replace function public.davet_olustur(p_arac uuid, p_kira numeric, p_gecici boolean default false, p_gecici_bitis date default null)
returns text language plpgsql security definer set search_path = '' as $$
declare k text; harf text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; i int;
begin
  if not public.arac_sahibi_mi(p_arac) then raise exception 'Yetki yok'; end if;
  loop
    k := '';
    for i in 1..6 loop k := k || substr(harf, 1 + floor(random() * length(harf))::int, 1); end loop;
    exit when not exists (select 1 from public.davetler where kod = k);
  end loop;
  insert into public.davetler (kod, arac_id, olusturan, kira_tutari, gecici, gecici_bitis)
  values (k, p_arac, auth.uid(), coalesce(p_kira, 0), p_gecici, p_gecici_bitis);
  return k;
end $$;

create or replace function public.davete_katil(p_kod text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare d public.davetler;
begin
  if auth.uid() is null then raise exception 'Giriş yapmalısın'; end if;
  select * into d from public.davetler where kod = upper(trim(p_kod)) for update;
  if not found then raise exception 'Kod bulunamadı'; end if;
  if d.kullanan is not null then raise exception 'Bu kod daha önce kullanılmış'; end if;
  if d.son_kullanma < now() then raise exception 'Kodun süresi dolmuş'; end if;
  if exists (select 1 from public.araclar where id = d.arac_id and sahip_id = auth.uid()) then
    raise exception 'Kendi aracına şoför olarak katılamazsın';
  end if;
  insert into public.arac_soforleri (arac_id, sofor_id, kira_tutari, gecici, gecici_bitis, aktif, baslangic, bitis)
  values (d.arac_id, auth.uid(), d.kira_tutari, d.gecici, d.gecici_bitis, true, now(), null)
  on conflict (arac_id, sofor_id) do update set aktif = true, kira_tutari = excluded.kira_tutari,
    gecici = excluded.gecici, gecici_bitis = excluded.gecici_bitis, bitis = null;
  update public.davetler set kullanan = auth.uid() where kod = d.kod;
  return d.arac_id;
end $$;

-- Araçtaki kişiler (kira gibi özel bilgi olmadan)
create or replace function public.arac_ekibi(p_arac uuid)
returns table (kisi_id uuid, ad text, rol text, aktif boolean, gecici boolean)
language sql stable security definer set search_path = '' as $$
  select a.sahip_id, p.ad, 'sahip', true, false
    from public.araclar a join public.profiller p on p.id = a.sahip_id
    where a.id = p_arac and public.araci_gorebilir(p_arac)
  union all
  select s.sofor_id, p.ad, 'sofor', s.aktif, s.gecici
    from public.arac_soforleri s join public.profiller p on p.id = s.sofor_id
    where s.arac_id = p_arac and public.araci_gorebilir(p_arac)
      and (s.aktif or public.arac_sahibi_mi(p_arac))
$$;

-- Şoförün sahibe ait ceza fotoğrafını görmesi için
create or replace function public.ceza_fotosu_bana_mi(p_yol text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cezalar where foto = p_yol and sofor_id = auth.uid())
$$;

-- ---------- RLS ----------
alter table public.profiller enable row level security;
alter table public.araclar enable row level security;
alter table public.arac_soforleri enable row level security;
alter table public.davetler enable row level security;
alter table public.vardiyalar enable row level security;
alter table public.vardiya_kiralari enable row level security;
alter table public.kira_odemeleri enable row level security;
alter table public.arizalar enable row level security;
alter table public.sahip_giderleri enable row level security;
alter table public.sofor_giderleri enable row level security;
alter table public.seferler enable row level security;
alter table public.bakim_kalemleri enable row level security;
alter table public.cezalar enable row level security;
alter table public.kayip_esyalar enable row level security;
alter table public.izinler enable row level security;

-- profiller
create policy p_sel on public.profiller for select to authenticated using (id = (select auth.uid()) or public.ortak_arac(id));
create policy p_ins on public.profiller for insert to authenticated with check (id = (select auth.uid()));
create policy p_upd on public.profiller for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- araclar
create policy a_sel on public.araclar for select to authenticated using (public.araci_gorebilir(id));
create policy a_ins on public.araclar for insert to authenticated with check (sahip_id = (select auth.uid()));
create policy a_upd on public.araclar for update to authenticated using (sahip_id = (select auth.uid())) with check (sahip_id = (select auth.uid()));
create policy a_del on public.araclar for delete to authenticated using (sahip_id = (select auth.uid()));

-- arac_soforleri (katılım RPC ile)
create policy as_sel on public.arac_soforleri for select to authenticated using (sofor_id = (select auth.uid()) or public.arac_sahibi_mi(arac_id));
create policy as_upd on public.arac_soforleri for update to authenticated using (public.arac_sahibi_mi(arac_id)) with check (public.arac_sahibi_mi(arac_id));
create policy as_del on public.arac_soforleri for delete to authenticated using (public.arac_sahibi_mi(arac_id));

-- davetler
create policy d_all on public.davetler for all to authenticated using (public.arac_sahibi_mi(arac_id)) with check (public.arac_sahibi_mi(arac_id));

-- vardiyalar
create policy v_sel on public.vardiyalar for select to authenticated using (public.araci_gorebilir(arac_id) or sofor_id = (select auth.uid()));
create policy v_ins on public.vardiyalar for insert to authenticated with check (sofor_id = (select auth.uid()) and public.arac_soforu_mu(arac_id));
create policy v_upd on public.vardiyalar for update to authenticated using (sofor_id = (select auth.uid()) or public.arac_sahibi_mi(arac_id)) with check (sofor_id = (select auth.uid()) or public.arac_sahibi_mi(arac_id));
create policy v_del on public.vardiyalar for delete to authenticated using (public.arac_sahibi_mi(arac_id));

-- vardiya_kiralari (eklenmesi tetikleyiciyle)
create policy vk_sel on public.vardiya_kiralari for select to authenticated using (sofor_id = (select auth.uid()) or public.arac_sahibi_mi(arac_id));
create policy vk_upd on public.vardiya_kiralari for update to authenticated using (public.arac_sahibi_mi(arac_id)) with check (public.arac_sahibi_mi(arac_id));
create policy vk_del on public.vardiya_kiralari for delete to authenticated using (public.arac_sahibi_mi(arac_id));

-- kira_odemeleri
create policy ko_sel on public.kira_odemeleri for select to authenticated using (sofor_id = (select auth.uid()) or public.arac_sahibi_mi(arac_id));
create policy ko_ins on public.kira_odemeleri for insert to authenticated with check ((sofor_id = (select auth.uid()) and public.arac_soforu_mu(arac_id)) or public.arac_sahibi_mi(arac_id));
create policy ko_upd on public.kira_odemeleri for update to authenticated using (public.arac_sahibi_mi(arac_id)) with check (public.arac_sahibi_mi(arac_id));
create policy ko_del on public.kira_odemeleri for delete to authenticated using (public.arac_sahibi_mi(arac_id) or (sofor_id = (select auth.uid()) and durum = 'bekliyor'));

-- arizalar
create policy ar_sel on public.arizalar for select to authenticated using (public.araci_gorebilir(arac_id));
create policy ar_ins on public.arizalar for insert to authenticated with check (bildiren = (select auth.uid()) and public.araci_gorebilir(arac_id));
create policy ar_upd on public.arizalar for update to authenticated using (public.arac_sahibi_mi(arac_id) or bildiren = (select auth.uid())) with check (public.araci_gorebilir(arac_id));
create policy ar_del on public.arizalar for delete to authenticated using (public.arac_sahibi_mi(arac_id));

-- sahip_giderleri
create policy sg_all on public.sahip_giderleri for all to authenticated
  using (sahip_id = (select auth.uid()) and public.arac_sahibi_mi(arac_id))
  with check (sahip_id = (select auth.uid()) and public.arac_sahibi_mi(arac_id));

-- sofor_giderleri
create policy fg_all on public.sofor_giderleri for all to authenticated
  using (sofor_id = (select auth.uid())) with check (sofor_id = (select auth.uid()));

-- seferler
create policy sf_all on public.seferler for all to authenticated
  using (sofor_id = (select auth.uid())) with check (sofor_id = (select auth.uid()));

-- bakim_kalemleri
create policy bk_sel on public.bakim_kalemleri for select to authenticated using (public.araci_gorebilir(arac_id));
create policy bk_ins on public.bakim_kalemleri for insert to authenticated with check (public.arac_sahibi_mi(arac_id));
create policy bk_upd on public.bakim_kalemleri for update to authenticated using (public.arac_sahibi_mi(arac_id)) with check (public.arac_sahibi_mi(arac_id));
create policy bk_del on public.bakim_kalemleri for delete to authenticated using (public.arac_sahibi_mi(arac_id));

-- cezalar
create policy cz_sel on public.cezalar for select to authenticated using (public.arac_sahibi_mi(arac_id) or sofor_id = (select auth.uid()));
create policy cz_ins on public.cezalar for insert to authenticated with check (public.arac_sahibi_mi(arac_id));
create policy cz_upd on public.cezalar for update to authenticated using (public.arac_sahibi_mi(arac_id)) with check (public.arac_sahibi_mi(arac_id));
create policy cz_del on public.cezalar for delete to authenticated using (public.arac_sahibi_mi(arac_id));

-- kayip_esyalar
create policy ke_sel on public.kayip_esyalar for select to authenticated using (public.araci_gorebilir(arac_id));
create policy ke_ins on public.kayip_esyalar for insert to authenticated with check (bulan = (select auth.uid()) and public.araci_gorebilir(arac_id));
create policy ke_upd on public.kayip_esyalar for update to authenticated using (public.araci_gorebilir(arac_id)) with check (public.araci_gorebilir(arac_id));
create policy ke_del on public.kayip_esyalar for delete to authenticated using (public.arac_sahibi_mi(arac_id));

-- izinler
create policy iz_sel on public.izinler for select to authenticated using (sofor_id = (select auth.uid()) or public.arac_sahibi_mi(arac_id));
create policy iz_ins on public.izinler for insert to authenticated with check (sofor_id = (select auth.uid()) and public.arac_soforu_mu(arac_id));
create policy iz_upd on public.izinler for update to authenticated using (public.arac_sahibi_mi(arac_id) or (sofor_id = (select auth.uid()) and durum = 'bekliyor')) with check (public.arac_sahibi_mi(arac_id) or sofor_id = (select auth.uid()));
create policy iz_del on public.izinler for delete to authenticated using (public.arac_sahibi_mi(arac_id) or (sofor_id = (select auth.uid()) and durum = 'bekliyor'));

-- RPC yetkileri
revoke execute on function public.davet_olustur(uuid, numeric, boolean, date) from public, anon;
revoke execute on function public.davete_katil(text) from public, anon;
revoke execute on function public.arac_ekibi(uuid) from public, anon;
grant execute on function public.davet_olustur(uuid, numeric, boolean, date) to authenticated;
grant execute on function public.davete_katil(text) to authenticated;
grant execute on function public.arac_ekibi(uuid) to authenticated;

-- ---------- Fotoğraf deposu ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotolar', 'fotolar', false, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Yol düzeni:
--   arac/<arac_id>/<tur>/<dosya>   aracı görebilen herkes (tur = ceza ise sadece sahip ve cezalı şoför)
--   kisi/<kullanici_id>/<dosya>    sadece o kişi (sahip fişleri, şoför fişleri)
create policy f_sel on storage.objects for select to authenticated using (
  bucket_id = 'fotolar' and (
    ((storage.foldername(name))[1] = 'kisi' and (storage.foldername(name))[2] = (select auth.uid())::text)
    or ((storage.foldername(name))[1] = 'arac' and (
         ((storage.foldername(name))[3] <> 'ceza' and public.araci_gorebilir(public.try_uuid((storage.foldername(name))[2])))
         or public.arac_sahibi_mi(public.try_uuid((storage.foldername(name))[2]))
         or public.ceza_fotosu_bana_mi(name)))
  ));
create policy f_ins on storage.objects for insert to authenticated with check (
  bucket_id = 'fotolar' and (
    ((storage.foldername(name))[1] = 'kisi' and (storage.foldername(name))[2] = (select auth.uid())::text)
    or ((storage.foldername(name))[1] = 'arac' and (
         ((storage.foldername(name))[3] <> 'ceza' and public.araci_gorebilir(public.try_uuid((storage.foldername(name))[2])))
         or public.arac_sahibi_mi(public.try_uuid((storage.foldername(name))[2]))))
  ));
create policy f_del on storage.objects for delete to authenticated using (
  bucket_id = 'fotolar' and (
    ((storage.foldername(name))[1] = 'kisi' and (storage.foldername(name))[2] = (select auth.uid())::text)
    or ((storage.foldername(name))[1] = 'arac' and public.arac_sahibi_mi(public.try_uuid((storage.foldername(name))[2])))
  ));

-- Canlı bildirimler (uygulama açıkken)
alter publication supabase_realtime add table public.arizalar, public.kira_odemeleri, public.izinler, public.kayip_esyalar, public.vardiyalar;
