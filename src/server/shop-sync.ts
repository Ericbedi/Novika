/**
 * Modèle de configuration de la plateforme (usage SaaS) : à sa création, une boutique — quel que soit
 * son propriétaire — reçoit une configuration de départ prête à l'emploi (formulaire de commande et mise
 * en page de la vitrine), copiée UNE seule fois depuis la boutique modèle.
 * Ensuite chaque boutique est indépendante : aucune donnée ni aucun réglage n'est partagé entre boutiques.
 */
export async function applyModelConfigToNewShop(supabase: unknown, newSlug: string): Promise<void> {
  const secret = process.env.PRODUCT_SYNC_SECRET;
  const template = (process.env.PLATFORM_TEMPLATE_SHOP || "kelio").trim();
  if (!secret || !newSlug || newSlug === template) return;
  try {
    await (supabase as any).rpc("shop_apply_template_server", { p_secret: secret, p_template: template, p_to: newSlug });
  } catch {
    /* jamais bloquant : la boutique est créée même sans modèle */
  }
}
