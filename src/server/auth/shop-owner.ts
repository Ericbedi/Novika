import type { createAdminClient as createClient } from "@/lib/supabase/admin";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Valeur renvoyée si la base ne répond pas : ne correspond jamais à une vraie adresse, donc l'accès est refusé (jamais ouvert par défaut). */
const UNAVAILABLE = "__indisponible__";

/**
 * Propriétaire d'une boutique, lu côté serveur uniquement (l'adresse e-mail n'est plus lisible depuis le navigateur).
 * Renvoie null si la boutique n'existe pas.
 */
export async function getShopOwnerRow(
  supabase: Client,
  slug: string
): Promise<{ owner_email: string | null; name: string | null } | null> {
  const secret = process.env.PRODUCT_SYNC_SECRET;
  if (!secret || !slug) return { owner_email: UNAVAILABLE, name: null };
  try {
    const { data, error } = await (supabase as any).rpc("shop_owner_server", { p_secret: secret, p_slug: slug });
    if (error || !data?.success) return { owner_email: UNAVAILABLE, name: null };
    if (!data.exists) return null;
    return { owner_email: data.owner_email || null, name: data.name || null };
  } catch {
    return { owner_email: UNAVAILABLE, name: null };
  }
}

/** Boutiques d'un propriétaire (identifiant, nom, slug, pays, devise). */
export async function listOwnerShops(
  supabase: Client,
  email: string
): Promise<{ id: string; slug: string; name: string; country_code?: string; primary_currency?: string; created_at?: string }[]> {
  const secret = process.env.PRODUCT_SYNC_SECRET;
  if (!secret || !email) return [];
  try {
    const { data } = await (supabase as any).rpc("shops_by_owner_server", { p_secret: secret, p_email: email });
    return data?.success && Array.isArray(data.shops) ? data.shops : [];
  } catch {
    return [];
  }
}
