-- 2026-12-15: şube Google yorum bağlantısı (QR menü ve sipariş sonrası "Bizi değerlendir").
alter table stores add column if not exists google_review_url text;
