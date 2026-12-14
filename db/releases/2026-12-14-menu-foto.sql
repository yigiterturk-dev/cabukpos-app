-- 2026-12-14: QR menü fotoğrafı + açıklaması
-- Sıra: bu dosya → db/rls.sql (RLS politikaları + public_menu_by_store/public_menu_by_brand/public_product_photo).

alter table products add column if not exists description text;

create table if not exists product_images (
  tenant_id uuid not null references tenants(id) on delete cascade,
  product_id uuid primary key references products(id) on delete cascade,
  mime text not null,
  data bytea not null,
  updated_at timestamptz not null default now()
);

create index if not exists product_images_tenant_idx on product_images (tenant_id);
