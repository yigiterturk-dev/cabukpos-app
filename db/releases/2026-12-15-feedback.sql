-- 2026-12-15: müşteri memnuniyeti (sipariş sonrası 1–5 yıldız + not)
create table if not exists feedback (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  store_id uuid not null references stores(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  note text,
  source text not null default 'menu',
  created_at timestamptz not null default now()
);
create index if not exists feedback_tenant_idx on feedback (tenant_id, created_at);
