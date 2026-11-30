-- Flux des commandes pour Google Sheets : un jeton secret par boutique, révocable.
create table if not exists public.order_feed_tokens (
  store_id uuid primary key references public.shops(id) on delete cascade,
  token text not null unique,
  created_at timestamptz not null default now()
);
alter table public.order_feed_tokens enable row level security;

create or replace function public.feed_token_server(p_secret text, p_slug text, p_rotate boolean default false) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid; t text;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  select token into t from order_feed_tokens where store_id = v;
  if t is null or p_rotate then
    t := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
    insert into order_feed_tokens(store_id, token) values (v, t)
    on conflict (store_id) do update set token = excluded.token, created_at = now();
  end if;
  return jsonb_build_object('success', true, 'token', t);
end $$;

create or replace function public.orders_feed_server(p_token text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  select store_id into v from order_feed_tokens where token = p_token;
  if v is null then return jsonb_build_object('success', false, 'error', 'Jeton invalide'); end if;
  return jsonb_build_object('success', true, 'rows', coalesce((
    select jsonb_agg(jsonb_build_object(
      'order_number', o.order_number,
      'created_at', o.created_at,
      'customer', c.full_name,
      'phone', c.phone,
      'country', o.country_code,
      'city', o.city,
      'address', o.delivery_address,
      'products', (select string_agg(i.title_snapshot || ' x' || i.quantity, ', ') from order_items i where i.order_id = o.id),
      'total', o.total_amount,
      'currency', o.currency,
      'status', o.status,
      'closer', cl.name,
      'rider', r.name
    ) order by o.created_at desc)
    from (select * from orders where store_id = v order by created_at desc limit 5000) o
    left join customers c on c.id = o.customer_id
    left join closers cl on cl.id = o.closer_id
    left join riders r on r.id = o.rider_id), '[]'::jsonb));
end $$;

do $$ declare f text; begin
  foreach f in array array['feed_token_server(text,text,boolean)','orders_feed_server(text)']
  loop
    execute format('revoke execute on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated, service_role', f);
  end loop;
end $$;
