alter table public.shops add column if not exists accounting_start_date date not null default current_date;
update public.shops set accounting_start_date = '2026-12-05';
