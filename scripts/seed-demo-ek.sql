-- scripts/seed-demo-ek.sql — menemen demo kiracısında satış dışındaki ekranları doldurur
-- (müşteri/sadakat, tedarikçi/alış/cari, hammadde+reçete+stok, sayım, seçenek, personel/vardiya/mesai/görev,
-- rezervasyon, kupon, hediye kartı, yorum). Önce seed-demo.ts ile satışlar basılmış olmalı.
-- Kullanım (keybuda): docker exec -i cabukpos-test-db psql -U cabukpos -d cabukpos -v ON_ERROR_STOP=1 < seed-demo-ek.sql
-- Tekrar çalıştırılırsa durur (tedarikçi varsa). Yalnız demo hesabı içindir.
begin;
do $$
declare
  t uuid; st uuid; usr uuid; mud uuid; s_elif uuid; s_mert uuid; s_zeynep uuid; s_burak uuid;
  sr record; ing record; p record; c uuid; pid uuid; cnt uuid; g_ekmek uuid; g_ekstra uuid; o uuid;
  d int; w int; q int; tot int; i int; ids uuid[]; tbl uuid[]; cust uuid[]; staffs uuid[];
  day0 date := current_date;
begin
  select tenant_id, id into t, usr from users where email = 'menemen@example.com';
  if t is null then raise exception 'demo kiracı yok'; end if;
  perform set_config('app.tenant_id', t::text, true);
  if exists (select 1 from suppliers where tenant_id = t) then raise exception 'ek demo veri zaten var'; end if;
  select id into st from stores where tenant_id = t order by created_at limit 1;
  select id into mud from staff where tenant_id = t and role = 'mudur' order by created_at limit 1;
  select array_agg(id) into tbl from tables where tenant_id = t and active;

  -- Personel
  insert into staff (tenant_id, name, role, pin_hash) values (t, 'Elif Kaya', 'kasiyer', '') returning id into s_elif;
  insert into staff (tenant_id, name, role, pin_hash) values (t, 'Mert Aydın', 'garson', '') returning id into s_mert;
  insert into staff (tenant_id, name, role, pin_hash) values (t, 'Zeynep Arslan', 'garson', '') returning id into s_zeynep;
  insert into staff (tenant_id, name, role, pin_hash) values (t, 'Burak Şahin', 'garson', '') returning id into s_burak;
  staffs := array[s_elif, s_mert, s_zeynep, s_burak];
  -- Satışları personele dağıt: masa → garsonlar, kasa/paket → kasiyer (müdür payı korunur)
  update sales set staff_id = (array[s_mert, s_zeynep, s_burak])[1 + floor(random() * 3)::int]
    where tenant_id = t and channel = 'masa' and random() < 0.8;
  update sales set staff_id = s_elif where tenant_id = t and channel <> 'masa' and random() < 0.7;
  update shifts set opened_by = s_elif, closed_by = case when closed_by is null then null else s_elif end where tenant_id = t;

  -- Mesai (son 14 gün) + bugün açık kayıtlar
  for d in 1..14 loop
    foreach pid in array staffs loop
      if random() < 0.85 then
        insert into attendance (tenant_id, store_id, staff_id, starts_at, ends_at, recorded_by, ended_by)
        values (t, st, pid, (day0 - d) + time '07:20' + random() * interval '25 min', (day0 - d) + time '16:30' + random() * interval '40 min', 'user:' || usr, 'user:' || usr);
      end if;
    end loop;
  end loop;
  foreach pid in array array[s_elif, s_mert, s_zeynep] loop
    insert into attendance (tenant_id, store_id, staff_id, starts_at, recorded_by) values (t, st, pid, day0 + time '07:25' + random() * interval '20 min', 'user:' || usr);
  end loop;

  -- Vardiya planı (geçen hafta tamamlandı, bu/gelecek hafta planlandı)
  for d in -7..7 loop
    foreach pid in array staffs loop
      if (extract(dow from day0 + d) in (0, 6)) or random() < 0.75 then
        insert into staff_plans (tenant_id, store_id, staff_id, kind, title, starts_at, ends_at, break_minutes, status, created_by)
        values (t, st, pid, 'vardiya', case when pid = s_elif then 'Kasa' else 'Salon' end,
          (day0 + d) + time '07:30', (day0 + d) + time '16:30', 45,
          case when d < 0 then 'tamamlandi' when d = 0 then 'suruyor' else 'planlandi' end, usr);
      end if;
    end loop;
  end loop;

  -- Görevler
  insert into staff_tasks (tenant_id, store_id, title, note, due_date, assigned_staff_id, done_at, done_by, created_by) values
    (t, st, 'Çay ocağı kireç temizliği', 'Haftalık', day0 - 3, s_mert, now() - interval '3 days', s_mert, mud),
    (t, st, 'Teras masalarını sil ve şemsiyeleri aç', null, day0, s_zeynep, now() - interval '5 hours', s_zeynep, mud),
    (t, st, 'Yumurta siparişi teyidi', 'Cuma teslimat için 30 koli', day0, s_elif, null, null, mud),
    (t, st, 'Gün sonu kasa sayımı', null, day0, s_elif, null, null, mud),
    (t, st, 'Buzdolabı sıcaklık kontrol formu', 'Sabah ve öğlen', day0, s_burak, null, null, mud),
    (t, st, 'Menü kartlarını yenile', 'Yeni fiyatlar basılacak', day0 + 2, s_zeynep, null, null, mud),
    (t, st, 'Davlumbaz filtre değişimi', null, day0 + 4, s_mert, null, null, mud),
    (t, st, 'Hafta sonu ekstra garson ayarla', null, day0 + 3, null, null, null, mud);

  -- Seçenekler
  insert into option_groups (tenant_id, name, min, max, sort) values (t, 'Ekmek', 1, 1, 1) returning id into g_ekmek;
  insert into options (tenant_id, group_id, name, delta, sort) values (t, g_ekmek, 'Köy ekmeği', 0, 1), (t, g_ekmek, 'Tam buğday', 0, 2), (t, g_ekmek, 'Glutensiz', 2500, 3);
  insert into option_groups (tenant_id, name, min, max, sort) values (t, 'Ekstra', 0, 3, 2) returning id into g_ekstra;
  insert into options (tenant_id, group_id, name, delta, sort) values (t, g_ekstra, 'Ekstra kaşar', 3000, 1), (t, g_ekstra, 'Ekstra sucuk', 4500, 2), (t, g_ekstra, 'Acı biber', 0, 3), (t, g_ekstra, 'Soğanlı', 0, 4);
  insert into product_option_groups (tenant_id, product_id, group_id, sort)
    select t, p2.id, g.id, g.sort from products p2 cross join (values (g_ekmek, 1), (g_ekstra, 2)) g(id, sort)
    where p2.tenant_id = t and p2.name like '%Menemen';

  -- Hammaddeler
  create temp table ing_def (name text, unit stock_unit, cost int, min_stock int, sup text, kritik bool) on commit drop;
  insert into ing_def values
    ('Yumurta', 'adet', 450, 90000, 'Taze Yumurta Çiftliği', false),
    ('Domates', 'kg', 4500, 6000, 'Bereket Sebze Meyve', false),
    ('Sivri Biber', 'kg', 6000, 3000, 'Bereket Sebze Meyve', false),
    ('Portakal', 'kg', 3500, 25000, 'Bereket Sebze Meyve', true),
    ('Sucuk', 'kg', 90000, 2000, 'Anadolu Şarküteri', false),
    ('Kaşar Peyniri', 'kg', 55000, 2500, 'Anadolu Şarküteri', false),
    ('Pastırma', 'kg', 180000, 5000, 'Anadolu Şarküteri', true),
    ('Kavurma', 'kg', 120000, 1000, 'Anadolu Şarküteri', false),
    ('Beyaz Peynir', 'kg', 28000, 3000, 'Anadolu Şarküteri', false),
    ('Zeytin', 'kg', 22000, 2000, 'Anadolu Şarküteri', false),
    ('Tereyağı', 'kg', 70000, 2000, 'Anadolu Şarküteri', false),
    ('Köy Ekmeği', 'adet', 2000, 25000, 'Kardeşler Fırını', false),
    ('Tost Ekmeği', 'adet', 1200, 15000, 'Kardeşler Fırını', false),
    ('Simit (fırın)', 'adet', 1000, 30000, 'Kardeşler Fırını', false),
    ('Siyah Çay', 'kg', 40000, 2000, 'Karadeniz Çay Dağıtım', false),
    ('Türk Kahvesi (çekirdek)', 'kg', 90000, 5000, 'Karadeniz Çay Dağıtım', true),
    ('Ayran 200 ml', 'adet', 900, 48000, 'İçecek Toptan', false),
    ('Su 0,5 L (koli)', 'adet', 400, 48000, 'İçecek Toptan', false);
  insert into suppliers (tenant_id, name, phone, tax_no, note)
    select distinct t, sup, '90212555' || lpad((100 + row_number() over ())::text, 4, '0'), null, null from (select distinct sup from ing_def) x;
  update suppliers set note = 'Salı ve cuma teslimat' where tenant_id = t and name = 'Taze Yumurta Çiftliği';
  update suppliers set note = 'Her sabah 06:30' where tenant_id = t and name = 'Kardeşler Fırını';
  insert into products (tenant_id, name, price, vat_rate, kind, track_stock, sellable, unit, cost, cost_at, min_stock, active)
    select t, name, 0, 1, 'adet', true, false, unit, cost, now(), min_stock, true from ing_def;

  -- Reçeteler (ürün adı, hammadde, miktar milli)
  create temp table rec_def (prod text, ing text, q int) on commit drop;
  insert into rec_def
    select m, x.ing, x.q from unnest(array['Sade Menemen','Sucuklu Menemen','Kaşarlı Menemen','Pastırmalı Menemen','Kavurmalı Menemen']) m,
      (values ('Yumurta', 3000), ('Domates', 150), ('Sivri Biber', 50), ('Tereyağı', 15), ('Köy Ekmeği', 500)) x(ing, q);
  insert into rec_def values ('Sucuklu Menemen', 'Sucuk', 60), ('Kaşarlı Menemen', 'Kaşar Peyniri', 50), ('Pastırmalı Menemen', 'Pastırma', 40), ('Kavurmalı Menemen', 'Kavurma', 60),
    ('Sahanda Yumurta', 'Yumurta', 2000), ('Sahanda Yumurta', 'Tereyağı', 10), ('Sahanda Yumurta', 'Köy Ekmeği', 500),
    ('Omlet', 'Yumurta', 3000), ('Omlet', 'Tereyağı', 10), ('Omlet', 'Köy Ekmeği', 500), ('Haşlanmış Yumurta', 'Yumurta', 2000),
    ('Tost', 'Tost Ekmeği', 1000), ('Tost', 'Beyaz Peynir', 40), ('Kaşarlı Tost', 'Tost Ekmeği', 1000), ('Kaşarlı Tost', 'Kaşar Peyniri', 60), ('Kaşarlı Tost', 'Tereyağı', 5),
    ('Simit', 'Simit (fırın)', 1000), ('Beyaz Peynir Porsiyon', 'Beyaz Peynir', 100), ('Zeytin Porsiyon', 'Zeytin', 80),
    ('Çay', 'Siyah Çay', 8), ('Türk Kahvesi', 'Türk Kahvesi (çekirdek)', 7), ('Ayran', 'Ayran 200 ml', 1000), ('Su 0,5 L', 'Su 0,5 L (koli)', 1000), ('Portakal Suyu', 'Portakal', 400);
  insert into recipe_items (tenant_id, product_id, ingredient_id, qty_milli)
    select t, p2.id, i2.id, r.q from rec_def r
    join products p2 on p2.tenant_id = t and p2.name = r.prod and p2.sellable
    join products i2 on i2.tenant_id = t and i2.name = r.ing and not i2.sellable;
  insert into recipe_items (tenant_id, option_id, ingredient_id, qty_milli)
    select t, o2.id, i2.id, x.q from (values ('Ekstra kaşar', 'Kaşar Peyniri', 30), ('Ekstra sucuk', 'Sucuk', 40)) x(opt, ing, q)
    join options o2 on o2.tenant_id = t and o2.name = x.opt join products i2 on i2.tenant_id = t and i2.name = x.ing;

  -- Günlük reçete tüketimi (geçmiş satışlardan)
  create temp table tuketim on commit drop as
    select i2.id ing_id, s.created_at::date gun, sum(sl.qty_milli::bigint * ri.qty_milli / 1000)::int miktar
    from sales s join sale_lines sl on sl.sale_id = s.id join recipe_items ri on ri.product_id = sl.product_id
    join products i2 on i2.id = ri.ingredient_id
    where s.tenant_id = t and s.status = 'kapandi' group by 1, 2;
  insert into stock_movements (tenant_id, store_id, product_id, kind, qty_milli, at, actor, note)
    select t, st, ing_id, 'recete', -miktar, gun + time '16:45', 'user:' || usr, 'Günlük reçete tüketimi' from tuketim where miktar > 0;

  -- Açılış sayımı (31 gün önce): ~1 haftalık tüketim
  insert into stock_movements (tenant_id, store_id, product_id, kind, qty_milli, at, actor, note)
    select t, st, i2.id, 'sayim', greatest(coalesce((select sum(miktar) from tuketim where ing_id = i2.id), 0) / 4, i2.min_stock * 2), day0 - 31 + time '07:00', 'user:' || usr, 'Açılış sayımı'
    from products i2 where i2.tenant_id = t and not i2.sellable and i2.track_stock;

  -- Haftalık alışlar (tedarikçi başına), kritik ürünlerde son alış eksik
  for sr in select id, name from suppliers where tenant_id = t loop
    for w in 0..4 loop
      d := 30 - w * 7;
      insert into purchases (tenant_id, store_id, supplier_id, doc_no, date, total, note, created_by, created_at)
        values (t, st, sr.id, 'IRS-' || to_char(day0 - d, 'MMDD') || '-' || substr(md5(sr.name), 1, 3), day0 - d, 0, null, usr, (day0 - d) + time '07:15')
        returning id into pid;
      tot := 0;
      for ing in select i2.id, i2.cost, i2.unit, def.kritik from ing_def def join products i2 on i2.tenant_id = t and i2.name = def.name and not i2.sellable where def.sup = sr.name loop
        select coalesce(sum(miktar), 0) into q from tuketim where tuketim.ing_id = ing.id and gun > day0 - d and gun <= day0 - d + 7;
        q := (q * case when ing.kritik and w >= 3 then 0.6 else 1.12 end)::int;
        if ing.unit = 'adet' then q := greatest(1000, (q / 1000 + 1) * 1000); else q := greatest(500, (q / 500 + 1) * 500); end if;
        insert into purchase_lines (tenant_id, purchase_id, product_id, qty_milli, unit_cost, total, vat_rate)
          values (t, pid, ing.id, q, (ing.cost * (0.94 + w * 0.015))::int, ((ing.cost * (0.94 + w * 0.015))::int::bigint * q / 1000)::int, 1);
        insert into stock_movements (tenant_id, store_id, product_id, kind, qty_milli, at, actor, purchase_id, note)
          values (t, st, ing.id, 'alis', q, (day0 - d) + time '07:15', 'user:' || usr, pid, sr.name);
        tot := tot + ((ing.cost * (0.94 + w * 0.015))::int::bigint * q / 1000)::int;
      end loop;
      update purchases set total = tot where id = pid;
    end loop;
    -- Ödemeler: ilk 4 haftanın çoğu ödendi, son hafta açık → cari bakiye
    insert into supplier_payments (tenant_id, supplier_id, amount, method, date, note, created_by)
      select t, sr.id, (sum(total) * 0.85)::int, 'havale', day0 - 5, 'Kasım hesabı', usr from purchases where supplier_id = sr.id and date < day0 - 7;
  end loop;

  -- Fire
  insert into stock_movements (tenant_id, store_id, product_id, kind, qty_milli, at, actor, note)
    select t, st, id, 'fire', -x.q, day0 - x.d + time '10:00', 'user:' || usr, x.note
    from (values ('Yumurta', 12000, 9, 'Koli kırık geldi'), ('Domates', 1500, 6, 'Bozuldu'), ('Köy Ekmeği', 6000, 2, 'Bayatladı'), ('Portakal', 2000, 4, 'Çürük')) x(n, q, d, note)
    join products on tenant_id = t and name = x.n and not sellable;

  -- Kapanmış sayım (3 gün önce): beklenen = o anki seviye, sayılan küçük farklarla
  insert into stock_counts (tenant_id, store_id, status, opened_by, closed_by, closed_at, note, created_at)
    values (t, st, 'kapandi', 'user:' || usr, 'user:' || usr, day0 - 3 + time '17:20', 'Haftalık sayım', day0 - 3 + time '17:00') returning id into cnt;
  insert into stock_count_lines (tenant_id, count_id, product_id, expected_milli, counted_milli)
    select t, cnt, i2.id, lv.q, greatest(0, lv.q - case when random() < 0.4 then (lv.q * random() * 0.04)::int else 0 end)
    from products i2 cross join lateral (
      select coalesce((select qty_milli from stock_movements where product_id = i2.id and kind = 'sayim' order by at desc limit 1), 0)
        + coalesce((select sum(qty_milli) from stock_movements where product_id = i2.id and kind <> 'sayim' and at < day0 - 3 + time '17:20'), 0) q) lv
    where i2.tenant_id = t and not i2.sellable and i2.track_stock;
  insert into stock_movements (tenant_id, store_id, product_id, kind, qty_milli, at, actor, note)
    select t, st, product_id, 'sayim', counted_milli, day0 - 3 + time '17:20', 'user:' || usr, 'Haftalık sayım' from stock_count_lines where count_id = cnt;

  -- Müşteriler + sadakat
  insert into customers (tenant_id, phone, name, note, marketing_consent, marketing_consent_at, marketing_consent_source, created_at)
    select t, '90555' || lpad((2100000 + n * 3917)::text, 7, '0'), nm,
      case when n % 9 = 0 then 'Çayı açık sever' when n % 11 = 0 then 'Glutensiz ekmek' end,
      n % 3 <> 0, case when n % 3 <> 0 then now() - (n || ' days')::interval end, case when n % 3 <> 0 then 'kasa' end,
      now() - ((40 - n) || ' days')::interval
    from unnest(array['Ahmet Yılmaz','Ayşe Demir','Mehmet Çelik','Fatma Koç','Can Öztürk','Selin Aksoy','Emre Doğan','Deniz Kurt','Cem Yıldız','Ece Polat',
      'Kerem Aslan','Gizem Şimşek','Barış Erdem','İrem Kılıç','Onur Tekin','Merve Güneş','Serkan Acar','Buse Karaca','Tolga Uçar','Pınar Ateş',
      'Hakan Bulut','Ezgi Toprak','Murat Kaplan','Seda Yavuz','Kaan Özkan','Duygu Tan','Arda Sevim','Nazlı Çınar','Ozan Bilgin','Damla Er',
      'Berk Altun','Elif Sarı','Uğur Bozkurt','Cansu Oral','Volkan Ekinci','Sibel Uysal']) with ordinality x(nm, n);
  select array_agg(id order by created_at) into cust from customers where tenant_id = t;
  update sales s set customer_id = cust[1 + floor(power(random(), 1.8) * array_length(cust, 1))::int]
    where s.tenant_id = t and s.status = 'kapandi' and random() < 0.3;
  update customers c set last_order_at = (select max(created_at) from sales where customer_id = c.id) where c.tenant_id = t;
  insert into loyalty_settings (tenant_id, enabled, kurus_per_point, kurus_per_redeem, min_redeem_points) values (t, true, 10000, 100, 20)
    on conflict (tenant_id) do update set enabled = true;
  insert into loyalty_events (tenant_id, customer_id, sale_id, kind, points, note, actor, created_at)
    select t, customer_id, id, 'kazanc', total / 10000, null, 'device:' || device_id, created_at from sales where tenant_id = t and customer_id is not null and total >= 10000;
  insert into loyalty_events (tenant_id, customer_id, kind, points, note, actor, created_at)
    select t, customer_id, 'harcanma', -20, 'Bedava kahvaltı çayı', 'user:' || usr, max(created_at) + interval '1 minute'
    from loyalty_events where tenant_id = t group by customer_id having sum(points) >= 40;

  -- Kuponlar
  insert into coupons (tenant_id, code, kind, value, min_subtotal, max_discount, starts_at, ends_at, usage_limit, per_customer_limit, used_count, status, note, created_by) values
    (t, 'HOSGELDIN10', 'yuzde', 10, 0, 5000, now() - interval '30 days', now() + interval '60 days', null, 1, 23, 'acik', 'İlk ziyarete %10', usr),
    (t, 'PAZAR50', 'tutar', 5000, 40000, null, now() - interval '14 days', now() + interval '30 days', 200, 2, 41, 'acik', 'Hafta sonu 400 TL üstü 50 TL', usr),
    (t, 'HAFTAICI15', 'yuzde', 15, 20000, 6000, now() - interval '20 days', now() + interval '20 days', 300, 3, 37, 'acik', 'Pzt–Per 09:00–11:00', usr),
    (t, 'KASIM20', 'yuzde', 20, 0, 8000, now() - interval '45 days', now() - interval '15 days', 100, 1, 100, 'kapali', 'Kasım kampanyası (bitti)', usr);

  -- Hediye kartları
  for i in 1..6 loop
    q := (array[50000, 100000, 25000, 75000, 100000, 50000])[i];
    insert into gift_cards (tenant_id, code, initial_kurus, balance_kurus, status, expires_at, note, created_by, created_at)
      values (t, 'MNM' || (40210 + i * 731), q, case when i = 3 then 0 else q - (array[0, 38500, 0, 21000, 64500, 0])[i] end,
        (case when i = 3 then 'bitti' else 'aktif' end)::gift_card_status, now() + interval '1 year', (array['Doğum günü hediyesi', 'Kurumsal', 'Yılbaşı', null, 'Kurumsal', null])[i], usr, now() - ((25 - i * 3) || ' days')::interval)
      returning id into pid;
    insert into gift_card_events (tenant_id, card_id, kind, amount_kurus, note, actor, created_at) values (t, pid, 'yukleme', q, 'Satış', 'user:' || usr, now() - ((25 - i * 3) || ' days')::interval);
    if i in (2, 3, 4, 5) then
      insert into gift_card_events (tenant_id, card_id, kind, amount_kurus, note, actor, created_at)
        values (t, pid, 'harcama', -(array[0, 38500, 25000, 21000, 64500, 0])[i], null, 'user:' || usr, now() - ((10 - i) || ' days')::interval);
    end if;
  end loop;

  -- Rezervasyon ayarı + rezervasyonlar
  insert into reservation_settings (store_id, tenant_id, enabled, open_minute, close_minute, duration_minutes, slot_minutes, advance_days)
    values (st, t, true, 540, 930, 90, 30, 30) on conflict (store_id) do update set enabled = true;
  for d in -6..8 loop
    for i in 1..(case when extract(dow from day0 + d) in (0, 6) then 4 else 1 + floor(random() * 2)::int end) loop
      insert into reservations (tenant_id, store_id, name, phone, guests, at, table_id, status, note)
        values (t, st, (array['Yılmaz ailesi','Selin A.','Ofis kahvaltısı','Kerem B.','Doğum günü – Ece','Merve G.','Can Ö.','Arkadaş grubu','Pınar A.','Tolga U.'])[1 + floor(random() * 10)::int],
          '90555' || lpad((3000000 + floor(random() * 999999))::text, 7, '0'), 2 + floor(random() * 5)::int,
          (day0 + d) + time '09:00' + (floor(random() * 8) * interval '30 min'), tbl[1 + floor(random() * array_length(tbl, 1))::int],
          case when d < 0 then (case when random() < 0.85 then 'geldi' when random() < 0.5 then 'gelmedi' else 'iptal' end)::reservation_status
               when d = 0 then 'onaylandi' else (case when random() < 0.6 then 'onaylandi' else 'bekliyor' end)::reservation_status end,
          case when random() < 0.25 then (array['Cam kenarı', 'Bebek sandalyesi', 'Pasta getirecekler', 'Teras olursa'])[1 + floor(random() * 4)::int] end);
    end loop;
  end loop;

  -- Müşteri yorumları (QR menü)
  insert into feedback (tenant_id, store_id, rating, note, source, created_at)
    select t, st, r, case when random() < 0.6 then (case when r >= 4 then (array['Sucuklu menemen efsane', 'Çay hiç bitmedi, teşekkürler', 'Hızlı servis', 'Ekmek sıcacıktı', 'Hafta sonu bile çabuk geldi', 'Pastırmalı tam kıvamında'])[1 + floor(random() * 6)::int]
      else (array['Hafta sonu çok bekledik', 'Menemen biraz tuzluydu', 'Masa geç temizlendi'])[1 + floor(random() * 3)::int] end) end,
      'menu', now() - random() * interval '30 days'
    from (select case when random() < 0.62 then 5 when random() < 0.75 then 4 when random() < 0.6 then 3 else 2 end r from generate_series(1, 48)) x;

  raise notice 'ek demo veri tamam: kiracı %', t;
end $$;
commit;
