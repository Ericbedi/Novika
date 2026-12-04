-- Stock assigné à chaque livreur + CA livreur (tarif par client réellement livré).
-- Le stock total du produit (products.stock_qty) reste la référence : le stock chez les livreurs en est une partie.
-- Entrepôt = total - somme du stock chez les livreurs.

create table if not exists public.rider_stock (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.shops(id) on delete cascade,
  rider_id uuid not null references public.riders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  qty integer not null default 0 check (qty >= 0),
  updated_at timestamptz not null default now(),
  unique (rider_id, product_id)
);
create table if not exists public.rider_stock_movements (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.shops(id) on delete cascade,
  rider_id uuid not null references public.riders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  delta integer not null,
  new_qty integer not null,
  kind text not null check (kind in ('assign','return','adjust','delivery','delivery_revert')),
  reference text,
  author text,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists rider_stock_store_idx on public.rider_stock(store_id, rider_id);
create index if not exists rider_stock_mv_idx on public.rider_stock_movements(store_id, rider_id, created_at desc);
create index if not exists rider_stock_mv_ref_idx on public.rider_stock_movements(reference, product_id);
alter table public.rider_stock enable row level security;
alter table public.rider_stock_movements enable row level security;

create or replace function public._product_total_stock(p_product uuid)
returns integer language sql stable security definer set search_path to 'public' as $$
  select case when public._stock_initialized(p_product)
    then coalesce((select stock_qty from products where id = p_product), 0)
    else coalesce((select sum(physical_stock) from stock_levels where product_id = p_product), 0) end::int
$$;

-- Liste : produits (total / chez les livreurs / entrepôt), stock par livreur, derniers mouvements.
create or replace function public.rider_stock_list_server(p_secret text, p_slug text, p_riders uuid[] default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  return jsonb_build_object('success', true,
    'products', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title,
        'total', public._product_total_stock(p.id),
        'with_riders', coalesce((select sum(rs.qty) from rider_stock rs where rs.product_id = p.id), 0),
        'warehouse', greatest(public._product_total_stock(p.id) - coalesce((select sum(rs.qty) from rider_stock rs where rs.product_id = p.id), 0), 0)
      ) order by p.title)
      from products p where p.store_id = v and p.deleted_at is null and p.status <> 'archived'), '[]'::jsonb),
    'stock', coalesce((select jsonb_agg(jsonb_build_object('rider_id', rs.rider_id, 'product_id', rs.product_id, 'title', p.title, 'qty', rs.qty) order by p.title)
      from rider_stock rs join products p on p.id = rs.product_id
      where rs.store_id = v and rs.qty > 0 and (p_riders is null or rs.rider_id = any(p_riders))), '[]'::jsonb),
    'movements', coalesce((select jsonb_agg(m) from (
      select jsonb_build_object('id', x.id, 'rider_id', x.rider_id, 'rider_name', r.name, 'product_id', x.product_id, 'title', p.title,
        'delta', x.delta, 'new_qty', x.new_qty, 'kind', x.kind, 'reference', x.reference, 'author', x.author, 'note', x.note, 'created_at', x.created_at) m
      from rider_stock_movements x join riders r on r.id = x.rider_id join products p on p.id = x.product_id
      where x.store_id = v and (p_riders is null or x.rider_id = any(p_riders))
      order by x.created_at desc limit 60) q), '[]'::jsonb));
end $$;

-- Attribution / retour à l'entrepôt / correction du stock d'un livreur.
create or replace function public.rider_stock_move_server(p_secret text, p_slug text, p_rider uuid, p_product uuid, p_mode text, p_qty integer, p_note text, p_author text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v uuid; v_cur int := 0; v_new int; v_total int; v_others int; v_kind text;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  if p_qty is null or p_qty < 0 or p_qty > 100000 then return jsonb_build_object('success', false, 'error', 'Quantité invalide'); end if;
  perform 1 from riders where id = p_rider and store_id = v;
  if not found then return jsonb_build_object('success', false, 'error', 'Livreur introuvable'); end if;
  perform 1 from products where id = p_product and store_id = v and deleted_at is null for update;
  if not found then return jsonb_build_object('success', false, 'error', 'Produit introuvable'); end if;
  select qty into v_cur from rider_stock where rider_id = p_rider and product_id = p_product;
  v_cur := coalesce(v_cur, 0);
  if p_mode = 'assign' then v_new := v_cur + p_qty; v_kind := 'assign';
  elsif p_mode = 'return' then
    if p_qty > v_cur then return jsonb_build_object('success', false, 'error', 'Le livreur n''a que ' || v_cur || ' unité(s) de ce produit'); end if;
    v_new := v_cur - p_qty; v_kind := 'return';
  elsif p_mode = 'set' then v_new := p_qty; v_kind := 'adjust';
  else return jsonb_build_object('success', false, 'error', 'Mode invalide'); end if;
  if v_new > v_cur then
    v_total := public._product_total_stock(p_product);
    select coalesce(sum(qty), 0) into v_others from rider_stock where product_id = p_product and rider_id <> p_rider;
    if v_new > v_total - v_others then
      return jsonb_build_object('success', false, 'error', 'Stock disponible à l''entrepôt insuffisant : ' || greatest(v_total - v_others - v_cur, 0) || ' unité(s) restante(s)');
    end if;
  end if;
  if v_new = v_cur then return jsonb_build_object('success', true, 'qty', v_cur); end if;
  insert into rider_stock(store_id, rider_id, product_id, qty) values (v, p_rider, p_product, v_new)
    on conflict (rider_id, product_id) do update set qty = excluded.qty, updated_at = now();
  insert into rider_stock_movements(store_id, rider_id, product_id, delta, new_qty, kind, author, note)
    values (v, p_rider, p_product, v_new - v_cur, v_new, v_kind, left(coalesce(nullif(p_author, ''), 'Admin'), 80), nullif(left(coalesce(p_note, ''), 200), ''));
  return jsonb_build_object('success', true, 'qty', v_new);
end $$;

-- Livraison : le stock du livreur baisse, et le tarif de la course est figé (par défaut le tarif du livreur).
create or replace function public._orders_rider_fee_trigger()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.status = 'delivered' and new.rider_id is not null and coalesce(new.rider_fee, 0) = 0 then
    select default_fee into new.rider_fee from riders where id = new.rider_id;
    new.rider_fee := coalesce(new.rider_fee, 0);
  end if;
  return new;
end $$;
drop trigger if exists orders_rider_fee_before_status on public.orders;
create trigger orders_rider_fee_before_status before update of status on public.orders
  for each row when (old.status is distinct from new.status) execute function public._orders_rider_fee_trigger();

create or replace function public._orders_rider_stock_trigger()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare r record; v_cur int; v_take int; v_net int;
begin
  if new.status = 'delivered' and old.status is distinct from 'delivered' and new.rider_id is not null then
    for r in select oi.product_id, sum(oi.quantity)::int q from order_items oi where oi.order_id = new.id and oi.product_id is not null group by oi.product_id loop
      select coalesce(sum(delta), 0) into v_net from rider_stock_movements
        where reference = new.order_number and product_id = r.product_id and kind in ('delivery', 'delivery_revert');
      if v_net < 0 then continue; end if;
      select qty into v_cur from rider_stock where rider_id = new.rider_id and product_id = r.product_id for update;
      if not found or v_cur <= 0 then continue; end if;
      v_take := least(v_cur, r.q);
      update rider_stock set qty = qty - v_take, updated_at = now() where rider_id = new.rider_id and product_id = r.product_id;
      insert into rider_stock_movements(store_id, rider_id, product_id, delta, new_qty, kind, reference, author)
        values (new.store_id, new.rider_id, r.product_id, -v_take, v_cur - v_take, 'delivery', new.order_number, 'Système');
    end loop;
  elsif old.status = 'delivered' and new.status in ('returned', 'failed', 'cancelled') then
    for r in select m.rider_id, m.product_id, -sum(m.delta)::int q from rider_stock_movements m
             where m.reference = new.order_number and m.kind in ('delivery', 'delivery_revert')
             group by m.rider_id, m.product_id having sum(m.delta) < 0 loop
      insert into rider_stock(store_id, rider_id, product_id, qty) values (new.store_id, r.rider_id, r.product_id, r.q)
        on conflict (rider_id, product_id) do update set qty = rider_stock.qty + excluded.qty, updated_at = now();
      insert into rider_stock_movements(store_id, rider_id, product_id, delta, new_qty, kind, reference, author)
        values (new.store_id, r.rider_id, r.product_id, r.q, (select qty from rider_stock where rider_id = r.rider_id and product_id = r.product_id), 'delivery_revert', new.order_number, 'Système');
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists orders_rider_stock_after_status on public.orders;
create trigger orders_rider_stock_after_status after update of status on public.orders
  for each row when (old.status is distinct from new.status) execute function public._orders_rider_stock_trigger();

-- Livreurs : ajout du CA (tarif × clients réellement livrés) et du stock détenu.
create or replace function public.riders_list_server(p_secret text, p_slug text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is not null then perform public._sync_staff_from_team(v, p_slug); end if;
  return jsonb_build_object('success', true, 'riders', coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'phone', r.phone, 'city', r.city, 'default_fee', r.default_fee, 'active', r.active, 'member_email', r.member_email, 'agency_email', r.agency_email,
      'active_count', (select count(*) from orders o where o.rider_id = r.id and o.status in ('confirmed','prepared','scheduled','shipped','postponed')),
      'delivered_count', (select count(*) from orders o where o.rider_id = r.id and o.status = 'delivered'),
      'failed_count', (select count(*) from orders o where o.rider_id = r.id and o.status = 'failed'),
      'revenue', (select count(*) from orders o where o.rider_id = r.id and o.status = 'delivered') * r.default_fee,
      'stock_units', coalesce((select sum(rs.qty) from rider_stock rs where rs.rider_id = r.id), 0))
      order by r.active desc, r.name) from riders r where r.store_id = v), '[]'::jsonb));
end $$;

-- Les courses déjà livrées sans tarif enregistré reprennent le tarif du livreur (règle : tarif × client livré).
update public.orders o set rider_fee = r.default_fee
  from public.riders r where o.rider_id = r.id and o.status = 'delivered' and coalesce(o.rider_fee, 0) = 0 and r.default_fee > 0;

revoke execute on function public._product_total_stock(uuid) from public, anon, authenticated;
revoke execute on function public._orders_rider_fee_trigger() from public, anon, authenticated;
revoke execute on function public._orders_rider_stock_trigger() from public, anon, authenticated;
