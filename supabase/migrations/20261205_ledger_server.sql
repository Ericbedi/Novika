-- Livre des comptes : une ligne par jour, à partir des données réelles de la boutique.
-- Ventes livrées (encaissé), coût des produits, frais livreurs, dépenses, résultat et solde cumulé.
create or replace function public.ledger_server(p_secret text, p_slug text, p_from date, p_to date) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  return jsonb_build_object('success', true,
    'days', coalesce((
      select jsonb_agg(jsonb_build_object(
        'day', d.day, 'sales', d.sales, 'product_cost', coalesce(c.cost, 0), 'rider_fees', d.fees,
        'expenses', coalesce(e.amt, 0),
        'result', d.sales - coalesce(c.cost, 0) - d.fees - coalesce(e.amt, 0),
        'delivered_count', d.cnt
      ) order by d.day)
      from (
        select (coalesce(o.delivered_at, o.updated_at))::date as day,
               sum(o.total_amount) as sales,
               sum(o.rider_fee) as fees,
               count(*) as cnt
        from orders o
        where o.store_id = v and o.status = 'delivered'
          and (coalesce(o.delivered_at, o.updated_at))::date between p_from and p_to
        group by 1
      ) d
      left join lateral (
        select sum(i.unit_cost_snapshot * i.quantity) as cost
        from order_items i join orders oo on oo.id = i.order_id
        where oo.store_id = v and oo.status = 'delivered' and (coalesce(oo.delivered_at, oo.updated_at))::date = d.day
      ) c on true
      left join lateral (
        select sum(x.amount) as amt from expenses x where x.store_id = v and x.spent_on = d.day
      ) e on true
    ), '[]'::jsonb),
    'remittances', coalesce((
      select jsonb_agg(jsonb_build_object('paid_on', x.paid_on, 'amount', x.amount, 'rider_name', r.name, 'note', x.note) order by x.paid_on desc, x.created_at desc)
      from (select * from rider_remittances where store_id = v and paid_on between p_from and p_to order by paid_on desc, created_at desc limit 200) x
      join riders r on r.id = x.rider_id), '[]'::jsonb));
end $$;
