-- 2026-12-15: günlük personel görevleri
create table if not exists staff_tasks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  store_id uuid not null references stores(id) on delete cascade,
  title text not null,
  note text,
  due_date date not null,
  assigned_staff_id uuid references staff(id) on delete set null,
  done_at timestamptz,
  done_by uuid references staff(id) on delete set null,
  created_by uuid references staff(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists staff_tasks_store_idx on staff_tasks (tenant_id, store_id, due_date);
