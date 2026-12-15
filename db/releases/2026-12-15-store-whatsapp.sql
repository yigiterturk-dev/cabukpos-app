-- 2026-12-15: şube WhatsApp sipariş hattı (QR menüde "WhatsApp'tan sipariş ver").
alter table stores add column if not exists whatsapp text;
