-- Codes promo : par produit (ou pour tous les produits d'une boutique). La remise est toujours calculée en base.
create table if not exists public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.shops(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  code text not null check (code ~ '^[A-Za-z0-9_-]{3,30}$'),
  kind text not null check (kind in ('percent','fixed')),
  value integer not null check (value > 0 and value <= 100000000),
  max_uses integer check (max_uses is null or max_uses > 0),
  used_count integer not null default 0,
  ends_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (kind <> 'percent' or value <= 90)
);
create unique index if not exists promo_codes_store_code on public.promo_codes (store_id, upper(code));
alter table public.promo_codes enable row level security;

-- Remise d'un code pour un produit et un sous-total donnés (0 si le code ne s'applique pas). Lecture seule.
create or replace function public._promo_discount(p_store uuid, p_product uuid, p_code text, p_subtotal int) returns int
language sql stable security definer set search_path to 'public' as $$
  select coalesce((
    select least(
      case when c.kind = 'percent' then (p_subtotal * c.value) / 100 else c.value end,
      (p_subtotal * 90) / 100)
    from promo_codes c
    where c.store_id = p_store and upper(c.code) = upper(trim(p_code)) and c.active
      and (c.ends_at is null or c.ends_at > now())
      and (c.product_id is null or c.product_id = p_product)
      and (c.max_uses is null or c.used_count < c.max_uses)
  ), 0)
$$;
revoke execute on function public._promo_discount(uuid, uuid, text, int) from public, anon, authenticated;

-- Aperçu pour la vitrine : la remise annoncée au client avant qu'il commande.
create or replace function public.promo_check_server(p_secret text, p_slug text, p_code text, p_product text, p_subtotal int) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid; v_pid uuid; v_d int;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null or coalesce(p_subtotal, 0) <= 0 then return jsonb_build_object('success', false, 'error', 'Code promo invalide'); end if;
  select id into v_pid from products where store_id = v and (legacy_id = p_product or id::text = p_product or slug = p_product) limit 1;
  v_d := public._promo_discount(v, v_pid, p_code, p_subtotal);
  if v_d <= 0 then return jsonb_build_object('success', false, 'error', 'Ce code promo est invalide ou expiré.'); end if;
  return jsonb_build_object('success', true, 'discount', v_d, 'total', p_subtotal - v_d);
end $$;

create or replace function public.promos_list_server(p_secret text, p_slug text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  return jsonb_build_object('success', true, 'promos', coalesce((
    select jsonb_agg(jsonb_build_object('id', c.id, 'code', c.code, 'kind', c.kind, 'value', c.value, 'max_uses', c.max_uses,
      'used_count', c.used_count, 'ends_at', c.ends_at, 'active', c.active, 'product_id', c.product_id, 'product_title', p.title) order by c.created_at desc)
    from promo_codes c left join products p on p.id = c.product_id where c.store_id = v), '[]'::jsonb));
end $$;

create or replace function public.promo_save_server(p_secret text, p_slug text, p_promo jsonb) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid; v_pid uuid; v_code text; v_kind text; v_val int; v_max int; v_end timestamptz; v_id uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  v_code := upper(trim(coalesce(p_promo->>'code', '')));
  v_kind := coalesce(p_promo->>'kind', '');
  v_val := coalesce(nullif(p_promo->>'value', '')::int, 0);
  v_max := nullif(p_promo->>'max_uses', '')::int;
  v_end := nullif(p_promo->>'ends_at', '')::timestamptz;
  if v_code !~ '^[A-Z0-9_-]{3,30}$' then return jsonb_build_object('success', false, 'error', 'Le code doit faire 3 à 30 caractères (lettres, chiffres, - ou _).'); end if;
  if v_kind not in ('percent','fixed') or v_val <= 0 or (v_kind = 'percent' and v_val > 90) then
    return jsonb_build_object('success', false, 'error', 'Remise invalide (90 % maximum).');
  end if;
  if nullif(p_promo->>'product_id', '') is not null then
    select id into v_pid from products where id = (p_promo->>'product_id')::uuid and store_id = v;
    if v_pid is null then return jsonb_build_object('success', false, 'error', 'Produit introuvable'); end if;
  end if;
  v_id := nullif(p_promo->>'id', '')::uuid;
  if v_id is not null then
    update promo_codes set code = v_code, kind = v_kind, value = v_val, max_uses = v_max, ends_at = v_end, product_id = v_pid,
      active = coalesce((p_promo->>'active')::boolean, true)
    where id = v_id and store_id = v;
  else
    begin
      insert into promo_codes(store_id, product_id, code, kind, value, max_uses, ends_at, active)
      values (v, v_pid, v_code, v_kind, v_val, v_max, v_end, coalesce((p_promo->>'active')::boolean, true));
    exception when unique_violation then
      return jsonb_build_object('success', false, 'error', 'Ce code existe déjà dans cette boutique.');
    end;
  end if;
  return jsonb_build_object('success', true);
end $$;

create or replace function public.promo_delete_server(p_secret text, p_slug text, p_id uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  delete from promo_codes where id = p_id and store_id = public._shop_id_by_slug(p_slug);
  return jsonb_build_object('success', true);
end $$;

do $$ declare f text; begin
  foreach f in array array['promo_check_server(text,text,text,text,integer)','promos_list_server(text,text)','promo_save_server(text,text,jsonb)','promo_delete_server(text,text,uuid)']
  loop
    execute format('revoke execute on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated, service_role', f);
  end loop;
end $$;

-- Création de commande : même logique qu'avant, plus l'application du code promo (calculée ici, jamais par le navigateur).
CREATE OR REPLACE FUNCTION public.create_order_server(p_secret text, p_shop_slug text, p_order jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_shop_id uuid; v_country text; v_prod record; v_cust uuid; v_order uuid;
  v_name text; v_phone text; v_city text; v_addr text; v_qty int; v_unit int; v_sub int; v_claimed int;
  v_num text; v_pid_text text; v_variant text; v_title text; v_ok boolean;
  v_code text; v_disc int := 0; v_total int; v_promo_id uuid;
BEGIN
  IF NOT public._check_product_sync_secret(p_secret) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Non autorisé');
  END IF;
  SELECT id, COALESCE(country_code, 'TG') INTO v_shop_id, v_country FROM shops WHERE slug = p_shop_slug LIMIT 1;
  IF v_shop_id IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Boutique introuvable'); END IF;
  IF coalesce(p_order->>'country', '') ~ '^[A-Za-z]{2}$' THEN v_country := upper(p_order->>'country'); END IF;

  v_name := left(trim(COALESCE(p_order->>'customerName', '')), 120);
  v_phone := left(trim(COALESCE(p_order->>'customerPhone', '')), 40);
  v_city := left(trim(COALESCE(p_order->>'city', '')), 80);
  v_addr := NULLIF(left(trim(COALESCE(p_order->>'deliveryAddress', '')), 300), '');
  v_variant := NULLIF(left(trim(COALESCE(p_order->>'variantLabel', '')), 80), '');
  IF v_name = '' OR v_phone = '' OR v_city = '' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Champs obligatoires manquants');
  END IF;

  v_pid_text := NULLIF(trim(COALESCE(p_order->>'productId', '')), '');
  SELECT id, legacy_id, title, sale_price, cost_price, stock_qty, track_quantity INTO v_prod FROM products
   WHERE store_id = v_shop_id AND published_to_storefront = true AND status = 'active'
     AND (legacy_id = v_pid_text OR id::text = v_pid_text OR slug = v_pid_text)
   LIMIT 1;
  IF v_prod.id IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'Produit indisponible'); END IF;

  v_qty := LEAST(GREATEST(COALESCE(NULLIF(p_order->>'quantity', '')::int, 1), 1), 50);

  v_unit := v_prod.sale_price;
  v_sub := v_unit * v_qty;
  v_claimed := NULLIF(p_order->>'subtotal', '')::int;
  IF v_claimed IS NOT NULL AND v_claimed > 0 AND v_claimed <> v_sub THEN
    v_ok := EXISTS (SELECT 1 FROM variants v WHERE v.product_id = v_prod.id AND v.price IS NOT NULL AND v.price * v_qty = v_claimed)
         OR EXISTS (
              SELECT 1 FROM admin_products a,
                     jsonb_array_elements(CASE WHEN jsonb_typeof(a.data->'quantityOffers') = 'array' THEN a.data->'quantityOffers' ELSE '[]'::jsonb END) o
              WHERE a.shop_slug = p_shop_slug AND NOT a.deleted
                AND (a.product_id = v_prod.legacy_id OR a.product_id = v_prod.id::text)
                AND (o->>'quantity') ~ '^[0-9]{1,3}$' AND (o->>'quantity')::int = v_qty
                AND ( ((o->>'totalPrice') ~ '^[0-9]{1,9}$' AND (o->>'totalPrice')::int = v_claimed)
                   OR ((o->>'unitPrice') ~ '^[0-9]{1,9}$' AND (o->>'unitPrice')::int * v_qty = v_claimed) )
            );
    IF v_ok THEN
      v_sub := v_claimed;
      v_unit := v_sub / v_qty;
    END IF;
  END IF;

  -- Code promo : verrouillé pour que « nombre d'utilisations max » soit respecté même en commandes simultanées.
  v_code := NULLIF(upper(left(trim(COALESCE(p_order->>'promoCode', '')), 40)), '');
  IF v_code IS NOT NULL THEN
    SELECT id INTO v_promo_id FROM promo_codes
     WHERE store_id = v_shop_id AND upper(code) = v_code AND active
       AND (ends_at IS NULL OR ends_at > now())
       AND (product_id IS NULL OR product_id = v_prod.id)
       AND (max_uses IS NULL OR used_count < max_uses)
     FOR UPDATE;
    IF v_promo_id IS NULL THEN
      RETURN jsonb_build_object('success', false, 'error', 'Ce code promo est invalide ou expiré.');
    END IF;
    v_disc := public._promo_discount(v_shop_id, v_prod.id, v_code, v_sub);
    UPDATE promo_codes SET used_count = used_count + 1 WHERE id = v_promo_id;
  END IF;
  v_total := v_sub - v_disc;

  SELECT id INTO v_cust FROM customers WHERE store_id = v_shop_id AND phone = v_phone LIMIT 1;
  IF v_cust IS NULL THEN
    INSERT INTO customers(store_id, full_name, phone, country_code, city, address)
    VALUES (v_shop_id, v_name, v_phone, v_country, v_city, v_addr) RETURNING id INTO v_cust;
  END IF;

  v_num := NULLIF(left(trim(COALESCE(p_order->>'orderNumber', '')), 40), '');
  IF v_num IS NULL OR EXISTS (SELECT 1 FROM orders WHERE store_id = v_shop_id AND order_number = v_num) THEN
    v_num := 'ORD-' || to_char(now() AT TIME ZONE 'UTC', 'YYMMDD') || '-' || substr(md5(random()::text), 1, 5);
  END IF;

  INSERT INTO orders(store_id, order_number, customer_id, status, country_code, city, delivery_address,
                     subtotal, shipping_fee, discount, total_amount, currency, payment_method, source)
  VALUES (v_shop_id, v_num, v_cust, 'pending', v_country, v_city, v_addr,
          v_sub, 0, v_disc, v_total, 'XOF', 'cod',
          jsonb_build_object('origin', 'storefront', 'product_id', v_prod.id, 'ip', p_order->'ipInfo', 'variant', v_variant, 'meta', p_order->'meta', 'promo_code', v_code))
  RETURNING id INTO v_order;

  v_title := CASE WHEN v_variant IS NOT NULL THEN v_prod.title || ' — ' || v_variant ELSE v_prod.title END;
  INSERT INTO order_items(order_id, product_id, title_snapshot, unit_price, unit_cost_snapshot, quantity)
  VALUES (v_order, v_prod.id, v_title, v_unit, COALESCE(v_prod.cost_price, 0), v_qty);

  RETURN jsonb_build_object('success', true, 'order_number', v_num, 'total_amount', v_total, 'discount', v_disc, 'id', v_order);
END;
$function$;
