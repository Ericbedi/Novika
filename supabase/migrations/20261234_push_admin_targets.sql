-- Les nouvelles commandes alertent aussi les administrateurs et gérants (pas seulement le propriétaire).
-- p_include_owner garde son nom : il désigne désormais la direction (owner, admin, manager).
create or replace function public.push_targets_server(p_secret text, p_slug text, p_emails text[], p_include_owner boolean default true)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  return jsonb_build_object('success', true, 'subs', coalesce((
    select jsonb_agg(jsonb_build_object('endpoint', endpoint, 'p256dh', p256dh, 'auth', auth))
    from push_subscriptions
    where store_id = v
      and ((p_include_owner and role in ('owner', 'admin', 'manager'))
           or lower(email) = any(select lower(x) from unnest(coalesce(p_emails, '{}')) x))
  ), '[]'::jsonb));
end $$;
