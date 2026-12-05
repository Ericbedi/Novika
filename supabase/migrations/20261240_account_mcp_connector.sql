-- Connecteur MCP « compte » : un seul jeton par propriétaire, qui donne accès à TOUTES ses boutiques, en lecture seule.
-- Le jeton n'est jamais stocké : seul son empreinte SHA-256 l'est (comme pour les clés de boutique).

create table if not exists public.account_mcp_keys (
  id uuid primary key default gen_random_uuid(),
  owner_email text not null,
  key_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists account_mcp_keys_owner_idx on public.account_mcp_keys (owner_email) where revoked_at is null;
alter table public.account_mcp_keys enable row level security;

-- Index pour la lecture paginée des commandes et les totaux
create index if not exists orders_store_created_id_idx on public.orders (store_id, created_at, id);
create index if not exists order_items_order_product_idx on public.order_items (order_id, product_id);

-- Création (ou remplacement) du jeton d'un propriétaire : l'ancien jeton est révoqué.
create or replace function public.account_mcp_key_set_server(p_secret text, p_owner text, p_hash text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  if p_owner is null or length(p_owner) < 3 or p_hash is null or length(p_hash) <> 64 then
    return jsonb_build_object('success', false, 'error', 'Paramètres invalides');
  end if;
  update account_mcp_keys set revoked_at = now() where owner_email = lower(p_owner) and revoked_at is null;
  insert into account_mcp_keys (owner_email, key_hash) values (lower(p_owner), p_hash);
  return jsonb_build_object('success', true);
end $$;

-- Vérifie un jeton : renvoie le propriétaire associé.
create or replace function public.account_mcp_verify_server(p_secret text, p_hash text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare k record;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false); end if;
  select id, owner_email into k from account_mcp_keys where key_hash = p_hash and revoked_at is null;
  if not found then return jsonb_build_object('success', false); end if;
  update account_mcp_keys set last_used_at = now() where id = k.id;
  return jsonb_build_object('success', true, 'owner_email', k.owner_email);
end $$;

-- Boutiques du propriétaire (et seulement les siennes).
create or replace function public.account_mcp_shops_server(p_secret text, p_owner text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  return jsonb_build_object('success', true, 'shops', coalesce((
    select jsonb_agg(jsonb_build_object(
      'shop', s.slug, 'name', s.name, 'currency', s.primary_currency, 'country', s.country_code, 'created_at', s.created_at
    ) order by s.created_at)
    from shops s where lower(s.owner_email) = lower(p_owner)
  ), '[]'::jsonb));
end $$;

-- Commandes d'une boutique, par pages de p_limit (max 500), tri stable (created_at, id), curseur keyset.
-- Dates au fuseau Africa/Lome, bornes incluses.
create or replace function public.account_orders_page_server(
  p_secret text, p_shop_slug text, p_since date, p_until date, p_statuses text[],
  p_limit int, p_after_created timestamptz, p_after_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_shop uuid; v_from timestamptz; v_to timestamptz; v_lim int; v_total bigint; v_rows jsonb; v_n int; v_next jsonb;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  select id into v_shop from shops where slug = p_shop_slug limit 1;
  if v_shop is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  v_from := (p_since::timestamp) at time zone 'Africa/Lome';
  v_to := ((p_until + 1)::timestamp) at time zone 'Africa/Lome';
  v_lim := least(greatest(coalesce(p_limit, 200), 1), 500);

  select count(*) into v_total from orders o
   where o.store_id = v_shop and o.created_at >= v_from and o.created_at < v_to
     and (p_statuses is null or o.status::text = any(p_statuses));

  select coalesce(jsonb_agg(t.j order by t.created_at, t.id), '[]'::jsonb) into v_rows
  from (
    select o.created_at, o.id, jsonb_build_object(
      'id', o.id, 'order_number', o.order_number, 'status', o.status, 'created_at', o.created_at,
      'delivered_at', o.delivered_at, 'currency', o.currency, 'total_amount', o.total_amount,
      'rider_fee', o.rider_fee, 'shipping_fee', o.shipping_fee, 'closer_id', o.closer_id, 'rider_id', o.rider_id,
      'order_items', coalesce((
        select jsonb_agg(jsonb_build_object(
          'product_id', i.product_id, 'product_ref', pr.legacy_id, 'product_slug', pr.slug, 'variant_id', i.variant_id,
          'quantity', i.quantity, 'unit_price', i.unit_price, 'total_price', i.unit_price * i.quantity,
          'cost_price', coalesce(nullif(v.cost_price, 0), pr.cost_price)))
        from order_items i
        left join products pr on pr.id = i.product_id
        left join variants v on v.id = i.variant_id
        where i.order_id = o.id), '[]'::jsonb)
    ) as j
    from orders o
    where o.store_id = v_shop and o.created_at >= v_from and o.created_at < v_to
      and (p_statuses is null or o.status::text = any(p_statuses))
      and (p_after_created is null or (o.created_at, o.id) > (p_after_created, p_after_id))
    order by o.created_at, o.id
    limit v_lim + 1
  ) t;

  v_n := jsonb_array_length(v_rows);
  if v_n > v_lim then
    v_rows := v_rows - v_lim;                       -- retire la ligne de contrôle
    v_next := jsonb_build_object('created_at', v_rows->(v_lim - 1)->>'created_at', 'id', v_rows->(v_lim - 1)->>'id');
  else
    v_next := null;
  end if;

  return jsonb_build_object('success', true, 'total', v_total, 'returned', jsonb_array_length(v_rows),
    'next_cursor', v_next, 'orders', v_rows);
end $$;

-- Totaux par produit sur la période, calculés en base (sans limite de volume).
-- Statuts : livré = delivered ; retour/perdu = returned, failed, rejected, lost_unreachable, cancelled, rejected_invalid_number ;
-- le reste est « en cours ». Les commandes « duplicate » sont exclues.
create or replace function public.account_product_performance_server(p_secret text, p_shop_slug text, p_since date, p_until date)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v_shop uuid; v_from timestamptz; v_to timestamptz; v_rows jsonb;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  select id into v_shop from shops where slug = p_shop_slug limit 1;
  if v_shop is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  v_from := (p_since::timestamp) at time zone 'Africa/Lome';
  v_to := ((p_until + 1)::timestamp) at time zone 'Africa/Lome';

  with ord as (
    select o.id, o.status::text as status, o.rider_fee, o.currency
    from orders o
    where o.store_id = v_shop and o.created_at >= v_from and o.created_at < v_to and o.status::text <> 'duplicate'
  ),
  lines as (
    select i.order_id, i.product_id, i.quantity, i.unit_price * i.quantity as line_total,
           coalesce(nullif(v.cost_price, 0), pr.cost_price) as unit_cost,
           pr.legacy_id, pr.slug, i.title_snapshot,
           ord.status, ord.rider_fee, ord.currency
    from order_items i
    join ord on ord.id = i.order_id
    join products pr on pr.id = i.product_id
    left join variants v on v.id = i.variant_id
    where i.product_id is not null
  ),
  shared as (
    select l.*,
      case when sum(l.line_total) over (partition by l.order_id) > 0
           then coalesce(l.rider_fee, 0) * l.line_total / sum(l.line_total) over (partition by l.order_id)
           else 0 end as fee_share
    from lines l
  ),
  agg as (
    select product_id,
      max(legacy_id) as product_ref, max(slug) as product_slug, max(title_snapshot) as name,
      max(currency) as currency,
      count(distinct order_id) as orders,
      count(distinct order_id) filter (where status = 'delivered') as delivered_orders,
      count(distinct order_id) filter (where status in ('returned','failed','rejected','lost_unreachable','cancelled','rejected_invalid_number')) as returned_orders,
      count(distinct order_id) filter (where status not in ('delivered','returned','failed','rejected','lost_unreachable','cancelled','rejected_invalid_number')) as pending_orders,
      coalesce(sum(quantity) filter (where status = 'delivered'), 0) as delivered_units,
      coalesce(sum(line_total) filter (where status = 'delivered'), 0) as revenue_delivered,
      round(coalesce(sum(fee_share) filter (where status = 'delivered'), 0)) as rider_fees_delivered,
      coalesce(sum(quantity * unit_cost) filter (where status = 'delivered'), 0) as cost_delivered
    from shared
    group by product_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'product_id', product_id, 'product_ref', product_ref, 'product_slug', product_slug, 'name', name,
    'orders', orders, 'delivered_orders', delivered_orders, 'returned_orders', returned_orders, 'pending_orders', pending_orders,
    'delivered_units', delivered_units, 'revenue_delivered', revenue_delivered,
    'rider_fees_delivered', rider_fees_delivered, 'cost_delivered', cost_delivered
  ) order by revenue_delivered desc, name), '[]'::jsonb) into v_rows from agg;

  return jsonb_build_object('success', true, 'since', p_since, 'until', p_until,
    'currency', (select primary_currency from shops where id = v_shop), 'products', v_rows);
end $$;

-- Accès : fonctions serveur uniquement (jamais anon / authenticated).
revoke all on function public.account_mcp_key_set_server(text, text, text) from public, anon, authenticated;
revoke all on function public.account_mcp_verify_server(text, text) from public, anon, authenticated;
revoke all on function public.account_mcp_shops_server(text, text) from public, anon, authenticated;
revoke all on function public.account_orders_page_server(text, text, date, date, text[], int, timestamptz, uuid) from public, anon, authenticated;
revoke all on function public.account_product_performance_server(text, text, date, date) from public, anon, authenticated;
