-- Reversements des livreurs : argent encaissé à la livraison, frais retenus, sommes déjà remises.
create table if not exists public.rider_remittances (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.shops(id) on delete cascade,
  rider_id uuid not null references public.riders(id) on delete cascade,
  amount integer not null check (amount > 0 and amount <= 1000000000),
  paid_on date not null default current_date,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists rider_remittances_store_idx on public.rider_remittances(store_id, paid_on desc);
alter table public.rider_remittances enable row level security;

-- À remettre = argent encaissé sur les commandes livrées - frais du livreur - sommes déjà remises.
create or replace function public.remittances_summary_server(p_secret text, p_slug text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  return jsonb_build_object('success', true,
    'riders', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'name', r.name, 'phone', r.phone,
        'delivered_count', coalesce(d.cnt, 0),
        'collected', coalesce(d.collected, 0),
        'fees', coalesce(d.fees, 0),
        'remitted', coalesce(m.paid, 0),
        'balance', coalesce(d.collected, 0) - coalesce(d.fees, 0) - coalesce(m.paid, 0)
      ) order by r.name)
      from riders r
      left join (select rider_id, count(*) cnt, sum(total_amount) collected, sum(rider_fee) fees
                 from orders where store_id = v and status = 'delivered' and rider_id is not null group by rider_id) d on d.rider_id = r.id
      left join (select rider_id, sum(amount) paid from rider_remittances where store_id = v group by rider_id) m on m.rider_id = r.id
      where r.store_id = v), '[]'::jsonb),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'rider_id', x.rider_id, 'rider_name', r.name, 'amount', x.amount, 'paid_on', x.paid_on, 'note', x.note) order by x.paid_on desc, x.created_at desc)
      from (select * from rider_remittances where store_id = v order by paid_on desc, created_at desc limit 100) x
      join riders r on r.id = x.rider_id), '[]'::jsonb));
end $$;

create or replace function public.remittance_add_server(p_secret text, p_slug text, p_remittance jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid; v_rider uuid; v_amt int;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  v_amt := coalesce(nullif(p_remittance->>'amount','')::int, 0);
  if v_amt <= 0 then return jsonb_build_object('success', false, 'error', 'Montant invalide'); end if;
  select id into v_rider from riders where id = nullif(p_remittance->>'rider_id','')::uuid and store_id = v;
  if v_rider is null then return jsonb_build_object('success', false, 'error', 'Livreur introuvable'); end if;
  insert into rider_remittances(store_id, rider_id, amount, paid_on, note)
  values (v, v_rider, v_amt, coalesce(nullif(p_remittance->>'paid_on','')::date, current_date), nullif(left(trim(coalesce(p_remittance->>'note','')), 200), ''));
  return jsonb_build_object('success', true);
end $$;

create or replace function public.remittance_delete_server(p_secret text, p_slug text, p_id uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  delete from rider_remittances where id = p_id and store_id = public._shop_id_by_slug(p_slug);
  return jsonb_build_object('success', true);
end $$;

do $$ declare f text; begin
  foreach f in array array['remittances_summary_server(text,text)','remittance_add_server(text,text,jsonb)','remittance_delete_server(text,text,uuid)']
  loop
    execute format('revoke execute on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated, service_role', f);
  end loop;
end $$;
