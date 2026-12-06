-- Rappels de commandes programmées / reportées : date et heure réelles, renvoyées à l'heure prévue.
alter table public.orders add column if not exists scheduled_at timestamptz;

drop function if exists public.order_set_status_server(text, text, text, text, text, text);

create or replace function public.order_set_status_server(
  p_secret text, p_shop_slug text, p_order_number text, p_status text,
  p_note text default null, p_actor text default null, p_scheduled_at text default null
) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_shop uuid; v_order record; v_new public.order_status; v_sched timestamptz;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  begin v_new := p_status::public.order_status; exception when others then return jsonb_build_object('success', false, 'error', 'Statut inconnu'); end;
  begin v_sched := nullif(p_scheduled_at, '')::timestamptz; exception when others then v_sched := null; end;
  select id into v_shop from shops where slug = p_shop_slug limit 1;
  if v_shop is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  select id, status into v_order from orders where store_id = v_shop and order_number = p_order_number limit 1;
  if not found then return jsonb_build_object('success', false, 'error', 'Commande introuvable'); end if;
  update orders set status = v_new, updated_at = now(),
    confirmed_at = case when v_new = 'confirmed' and confirmed_at is null then now() else confirmed_at end,
    delivered_at = case when v_new = 'delivered' then now() else delivered_at end,
    collected_at = case when v_new = 'delivered' and collected_at is null then now() else collected_at end,
    failure_reason = case when v_new in ('failed','rejected','cancelled') then nullif(left(coalesce(p_note,''), 300), '') else failure_reason end,
    scheduled_at = case when v_new in ('scheduled','postponed') then v_sched else null end
  where id = v_order.id;
  insert into order_events(order_id, event_type, from_status, to_status, note)
  values (v_order.id, 'status_change', v_order.status, v_new, nullif(concat_ws(' — ', p_actor, p_note), ''));
  return jsonb_build_object('success', true, 'status', v_new::text);
end $$;

create or replace function public.orders_list_server(p_secret text, p_shop_slug text)
returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_shop_id uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  select id into v_shop_id from shops where slug = p_shop_slug limit 1;
  if v_shop_id is null then return jsonb_build_object('success', true, 'orders', '[]'::jsonb); end if;
  return jsonb_build_object('success', true, 'orders', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', o.id, 'order_number', o.order_number, 'customer_name', c.full_name, 'customer_phone', c.phone,
      'city', o.city, 'country', o.country_code, 'currency', o.currency, 'delivery_address', o.delivery_address,
      'status', o.status, 'subtotal', o.subtotal, 'shipping_fee', o.shipping_fee, 'total_amount', o.total_amount,
      'source_channel', coalesce(o.source->>'channel', case when o.source->>'origin' = 'storefront' then 'online_store' else 'manual' end),
      'notes', o.notes, 'failure_reason', o.failure_reason, 'tracking_token', o.tracking_token,
      'rider_id', o.rider_id, 'rider_name', r.name, 'rider_phone', r.phone, 'rider_fee', o.rider_fee,
      'closer_id', o.closer_id, 'closer_name', cl.name,
      'scheduled_at', o.scheduled_at,
      'created_at', o.created_at, 'updated_at', o.updated_at, 'delivered_at', o.delivered_at,
      'order_items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'product_name', i.title_snapshot,
          'product_id', i.product_id, 'product_ref', pr.legacy_id, 'product_slug', pr.slug,
          'quantity', i.quantity, 'unit_price', i.unit_price, 'total_price', i.unit_price * i.quantity))
          from order_items i left join products pr on pr.id = i.product_id where i.order_id = o.id), '[]'::jsonb)
    ) order by o.created_at desc)
    from orders o join customers c on c.id = o.customer_id left join riders r on r.id = o.rider_id left join closers cl on cl.id = o.closer_id where o.store_id = v_shop_id
  ), '[]'::jsonb));
end $$;
