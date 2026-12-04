-- Sous-domaine automatique par boutique : <slug>.oppskelio.com est servi par la boutique dont le slug correspond.
-- Un domaine personnalisé actif garde la priorité ; sinon le sous-domaine de la plateforme répond.
create or replace function public.shop_domain_resolve(p_host text)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $function$
  select coalesce(
    (
      select jsonb_build_object('slug', s.slug, 'isPrimary', d.is_primary, 'redirectToPrimary', d.redirect_to_primary,
        'primaryDomain', (select p.domain from shop_domains p where p.shop_id = d.shop_id and p.is_primary and p.status = 'active' limit 1))
      from shop_domains d join shops s on s.id = d.shop_id
      where d.domain = lower(p_host) and d.status = 'active' limit 1
    ),
    (
      select jsonb_build_object('slug', s.slug, 'isPrimary', true, 'redirectToPrimary', false, 'primaryDomain', null)
      from shops s
      where lower(p_host) = s.slug || '.oppskelio.com'
        and s.slug not in ('www', 'app', 'api', 'admin', 'mail', 'oppskelio')
      limit 1
    ),
    '{}'::jsonb
  )
$function$;
