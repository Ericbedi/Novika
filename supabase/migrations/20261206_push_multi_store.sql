-- Un même appareil reçoit les alertes de toutes les boutiques auxquelles son compte a accès.
-- Avant : un appareil = une seule boutique (l'abonnement était déplacé à chaque connexion).
alter table public.push_subscriptions drop constraint if exists push_subscriptions_endpoint_key;
create unique index if not exists push_subscriptions_endpoint_store_key on public.push_subscriptions(endpoint, store_id);

create or replace function public.push_subscribe_server(p_secret text, p_slug text, p_email text, p_role text, p_endpoint text, p_p256dh text, p_auth text)
returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  insert into push_subscriptions(store_id, email, role, endpoint, p256dh, auth)
  values (v, lower(p_email), coalesce(p_role,'owner'), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint, store_id) do update set email = excluded.email, role = excluded.role, p256dh = excluded.p256dh, auth = excluded.auth, is_active = true;
  return jsonb_build_object('success', true);
end $$;
