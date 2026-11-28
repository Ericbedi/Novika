-- Lien explicite entre une fiche livreur et le compte d'équipe (e-mail de connexion).
alter table public.riders add column if not exists member_email text;

create or replace function public.riders_list_server(p_secret text, p_slug text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  return jsonb_build_object('success', true, 'riders', coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'phone', r.phone, 'city', r.city, 'default_fee', r.default_fee, 'active', r.active, 'member_email', r.member_email,
      'active_count', (select count(*) from orders o where o.rider_id = r.id and o.status in ('confirmed','prepared','scheduled','shipped','postponed')),
      'delivered_count', (select count(*) from orders o where o.rider_id = r.id and o.status = 'delivered'),
      'failed_count', (select count(*) from orders o where o.rider_id = r.id and o.status = 'failed'))
      order by r.active desc, r.name) from riders r where r.store_id = v), '[]'::jsonb));
end $$;

create or replace function public.rider_save_server(p_secret text, p_slug text, p_rider jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid; v_id uuid; v_name text; v_phone text; v_email text;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  v_name := left(trim(coalesce(p_rider->>'name','')), 80);
  v_phone := left(trim(coalesce(p_rider->>'phone','')), 30);
  v_email := nullif(lower(left(trim(coalesce(p_rider->>'member_email','')), 120)), '');
  if v_name = '' or v_phone = '' then return jsonb_build_object('success', false, 'error', 'Nom et téléphone obligatoires'); end if;
  -- un compte ne peut être lié qu'à un seul livreur par boutique
  if v_email is not null and exists (select 1 from riders where store_id = v and member_email = v_email and id is distinct from nullif(p_rider->>'id','')::uuid) then
    return jsonb_build_object('success', false, 'error', 'Ce compte est déjà lié à un autre livreur');
  end if;
  v_id := nullif(p_rider->>'id','')::uuid;
  if v_id is null then
    insert into riders(store_id, name, phone, city, default_fee, active, member_email)
    values (v, v_name, v_phone, nullif(left(trim(coalesce(p_rider->>'city','')), 60), ''),
            least(greatest(coalesce(nullif(p_rider->>'default_fee','')::int, 0), 0), 100000), coalesce((p_rider->>'active')::boolean, true), v_email)
    returning id into v_id;
  else
    update riders set name = v_name, phone = v_phone, city = nullif(left(trim(coalesce(p_rider->>'city','')), 60), ''),
      default_fee = least(greatest(coalesce(nullif(p_rider->>'default_fee','')::int, 0), 0), 100000),
      active = coalesce((p_rider->>'active')::boolean, active),
      member_email = case when p_rider ? 'member_email' then v_email else member_email end
    where id = v_id and store_id = v;
    if not found then return jsonb_build_object('success', false, 'error', 'Livreur introuvable'); end if;
  end if;
  return jsonb_build_object('success', true, 'id', v_id);
end $$;
