-- Avis clients après livraison : lien à usage unique (30 jours), avis en attente de validation,
-- code promo de 15 % offert à l'approbation. Accès uniquement par les RPC serveur (secret), jamais directement.

create table if not exists public.review_links (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.shops(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  token text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.review_links enable row level security;

create table if not exists public.product_reviews (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.shops(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  order_id uuid references public.orders(id) on delete set null,
  rating integer not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 1000),
  photo_urls text[] not null default '{}',
  audio_url text,
  customer_name text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  promo_code text,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists product_reviews_store_status on public.product_reviews (store_id, status, created_at desc);
alter table public.product_reviews enable row level security;

-- Bucket public pour les photos et vocaux d'avis (images et sons seulement, 8 Mo max)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('review-media', 'review-media', true, 8388608,
  array['image/jpeg','image/png','image/webp','image/gif','audio/webm','audio/mp4','audio/ogg','audio/mpeg','audio/wav'])
on conflict (id) do nothing;

-- Crée le lien d'avis pour une commande livrée (un seul lien actif par commande)
create or replace function public.review_link_create_server(p_secret text, p_slug text, p_order_number text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid; o record; t text;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  select id, status into o from orders where store_id = v and order_number = p_order_number limit 1;
  if o.id is null then return jsonb_build_object('success', false, 'error', 'Commande introuvable'); end if;
  if o.status::text <> 'delivered' then return jsonb_build_object('success', false, 'error', 'L''avis se demande après livraison'); end if;
  select token into t from review_links where order_id = o.id and used_at is null and expires_at > now() order by created_at desc limit 1;
  if t is null then
    t := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
    insert into review_links (store_id, order_id, token, expires_at) values (v, o.id, t, now() + interval '30 days');
  end if;
  return jsonb_build_object('success', true, 'token', t);
end $$;

-- Infos affichées au client sur la page d'avis (sans rien de confidentiel)
create or replace function public.review_link_get_server(p_secret text, p_token text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare l record; s text; items jsonb;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  select rl.*, o.order_number, cu.full_name as customer_name into l from review_links rl join orders o on o.id = rl.order_id left join customers cu on cu.id = o.customer_id where rl.token = p_token limit 1;
  if l.id is null then return jsonb_build_object('success', false, 'error', 'Ce lien d''avis est introuvable.'); end if;
  select name into s from shops where id = l.store_id;
  select coalesce(jsonb_agg(jsonb_build_object('product_id', oi.product_id, 'name', oi.title_snapshot) order by oi.title_snapshot), '[]'::jsonb)
    into items from order_items oi where oi.order_id = l.order_id;
  return jsonb_build_object('success', true, 'store', s, 'order_number', l.order_number,
    'first_name', split_part(coalesce(l.customer_name, ''), ' ', 1), 'items', items,
    'used', l.used_at is not null, 'expired', l.expires_at <= now());
end $$;

-- Dépôt de l'avis par le client (un seul par lien)
create or replace function public.review_submit_server(p_secret text, p_token text, p_rating int, p_comment text,
  p_photos jsonb, p_audio text, p_product uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare l record;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then return jsonb_build_object('success', false, 'error', 'Choisissez une note de 1 à 5.'); end if;
  select rl.*, cu.full_name as customer_name into l from review_links rl join orders o on o.id = rl.order_id left join customers cu on cu.id = o.customer_id where rl.token = p_token for update of rl;
  if l.id is null then return jsonb_build_object('success', false, 'error', 'Ce lien d''avis est introuvable.'); end if;
  if l.used_at is not null then return jsonb_build_object('success', false, 'error', 'Un avis a déjà été déposé avec ce lien. Merci !'); end if;
  if l.expires_at <= now() then return jsonb_build_object('success', false, 'error', 'Ce lien d''avis a expiré.'); end if;
  insert into product_reviews (store_id, product_id, order_id, rating, comment, photo_urls, audio_url, customer_name)
  values (l.store_id, p_product, l.order_id, p_rating, nullif(trim(coalesce(p_comment, '')), ''),
    coalesce(array(select jsonb_array_elements_text(coalesce(p_photos, '[]'::jsonb)))::text[], '{}'),
    nullif(p_audio, ''), split_part(coalesce(l.customer_name, ''), ' ', 1));
  update review_links set used_at = now() where id = l.id;
  return jsonb_build_object('success', true);
end $$;

-- Liste pour l'admin de la boutique
create or replace function public.reviews_list_server(p_secret text, p_slug text, p_status text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  return jsonb_build_object('success', true, 'reviews', coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'rating', r.rating, 'comment', r.comment, 'photos', to_jsonb(r.photo_urls),
      'audio', r.audio_url, 'customer', r.customer_name, 'status', r.status, 'promo_code', r.promo_code,
      'product', p.title, 'created_at', r.created_at) order by r.created_at desc)
    from product_reviews r left join products p on p.id = r.product_id
    where r.store_id = v and (p_status is null or p_status = '' or r.status = p_status)), '[]'::jsonb));
end $$;

-- Validation : approuver crée un code promo de 15 % à usage unique (60 jours) ; refuser ne fait rien d'autre
create or replace function public.review_decide_server(p_secret text, p_slug text, p_id uuid, p_action text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid; r record; c text;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  select * into r from product_reviews where id = p_id and store_id = v for update;
  if r.id is null then return jsonb_build_object('success', false, 'error', 'Avis introuvable'); end if;
  if p_action = 'reject' then
    update product_reviews set status = 'rejected', decided_at = now() where id = r.id;
    return jsonb_build_object('success', true, 'status', 'rejected');
  end if;
  if p_action <> 'approve' then return jsonb_build_object('success', false, 'error', 'Action inconnue'); end if;
  if r.status = 'approved' then return jsonb_build_object('success', true, 'status', 'approved', 'promo_code', r.promo_code); end if;
  c := 'MERCI' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  insert into promo_codes (store_id, code, kind, value, max_uses, ends_at, active)
  values (v, c, 'percent', 15, 1, now() + interval '60 days', true);
  update product_reviews set status = 'approved', promo_code = c, decided_at = now() where id = r.id;
  return jsonb_build_object('success', true, 'status', 'approved', 'promo_code', c);
end $$;

-- Avis approuvés d'un produit, affichés sur la fiche
create or replace function public.reviews_public_server(p_secret text, p_slug text, p_product text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid; v_pid uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  select id into v_pid from products where store_id = v and (legacy_id = p_product or id::text = p_product or slug = p_product) limit 1;
  return jsonb_build_object('success', true, 'reviews', coalesce((
    select jsonb_agg(jsonb_build_object('rating', r.rating, 'comment', r.comment, 'photos', to_jsonb(r.photo_urls),
      'audio', r.audio_url, 'customer', r.customer_name, 'date', r.created_at) order by r.created_at desc)
    from product_reviews r where r.store_id = v and r.status = 'approved' and r.product_id = v_pid), '[]'::jsonb));
end $$;

-- Les fonctions ne sont appelables que par le serveur (service role)
revoke execute on function public.review_link_create_server(text, text, text) from public, anon, authenticated;
revoke execute on function public.review_link_get_server(text, text) from public, anon, authenticated;
revoke execute on function public.review_submit_server(text, text, int, text, jsonb, text, uuid) from public, anon, authenticated;
revoke execute on function public.reviews_list_server(text, text, text) from public, anon, authenticated;
revoke execute on function public.review_decide_server(text, text, uuid, text) from public, anon, authenticated;
revoke execute on function public.reviews_public_server(text, text, text) from public, anon, authenticated;
grant execute on function public.review_link_create_server(text, text, text) to service_role;
grant execute on function public.review_link_get_server(text, text) to service_role;
grant execute on function public.review_submit_server(text, text, int, text, jsonb, text, uuid) to service_role;
grant execute on function public.reviews_list_server(text, text, text) to service_role;
grant execute on function public.review_decide_server(text, text, uuid, text) to service_role;
grant execute on function public.reviews_public_server(text, text, text) to service_role;
