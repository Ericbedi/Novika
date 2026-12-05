-- Si le client ne choisit pas de produit, l'avis est rattaché au produit de la commande quand elle n'en contient qu'un.
create or replace function public.review_submit_server(p_secret text, p_token text, p_rating int, p_comment text,
  p_photos jsonb, p_audio text, p_product uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare l record; v_prod uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then return jsonb_build_object('success', false, 'error', 'Choisissez une note de 1 à 5.'); end if;
  select rl.*, cu.full_name as customer_name into l from review_links rl join orders o on o.id = rl.order_id left join customers cu on cu.id = o.customer_id where rl.token = p_token for update of rl;
  if l.id is null then return jsonb_build_object('success', false, 'error', 'Ce lien d''avis est introuvable.'); end if;
  if l.used_at is not null then return jsonb_build_object('success', false, 'error', 'Un avis a déjà été déposé avec ce lien. Merci !'); end if;
  if l.expires_at <= now() then return jsonb_build_object('success', false, 'error', 'Ce lien d''avis a expiré.'); end if;
  v_prod := p_product;
  if v_prod is null then
    select min(product_id::text)::uuid into v_prod from order_items where order_id = l.order_id having count(distinct product_id) = 1;
  end if;
  insert into product_reviews (store_id, product_id, order_id, rating, comment, photo_urls, audio_url, customer_name)
  values (l.store_id, v_prod, l.order_id, p_rating, nullif(trim(coalesce(p_comment, '')), ''),
    coalesce(array(select jsonb_array_elements_text(coalesce(p_photos, '[]'::jsonb)))::text[], '{}'),
    nullif(p_audio, ''), split_part(coalesce(l.customer_name, ''), ' ', 1));
  update review_links set used_at = now() where id = l.id;
  return jsonb_build_object('success', true);
end $$;
