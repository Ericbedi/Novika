-- Lien livreur → agence : une agence ne voit que ses propres livreurs et leurs remises.
alter table public.riders add column if not exists agency_email text;
create index if not exists riders_agency_email_idx on public.riders (store_id, agency_email) where agency_email is not null;

create or replace function public.riders_list_server(p_secret text, p_slug text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is not null then perform public._sync_staff_from_team(v, p_slug); end if;
  return jsonb_build_object('success', true, 'riders', coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'phone', r.phone, 'city', r.city, 'default_fee', r.default_fee, 'active', r.active, 'member_email', r.member_email, 'agency_email', r.agency_email,
      'active_count', (select count(*) from orders o where o.rider_id = r.id and o.status in ('confirmed','prepared','scheduled','shipped','postponed')),
      'delivered_count', (select count(*) from orders o where o.rider_id = r.id and o.status = 'delivered'),
      'failed_count', (select count(*) from orders o where o.rider_id = r.id and o.status = 'failed'))
      order by r.active desc, r.name) from riders r where r.store_id = v), '[]'::jsonb));
end $$;

create or replace function public.rider_save_server(p_secret text, p_slug text, p_rider jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid; v_id uuid; v_name text; v_phone text; v_email text; v_agency text;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  v_name := left(trim(coalesce(p_rider->>'name','')), 80);
  v_phone := left(trim(coalesce(p_rider->>'phone','')), 30);
  v_email := nullif(lower(left(trim(coalesce(p_rider->>'member_email','')), 120)), '');
  v_agency := nullif(lower(left(trim(coalesce(p_rider->>'agency_email','')), 120)), '');
  if v_name = '' or v_phone = '' then return jsonb_build_object('success', false, 'error', 'Nom et téléphone obligatoires'); end if;
  if v_email is not null and exists (select 1 from riders where store_id = v and member_email = v_email and id is distinct from nullif(p_rider->>'id','')::uuid) then
    return jsonb_build_object('success', false, 'error', 'Ce compte est déjà lié à un autre livreur');
  end if;
  v_id := nullif(p_rider->>'id','')::uuid;
  if v_id is null then
    insert into riders(store_id, name, phone, city, default_fee, active, member_email, agency_email)
    values (v, v_name, v_phone, nullif(left(trim(coalesce(p_rider->>'city','')), 60), ''),
            least(greatest(coalesce(nullif(p_rider->>'default_fee','')::int, 0), 0), 100000), coalesce((p_rider->>'active')::boolean, true), v_email, v_agency)
    returning id into v_id;
  else
    update riders set name = v_name, phone = v_phone, city = nullif(left(trim(coalesce(p_rider->>'city','')), 60), ''),
      default_fee = least(greatest(coalesce(nullif(p_rider->>'default_fee','')::int, 0), 0), 100000),
      active = coalesce((p_rider->>'active')::boolean, active),
      member_email = case when p_rider ? 'member_email' then v_email else member_email end,
      agency_email = case when p_rider ? 'agency_email' then v_agency else agency_email end
    where id = v_id and store_id = v;
    if not found then return jsonb_build_object('success', false, 'error', 'Livreur introuvable'); end if;
  end if;
  return jsonb_build_object('success', true, 'id', v_id);
end $$;

-- Remises : filtre optionnel par agence (null = toute la boutique, réservé à la direction côté API)
drop function if exists public.remittances_summary_server(text, text);
create or replace function public.remittances_summary_server(p_secret text, p_slug text, p_agency text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid; a text := nullif(lower(trim(coalesce(p_agency,''))), '');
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
      where r.store_id = v and (a is null or r.agency_email = a)), '[]'::jsonb),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'rider_id', x.rider_id, 'rider_name', r.name, 'amount', x.amount, 'paid_on', x.paid_on, 'note', x.note) order by x.paid_on desc, x.created_at desc)
      from (select rr.* from rider_remittances rr join riders r2 on r2.id = rr.rider_id
            where rr.store_id = v and (a is null or r2.agency_email = a) order by rr.paid_on desc, rr.created_at desc limit 100) x
      join riders r on r.id = x.rider_id), '[]'::jsonb));
end $$;

do $$ declare f text; begin
  foreach f in array array['remittances_summary_server(text,text,text)','riders_list_server(text,text)','rider_save_server(text,text,jsonb)']
  loop
    execute format('revoke execute on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated, service_role', f);
  end loop;
end $$;
