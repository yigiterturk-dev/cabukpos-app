-- scripts/seed-demo-ek2.sql — menemen demo: paket bölgeleri, müşteri adresleri, fiyat listeleri, büyüme kampanyaları, garson çağrıları.
-- seed-demo-ek.sql'den sonra. Kullanım aynı (psql -v ON_ERROR_STOP=1). Tekrar çalışmaz (paket bölgesi varsa durur).
begin;
do $$
declare t uuid; st uuid; usr uuid; z uuid[]; pl uuid;
begin
  select tenant_id, id into t, usr from users where email = 'menemen@example.com';
  perform set_config('app.tenant_id', t::text, true);
  if exists (select 1 from delivery_zones where tenant_id = t) then raise exception 'ek2 zaten var'; end if;
  select id into st from stores where tenant_id = t order by created_at limit 1;

  insert into delivery_zones (tenant_id, store_id, name, fee, min_order, start_min, end_min, sort) values
    (t, st, 'Yakın çevre (1 km)', 0, 25000, 540, 930, 1),
    (t, st, 'Orta mesafe (1–3 km)', 3000, 35000, 540, 930, 2),
    (t, st, 'Uzak (3–5 km)', 6000, 50000, 540, 900, 3);
  select array_agg(id order by sort) into z from delivery_zones where tenant_id = t;

  insert into customer_addresses (tenant_id, customer_id, label, address, directions, zone_id, last_used_at)
    select t, c.id, (array['Ev', 'İş', 'Ev'])[1 + n % 3], 'Örnek Sk. No:' || (3 + n * 7) || ' D:' || (1 + n % 9), case when n % 4 = 0 then 'Zili çalmayın, arayın' end,
      z[1 + n % 3], now() - (n || ' days')::interval
    from (select id, row_number() over (order by created_at) n from customers where tenant_id = t) c where n <= 14;

  insert into price_lists (tenant_id, name, kind, percent, days, start_min, end_min, store_id, sort) values
    (t, 'Erken kahvaltı %10', 'yuzde', 10, array[1,2,3,4,5], 540, 600, st, 1);
  insert into price_lists (tenant_id, name, kind, days, start_min, end_min, store_id, sort)
    values (t, 'Hafta sonu', 'fiyat', array[0,6], 540, 960, st, 2) returning id into pl;
  insert into price_list_items (tenant_id, list_id, product_id, price)
    select t, pl, id, price + 1000 from products where tenant_id = t and sellable and name like '%Menemen';

  insert into growth_campaigns (tenant_id, name, segment, message, channel, status, audience_count, created_by, approved_by, approved_at, created_at) values
    (t, 'Seni özledik', 'dormant_30', 'Bir süredir uğramadın; bu hafta menemenin yanında çay bizden.', 'manual', 'taslak',
      (select count(*) from customers where tenant_id = t and marketing_consent and (last_order_at is null or last_order_at < now() - interval '30 days')), usr, null, null, now() - interval '2 days'),
    (t, 'Hafta sonu kahvaltısı', 'active_30', 'Cumartesi-pazar 09:00''da masanı ayırt, sıra beklemeden kahvaltı.', 'manual', 'taslak',
      (select count(*) from customers where tenant_id = t and marketing_consent and last_order_at >= now() - interval '30 days'), usr, usr, now() - interval '1 day', now() - interval '3 days'),
    (t, 'Kasım duyurusu', 'all_consented', 'Pastırmalı menemen menüde!', 'manual', 'arsiv',
      (select count(*) from customers where tenant_id = t and marketing_consent), usr, usr, now() - interval '25 days', now() - interval '26 days');

  insert into table_calls (tenant_id, store_id, table_id, note, created_at)
    select t, st, id, x.note, now() - x.dk * interval '1 min' from tables cross join (values ('B4', 'Hesap', 2), ('S4', 'Çay tazeleme', 1)) x(ad, note, dk)
    where tenant_id = t and name = x.ad;
  raise notice 'ek2 tamam';
end $$;
commit;
