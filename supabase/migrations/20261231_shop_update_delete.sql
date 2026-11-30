-- Boutiques : lecture par identifiant, modification et suppression définitive, directement en base.
-- Remplace l'ancien dépôt en mémoire (les modifications et suppressions n'étaient jamais enregistrées).

create or replace function public.shop_by_id_server(p_secret text, p_id uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare s record;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'forbidden'); end if;
  select id, slug, name, owner_email, country_code, primary_currency, brand, updated_at into s from shops where id = p_id;
  if not found then return jsonb_build_object('success', true, 'exists', false); end if;
  return jsonb_build_object('success', true, 'exists', true, 'id', s.id, 'slug', s.slug, 'name', s.name, 'owner_email', s.owner_email,
    'country_code', s.country_code, 'currency', s.primary_currency, 'brand', coalesce(s.brand, '{}'::jsonb), 'updated_at', s.updated_at,
    'order_count', (select count(*) from orders o where o.store_id = s.id));
end $$;

drop function if exists public.shop_update_server(text, uuid, text, text, jsonb);
create or replace function public.shop_update_server(p_secret text, p_id uuid, p_name text, p_country text, p_currency text, p_brand jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare orders_n int;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'forbidden'); end if;
  if not exists (select 1 from shops where id = p_id) then return jsonb_build_object('success', false, 'error', 'not_found'); end if;
  if nullif(trim(p_country), '') is not null and trim(p_country) <> (select country_code from shops where id = p_id) then
    select count(*) into orders_n from orders where store_id = p_id;
    if orders_n > 0 then return jsonb_build_object('success', false, 'error', 'country_locked'); end if;
  end if;
  update shops set
    name = coalesce(nullif(trim(p_name), ''), name),
    country_code = coalesce(nullif(trim(p_country), ''), country_code),
    primary_currency = case when nullif(trim(p_country), '') is not null then coalesce(nullif(trim(p_currency), ''), primary_currency) else primary_currency end,
    brand = coalesce(brand, '{}'::jsonb) || coalesce(p_brand, '{}'::jsonb),
    updated_at = now()
  where id = p_id;
  return jsonb_build_object('success', true);
end $$;

-- Suppression définitive : la boutique et toutes ses données (commandes, produits, clients, équipe, pages, pixels…).
create or replace function public.shop_delete_server(p_secret text, p_id uuid, p_confirm_name text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare s record;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'forbidden'); end if;
  select id, slug, name into s from shops where id = p_id;
  if not found then return jsonb_build_object('success', false, 'error', 'not_found'); end if;
  if lower(trim(coalesce(p_confirm_name, ''))) <> lower(trim(s.name)) then return jsonb_build_object('success', false, 'error', 'name_mismatch'); end if;
  -- Les commandes d'abord : leurs lignes référencent les produits
  delete from orders where store_id = s.id;
  delete from purchase_orders where store_id = s.id;
  delete from admin_products where shop_slug = s.slug;
  delete from shop_pixel_config where shop_slug = s.slug;
  delete from collections where store_id = s.id;
  delete from locations where store_id = s.id;
  delete from products where store_id = s.id;
  delete from suppliers where store_id = s.id;
  delete from team_members where store_id = s.id;
  delete from shops where id = s.id;
  return jsonb_build_object('success', true);
end $$;

revoke execute on function public.shop_by_id_server(text, uuid) from public;
revoke execute on function public.shop_update_server(text, uuid, text, text, text, jsonb) from public;
revoke execute on function public.shop_delete_server(text, uuid, text) from public;
grant execute on function public.shop_by_id_server(text, uuid) to anon, authenticated, service_role;
grant execute on function public.shop_update_server(text, uuid, text, text, text, jsonb) to anon, authenticated, service_role;
grant execute on function public.shop_delete_server(text, uuid, text) to anon, authenticated, service_role;

-- Liste des boutiques d'un compte, avec nombre de commandes et de produits (par propriétaire ou par liste de liens).
create or replace function public.shops_overview_server(p_secret text, p_email text, p_slugs text[]) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'forbidden'); end if;
  return jsonb_build_object('success', true, 'shops', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', s.id, 'slug', s.slug, 'name', s.name, 'country_code', s.country_code, 'currency', s.primary_currency,
      'brand', coalesce(s.brand, '{}'::jsonb), 'created_at', s.created_at,
      'order_count', (select count(*) from orders o where o.store_id = s.id),
      'product_count', (select count(*) from products p where p.store_id = s.id)
    ) order by s.created_at)
    from shops s
    where (p_slugs is not null and s.slug = any(p_slugs))
       or (p_slugs is null and lower(s.owner_email) = lower(trim(coalesce(p_email, ''))))
  ), '[]'::jsonb));
end $$;

revoke all on function public.shops_overview_server(text, text, text[]) from public;
grant execute on function public.shops_overview_server(text, text, text[]) to anon, authenticated, service_role;
