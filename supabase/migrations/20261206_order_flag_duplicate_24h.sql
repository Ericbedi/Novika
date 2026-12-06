-- Doublon automatique : même client, exactement les mêmes produits, dans les 24 h qui précèdent.
-- Une commande avec d'autres produits n'est pas un doublon.
create or replace function public.order_flag_duplicate_server(p_secret text, p_slug text, p_order_number text)
returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_shop uuid; v_order record; v_set uuid[]; v_phone text; v_dup boolean := false;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  select id into v_shop from shops where slug = p_slug limit 1;
  if v_shop is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  select o.id, o.created_at, o.customer_id, o.status into v_order
    from orders o where o.store_id = v_shop and o.order_number = p_order_number limit 1;
  if not found then return jsonb_build_object('success', false, 'error', 'Commande introuvable'); end if;
  select array_agg(i.product_id order by i.product_id) into v_set from order_items i where i.order_id = v_order.id;
  select c.phone into v_phone from customers c where c.id = v_order.customer_id;
  if v_set is null or v_phone is null then return jsonb_build_object('success', true, 'duplicate', false); end if;
  select exists (
    select 1
    from orders o2
    join customers c2 on c2.id = o2.customer_id
    where o2.store_id = v_shop
      and o2.id <> v_order.id
      and c2.phone = v_phone
      and o2.created_at < v_order.created_at
      and o2.created_at >= v_order.created_at - interval '24 hours'
      and (select array_agg(i.product_id order by i.product_id) from order_items i where i.order_id = o2.id) = v_set
  ) into v_dup;
  if v_dup and v_order.status <> 'duplicate'::public.order_status then
    update orders set status = 'duplicate', updated_at = now() where id = v_order.id;
    insert into order_events(order_id, event_type, from_status, to_status, note)
    values (v_order.id, 'status_change', v_order.status, 'duplicate', 'Doublon automatique : même client, mêmes produits dans les 24 h');
  end if;
  return jsonb_build_object('success', true, 'duplicate', v_dup);
end $$;
