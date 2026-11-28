-- Connecteur Claude (MCP) par boutique : une clé d'accès par boutique (seul son hash est stocké)
-- + un journal des actions faites par Claude.
create table if not exists public.shop_mcp_keys (
  shop_id uuid primary key references public.shops(id) on delete cascade,
  key_hash text not null unique,
  mode text not null default 'read' check (mode in ('read','write')),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.shop_mcp_keys enable row level security;

create table if not exists public.shop_mcp_log (
  id bigserial primary key,
  shop_id uuid not null references public.shops(id) on delete cascade,
  tool text not null,
  args jsonb,
  ok boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists shop_mcp_log_shop_idx on public.shop_mcp_log (shop_id, created_at desc);
alter table public.shop_mcp_log enable row level security;

-- Crée ou remplace la clé de la boutique (le hash est calculé côté serveur Novika).
create or replace function public.mcp_key_set_server(p_secret text, p_slug text, p_hash text, p_mode text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null then return jsonb_build_object('success', false, 'error', 'Boutique introuvable'); end if;
  if coalesce(length(p_hash),0) < 32 or p_mode not in ('read','write') then return jsonb_build_object('success', false, 'error', 'Paramètres invalides'); end if;
  insert into shop_mcp_keys(shop_id, key_hash, mode) values (v, p_hash, p_mode)
  on conflict (shop_id) do update set key_hash = excluded.key_hash, mode = excluded.mode, created_at = now(), last_used_at = null;
  return jsonb_build_object('success', true);
end $$;

-- Change seulement le niveau d'accès (lecture / modifications) sans changer la clé.
create or replace function public.mcp_key_mode_server(p_secret text, p_slug text, p_mode text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null or p_mode not in ('read','write') then return jsonb_build_object('success', false, 'error', 'Paramètres invalides'); end if;
  update shop_mcp_keys set mode = p_mode where shop_id = v;
  return jsonb_build_object('success', found);
end $$;

create or replace function public.mcp_key_revoke_server(p_secret text, p_slug text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  delete from shop_mcp_keys where shop_id = v;
  return jsonb_build_object('success', true);
end $$;

-- Vérifie une clé (hash) pour une boutique ; renvoie le niveau d'accès.
create or replace function public.mcp_key_verify_server(p_secret text, p_slug text, p_hash text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v uuid; k record;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  select * into k from shop_mcp_keys where shop_id = v and key_hash = p_hash;
  if not found then return jsonb_build_object('success', false, 'error', 'Clé invalide'); end if;
  update shop_mcp_keys set last_used_at = now() where shop_id = v;
  return jsonb_build_object('success', true, 'mode', k.mode);
end $$;

create or replace function public.mcp_key_status_server(p_secret text, p_slug text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v uuid; k record;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  select * into k from shop_mcp_keys where shop_id = v;
  return jsonb_build_object('success', true, 'enabled', found, 'mode', k.mode, 'created_at', k.created_at, 'last_used_at', k.last_used_at,
    'log', coalesce((select jsonb_agg(jsonb_build_object('tool', l.tool, 'args', l.args, 'ok', l.ok, 'at', l.created_at) order by l.created_at desc)
      from (select * from shop_mcp_log where shop_id = v order by created_at desc limit 20) l), '[]'::jsonb));
end $$;

create or replace function public.mcp_log_server(p_secret text, p_slug text, p_tool text, p_args jsonb, p_ok boolean)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  if not public._check_product_sync_secret(p_secret) then return jsonb_build_object('success', false, 'error', 'Non autorisé'); end if;
  v := public._shop_id_by_slug(p_slug);
  if v is null then return jsonb_build_object('success', false); end if;
  insert into shop_mcp_log(shop_id, tool, args, ok) values (v, left(p_tool, 80), p_args, coalesce(p_ok, true));
  delete from shop_mcp_log where shop_id = v and id not in (select id from shop_mcp_log where shop_id = v order by created_at desc limit 200);
  return jsonb_build_object('success', true);
end $$;

grant execute on function public.mcp_key_set_server(text,text,text,text), public.mcp_key_mode_server(text,text,text),
  public.mcp_key_revoke_server(text,text), public.mcp_key_verify_server(text,text,text),
  public.mcp_key_status_server(text,text), public.mcp_log_server(text,text,text,jsonb,boolean) to anon, authenticated;
