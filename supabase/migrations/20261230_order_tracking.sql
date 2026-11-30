-- Suivi client réel : un jeton secret par commande (128 bits) et une lecture publique minimale.
alter table public.orders add column if not exists tracking_token text not null default replace(gen_random_uuid()::text, '-', '');
create unique index if not exists orders_tracking_token_key on public.orders (tracking_token);

-- La liste des commandes expose le jeton (lien à envoyer au client depuis la fiche commande)
create or replace function public.orders_list_server(p_secret text, p_shop_slug text) returns jsonb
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
      'created_at', o.created_at, 'updated_at', o.updated_at, 'delivered_at', o.delivered_at,
      'order_items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'product_name', i.title_snapshot,
          'product_id', i.product_id, 'product_ref', pr.legacy_id, 'product_slug', pr.slug,
          'quantity', i.quantity, 'unit_price', i.unit_price, 'total_price', i.unit_price * i.quantity))
          from order_items i left join products pr on pr.id = i.product_id where i.order_id = o.id), '[]'::jsonb)
    ) order by o.created_at desc)
    from orders o join customers c on c.id = o.customer_id left join riders r on r.id = o.rider_id left join closers cl on cl.id = o.closer_id where o.store_id = v_shop_id
  ), '[]'::jsonb));
end $$;

-- Lecture publique par jeton : jamais de téléphone, d'adresse, de montant d'achat ni de note interne.
-- Le lien expire 30 jours après la dernière mise à jour d'une commande terminée.
create or replace function public.order_tracking_public(p_token text) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare o record; v jsonb;
begin
  if p_token is null or length(p_token) < 20 or length(p_token) > 80 then return jsonb_build_object('success', false); end if;
  select ord.id, ord.order_number, ord.status, ord.city, ord.country_code, ord.created_at, ord.updated_at, ord.closer_id,
         c.full_name, s.name as shop_name, s.slug as shop_slug, s.brand as brand
    into o
    from orders ord join customers c on c.id = ord.customer_id join shops s on s.id = ord.store_id
   where ord.tracking_token = p_token;
  if not found then return jsonb_build_object('success', false); end if;
  if o.status::text in ('delivered','cancelled','returned','rejected','rejected_invalid_number','lost_unreachable','duplicate','failed')
     and o.updated_at < now() - interval '30 days' then
    return jsonb_build_object('success', false);
  end if;
  v := jsonb_build_object(
    'success', true,
    'order_number', o.order_number,
    'first_name', split_part(trim(o.full_name), ' ', 1),
    'status', o.status,
    'city', o.city,
    'country_code', o.country_code,
    'created_at', o.created_at,
    'updated_at', o.updated_at,
    'shop_name', o.shop_name,
    'shop_slug', o.shop_slug,
    'color', o.brand->>'color',
    'lang', o.brand->>'lang',
    'shop_whatsapp', nullif(o.brand->>'whatsapp', ''),
    'closer_phone', (select cl.phone from closers cl where cl.id = o.closer_id),
    'items', coalesce((select jsonb_agg(jsonb_build_object('name', i.title_snapshot, 'quantity', i.quantity))
                       from order_items i where i.order_id = o.id), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('status', e.to_status, 'at', e.created_at) order by e.created_at)
                        from order_events e where e.order_id = o.id and e.to_status is not null), '[]'::jsonb)
  );
  return v;
end $$;
revoke execute on function public.order_tracking_public(text) from public;
grant execute on function public.order_tracking_public(text) to anon, authenticated, service_role;
