import { createAdminClient as createClient } from "@/lib/supabase/admin";
import { getCountryByCode } from "@/config/countries";
import { isOwnerEmail } from "@/config/owner";
import { teamRpc } from "@/server/auth/team-store";

type Client = Awaited<ReturnType<typeof createClient>>;

export interface ShopRow {
  id: string;
  slug: string;
  name: string;
  country_code: string;
  currency: string;
  brand: Record<string, unknown>;
  order_count: number;
  product_count: number;
}

/** Forme attendue par l'écran « Mes boutiques », construite uniquement à partir de la base. */
export function shopToStore(s: ShopRow, role: string) {
  const c = getCountryByCode(s.country_code);
  const b = s.brand || {};
  return {
    id: s.id,
    name: s.name,
    slug: s.slug,
    country: s.country_code,
    countryName: c?.name || s.country_code,
    currency: s.currency || c?.currency || "",
    whatsappNumber: typeof b.whatsapp === "string" ? b.whatsapp : "",
    fxRateXof: typeof b.fx_rate_xof === "number" ? b.fx_rate_xof : null,
    description: typeof b.description === "string" ? b.description : "",
    role,
    status: "active" as const,
    orderCount: Number(s.order_count) || 0,
    productCount: Number(s.product_count) || 0,
  };
}

async function overview(supabase: Client, secret: string, email: string | null, slugs: string[] | null): Promise<ShopRow[]> {
  const { data } = await (supabase as any).rpc("shops_overview_server", { p_secret: secret, p_email: email, p_slugs: slugs });
  return data?.success && Array.isArray(data.shops) ? data.shops : [];
}

/** Boutiques de la session : propriétaire = les siennes, membre invité = celles de son équipe, autres rôles = aucune. */
export async function listSessionShops(supabase: Client, auth: { email: string; role: string }): Promise<ShopRow[]> {
  const secret = process.env.PRODUCT_SYNC_SECRET;
  if (!secret) return [];
  // Le compte propriétaire voit toujours ses boutiques, même si la session porte un autre rôle.
  if (auth.role === "owner" || isOwnerEmail(auth.email)) return overview(supabase, secret, auth.email, null);
  // Membres d'équipe (admin, manager, closeuse, livreur, agence) : seulement les boutiques auxquelles ils ont été invités
  if (["admin", "manager", "closer", "rider", "courier", "agency"].includes(auth.role)) {
    const m = await teamRpc("team_login_get_server", { p_email: auth.email });
    const slugs: string[] = m?.success && m.active && Array.isArray(m.store_slugs) ? m.store_slugs : [];
    return slugs.length ? overview(supabase, secret, null, slugs) : [];
  }
  return [];
}

/** Une boutique par identifiant (null si elle n'existe pas). */
export async function getShopById(supabase: Client, secret: string, id: string): Promise<ShopRow | null> {
  const { data } = await (supabase as any).rpc("shop_by_id_server", { p_secret: secret, p_id: id });
  if (!data?.success || !data.exists) return null;
  return {
    id: data.id,
    slug: data.slug,
    name: data.name,
    country_code: data.country_code,
    currency: data.currency,
    brand: data.brand || {},
    order_count: data.order_count || 0,
    product_count: 0,
  };
}
