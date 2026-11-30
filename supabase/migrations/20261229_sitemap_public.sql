-- Données publiques pour le sitemap : boutiques, domaine principal actif et produits publiés.
create or replace function public.sitemap_public() returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'slug', s.slug,
    'domain', (select d.domain from shop_domains d where d.shop_id = s.id and d.is_primary and d.status = 'active' limit 1),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object('slug', p.slug, 'updated_at', p.updated_at) order by p.updated_at desc)
      from (select slug, updated_at from products
            where store_id = s.id and status = 'active' and published_to_storefront and deleted_at is null and slug is not null
            order by updated_at desc limit 500) p), '[]'::jsonb)
  ) order by s.created_at), '[]'::jsonb)
  from shops s;
$$;
revoke execute on function public.sitemap_public() from public;
grant execute on function public.sitemap_public() to anon, authenticated, service_role;
