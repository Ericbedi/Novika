-- Fiche commande : historique réel, note interne enregistrée, suppression définitive.
create or replace function public.order_events_server(p_secret text, p_slug text, p_order_number text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid; v_o uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  select id into v_o from orders where store_id = v and order_number = p_order_number;
  if v_o is null then return jsonb_build_object('success', false, 'error', 'Commande introuvable'); end if;
  return jsonb_build_object('success', true, 'events', coalesce((
    select jsonb_agg(jsonb_build_object('type', e.event_type, 'status', e.to_status, 'note', e.note, 'at', e.created_at) order by e.created_at desc)
    from (select * from order_events where order_id = v_o order by created_at desc limit 50) e), '[]'::jsonb));
end $$;

create or replace function public.order_note_save_server(p_secret text, p_slug text, p_order_number text, p_note text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid; n int;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  update orders set notes = nullif(left(trim(coalesce(p_note, '')), 1000), ''), updated_at = now()
  where store_id = v and order_number = p_order_number;
  get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('success', false, 'error', 'Commande introuvable'); end if;
  return jsonb_build_object('success', true);
end $$;

create or replace function public.order_delete_server(p_secret text, p_slug text, p_order_number text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid; n int;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  delete from orders where store_id = v and order_number = p_order_number;
  get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('success', false, 'error', 'Commande introuvable'); end if;
  return jsonb_build_object('success', true);
end $$;

do $$ declare f text; begin
  foreach f in array array['order_events_server(text,text,text)','order_note_save_server(text,text,text,text)','order_delete_server(text,text,text)']
  loop
    execute format('revoke execute on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated, service_role', f);
  end loop;
end $$;
