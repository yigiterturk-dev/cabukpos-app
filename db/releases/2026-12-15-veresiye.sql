-- 2026-12-15: veresiye/cari hesap
alter type pay_method add value if not exists 'veresiye';

create table if not exists customer_ledger (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  store_id uuid not null references stores(id) on delete cascade,
  customer_id uuid not null references customers(id) on delete cascade,
  sale_id uuid references sales(id) on delete set null,
  kind text not null check (kind in ('borc','tahsilat')),
  amount integer not null check (amount > 0),
  note text,
  created_by uuid references staff(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists customer_ledger_customer_idx on customer_ledger (tenant_id, customer_id, created_at);
