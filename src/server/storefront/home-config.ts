import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { sanitizeHomeConfig, type DisablablePage } from "@/lib/storefront-home-config";

/** Personnalisation publique de la boutique, lue une seule fois par requête. */
export const getHomeConfig = cache(async (slug: string) => {
  try {
    const supabase = await createClient();
    const { data } = await (supabase as any).rpc("shop_home_public", { p_slug: slug });
    return sanitizeHomeConfig(data);
  } catch {
    return {};
  }
});

/** Page désactivée par le vendeur : on renvoie le visiteur vers l'accueil (sauf dans l'aperçu de l'éditeur). */
export async function redirectIfPageDisabled(slug: string, page: DisablablePage, searchParams?: { studio?: string }) {
  if (searchParams?.studio === "1") return;
  const cfg = await getHomeConfig(slug.replace(/[^a-z0-9-]/gi, "").slice(0, 60));
  if (cfg.disabledPages?.includes(page)) redirect(`/boutique/${slug}`);
}
