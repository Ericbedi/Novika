/**
 * Variantes et offres de quantité enregistrées dans l'admin (fiche admin_products).
 * La publication ne les recopie pas dans les tables de la vitrine : on les ajoute ici,
 * pour le rendu serveur comme pour l'API, afin que mobile et navigateur affichent la même chose.
 */
export async function mergeStorefrontExtras(supabase: unknown, storeSlug: string, products: any[]): Promise<void> {
  if (!products?.length) return;
  try {
    const { data: extras } = await (supabase as any).rpc("product_storefront_extras", { p_slug: storeSlug });
    const rows: any[] = Array.isArray(extras) ? extras : [];
    for (const p of products) {
      // Même identifiant d'abord, sinon même adresse (fiche la plus récemment modifiée)
      const ex =
        rows.find((e) => p.legacy_id && e.id === p.legacy_id) ||
        rows.find((e) => p.slug && e.slug === p.slug);
      if (!ex) continue;
      if (Array.isArray(ex.variants) && ex.variants.length > 0) {
        p.variants = ex.variants.map((v: any) => ({
          id: String(v.id),
          name: v.name || v.title || "Standard",
          title: v.title || v.name || "Standard",
          price: Number(v.price) > 0 ? Number(v.price) : p.salePrice,
          costPrice: 0,
          stock: 9999,
          sku: v.sku || v.name || "DEFAULT-SKU",
          image: v.image || p.images?.[0],
          ...(Array.isArray(v.optionValues) && v.optionValues.length ? { optionValues: v.optionValues } : {}),
        }));
      }
      if (Array.isArray(ex.quantityOffers) && ex.quantityOffers.length > 0 && ex.showQuantityOffers === true) {
        p.quantityOffers = ex.quantityOffers;
        p.showQuantityOffers = true;
      }
    }
  } catch {
    /* on garde ce que la base contient déjà */
  }
}
