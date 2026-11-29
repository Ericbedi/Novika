/**
 * Configuration commune à toutes les boutiques d'un même propriétaire
 * (formulaire de commande, vitrine hors couleur/logo/bannières, tarifs de livraison) :
 * une modification faite sur une boutique est recopiée sur les autres. Jamais bloquant.
 */
export async function syncShopConfig(supabase: unknown, fromSlug: string, toSlug?: string): Promise<void> {
  const secret = process.env.PRODUCT_SYNC_SECRET;
  if (!secret || !fromSlug) return;
  try {
    await (supabase as any).rpc("shop_sync_config_server", { p_secret: secret, p_from: fromSlug, p_to: toSlug ?? null });
  } catch {
    /* la boutique modifiée reste enregistrée même si la recopie échoue */
  }
}

/** Nouvelle boutique : elle reprend la configuration de la boutique modèle (la plus ancienne du propriétaire). */
export async function applyModelConfigToNewShop(supabase: unknown, newSlug: string): Promise<void> {
  const secret = process.env.PRODUCT_SYNC_SECRET;
  if (!secret) return;
  try {
    const { data: model } = await (supabase as any).rpc("shop_model_slug_server", { p_secret: secret, p_slug: newSlug });
    if (typeof model === "string" && model) await syncShopConfig(supabase, model, newSlug);
  } catch {
    /* jamais bloquant */
  }
}
