-- Comptabilité : lots d'achat (coût réel par achat), coût des ventes en FIFO, rapport mensuel et salaire de 10 %.

create table if not exists public.purchase_lots (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.shops(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  purchased_on date not null default current_date,
  quantity integer not null check (quantity > 0 and quantity <= 1000000),
  unit_cost integer not null check (unit_cost >= 0 and unit_cost <= 100000000),
  shipping_cost integer not null default 0 check (shipping_cost >= 0 and shipping_cost <= 100000000),
  note text,
  created_at timestamptz not null default now()
);
create index if not exists purchase_lots_store_product_idx on public.purchase_lots(store_id, product_id, purchased_on, created_at);
alter table public.purchase_lots enable row level security;

create or replace function public.purchase_add_server(p_secret text, p_slug text, p_lot jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid; v_prod uuid; v_key text;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  v_key := nullif(p_lot->>'product_id', '');
  select id into v_prod from products where store_id = v and (id::text = v_key or legacy_id = v_key) limit 1;
  if v_prod is null then
    return jsonb_build_object('success', false, 'error', 'Produit introuvable dans cette boutique');
  end if;
  insert into purchase_lots(store_id, product_id, purchased_on, quantity, unit_cost, shipping_cost, note)
  values (v, v_prod, coalesce(nullif(p_lot->>'purchased_on', '')::date, current_date),
          (p_lot->>'quantity')::int, (p_lot->>'unit_cost')::int, coalesce((p_lot->>'shipping_cost')::int, 0), nullif(p_lot->>'note', ''));
  return jsonb_build_object('success', true);
exception when others then
  return jsonb_build_object('success', false, 'error', 'Enregistrement impossible : vérifiez les montants et la quantité');
end $$;

create or replace function public.purchase_delete_server(p_secret text, p_slug text, p_id uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  delete from purchase_lots where id = p_id and store_id = v;
  return jsonb_build_object('success', true);
end $$;

create or replace function public.purchase_list_server(p_secret text, p_slug text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  return jsonb_build_object('success', true,
    'lots', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'product_id', l.product_id, 'product_title', p.title, 'purchased_on', l.purchased_on,
                                          'quantity', l.quantity, 'unit_cost', l.unit_cost, 'shipping_cost', l.shipping_cost, 'note', l.note)
                       order by l.purchased_on desc, l.created_at desc)
      from purchase_lots l join products p on p.id = l.product_id where l.store_id = v), '[]'::jsonb));
end $$;

-- Rapport : chaque vente livrée reçoit son coût en FIFO (lots les plus anciens d'abord), frais de transport compris.
-- Une vente sans lot suffisant garde le coût enregistré sur la ligne de commande.
create or replace function public.accounting_report_server(p_secret text, p_slug text, p_from date, p_to date) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid; r jsonb;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;

  create temp table _sales on commit drop as
  select oi.id as item_id, o.id as order_id, o.order_number, oi.product_id, oi.title_snapshot, oi.quantity as q,
         coalesce(o.delivered_at, o.updated_at) as at, oi.unit_cost_snapshot as snap_cost,
         sum(oi.quantity) over (partition by oi.product_id order by coalesce(o.delivered_at, o.updated_at), oi.id) - oi.quantity as s0,
         sum(oi.quantity) over (partition by oi.product_id order by coalesce(o.delivered_at, o.updated_at), oi.id) as s1
  from order_items oi join orders o on o.id = oi.order_id
  where o.store_id = v and o.status = 'delivered';

  create temp table _lots on commit drop as
  select l.id as lot_id, l.product_id, l.purchased_on, l.quantity,
         (l.unit_cost + case when l.quantity > 0 then l.shipping_cost::numeric / l.quantity else 0 end) as unit_full,
         sum(l.quantity) over (partition by l.product_id order by l.purchased_on, l.created_at, l.id) - l.quantity as l0,
         sum(l.quantity) over (partition by l.product_id order by l.purchased_on, l.created_at, l.id) as l1
  from purchase_lots l where l.store_id = v;

  create temp table _alloc on commit drop as
  select s.item_id, s.order_id, s.order_number, s.product_id, s.title_snapshot, s.at, lt.lot_id, lt.purchased_on,
         least(s.s1, lt.l1) - greatest(s.s0, lt.l0) as qty, lt.unit_full as unit_cost
  from _sales s join _lots lt on lt.product_id = s.product_id and least(s.s1, lt.l1) > greatest(s.s0, lt.l0);

  -- Unités non couvertes par un lot : coût enregistré sur la ligne de commande
  insert into _alloc
  select s.item_id, s.order_id, s.order_number, s.product_id, s.title_snapshot, s.at, null, null,
         s.q - coalesce((select sum(a.qty) from _alloc a where a.item_id = s.item_id), 0), s.snap_cost
  from _sales s
  where s.q - coalesce((select sum(a.qty) from _alloc a where a.item_id = s.item_id), 0) > 0;

  r := jsonb_build_object('success', true,
    'months', coalesce((
      select jsonb_agg(m order by m->>'month' desc) from (
        select jsonb_build_object(
          'month', to_char(x.month, 'YYYY-MM'),
          'revenue', x.revenue, 'cogs', x.cogs, 'rider_fees', x.rider_fees, 'expenses', x.expenses,
          'net_before_salary', x.revenue - x.cogs - x.rider_fees - x.expenses,
          'salary', greatest(0, round((x.revenue - x.cogs - x.rider_fees - x.expenses) * 0.10)),
          'profit_in_pocket', (x.revenue - x.cogs - x.rider_fees - x.expenses) - greatest(0, round((x.revenue - x.cogs - x.rider_fees - x.expenses) * 0.10))
        ) as m
        from (
          select date_trunc('month', d.m) as month,
                 coalesce(sum(d.revenue), 0) as revenue,
                 coalesce(sum(d.cogs), 0) as cogs,
                 coalesce(sum(d.rider_fees), 0) as rider_fees,
                 coalesce(sum(d.expenses), 0) as expenses
          from (
            select (coalesce(o.delivered_at, o.updated_at))::date as m, o.total_amount as revenue, 0::numeric as cogs, o.rider_fee as rider_fees, 0::numeric as expenses
            from orders o where o.store_id = v and o.status = 'delivered' and (coalesce(o.delivered_at, o.updated_at))::date between p_from and p_to
            union all
            select a.at::date, 0, sum(a.qty * a.unit_cost), 0, 0 from _alloc a where a.at::date between p_from and p_to group by a.at::date
            union all
            select x.spent_on, 0, 0, 0, x.amount from expenses x where x.store_id = v and x.category <> 'salaire' and x.spent_on between p_from and p_to
          ) d
          group by 1
        ) x
      ) q
    ), '[]'::jsonb),
    'allocations', coalesce((
      select jsonb_agg(jsonb_build_object('order_number', a.order_number, 'product', a.title_snapshot, 'delivered_on', a.at::date,
                                          'quantity', a.qty, 'unit_cost', round(a.unit_cost), 'cost', round(a.qty * a.unit_cost),
                                          'lot_date', a.purchased_on, 'source', case when a.lot_id is null then 'ligne de commande' else 'lot FIFO' end)
                       order by a.at desc)
      from (select * from _alloc order by at desc limit 500) a), '[]'::jsonb),
    'stock_value', (
      select coalesce(sum(lt.quantity * lt.unit_full), 0) - coalesce((select sum(a.qty * a.unit_cost) from _alloc a where a.lot_id is not null), 0)
      from _lots lt)
  );
  return r;
end $$;
