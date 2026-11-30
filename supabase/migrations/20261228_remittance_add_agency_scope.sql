-- Une agence peut enregistrer une remise, mais seulement pour un livreur qui lui est rattaché.
drop function if exists public.remittance_add_server(text, text, jsonb);
create or replace function public.remittance_add_server(p_secret text, p_slug text, p_remittance jsonb, p_agency text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid; v_rider uuid; v_amt int; a text := nullif(lower(trim(coalesce(p_agency,''))), '');
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  v_amt := coalesce(nullif(p_remittance->>'amount','')::int, 0);
  if v_amt <= 0 then return jsonb_build_object('success', false, 'error', 'Montant invalide'); end if;
  select id into v_rider from riders
    where id = nullif(p_remittance->>'rider_id','')::uuid and store_id = v and (a is null or agency_email = a);
  if v_rider is null then return jsonb_build_object('success', false, 'error', 'Livreur introuvable'); end if;
  insert into rider_remittances(store_id, rider_id, amount, paid_on, note)
  values (v, v_rider, v_amt, coalesce(nullif(p_remittance->>'paid_on','')::date, current_date), nullif(left(trim(coalesce(p_remittance->>'note','')), 200), ''));
  return jsonb_build_object('success', true);
end $$;
revoke execute on function public.remittance_add_server(text, text, jsonb, text) from public;
grant execute on function public.remittance_add_server(text, text, jsonb, text) to anon, authenticated, service_role;
