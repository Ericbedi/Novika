/**
 * Mode « Mettre à jour les produits existants » de l'import CSV.
 * La fonction SQL de synchronisation ne modifie jamais un produit déjà en base (règle R0) :
 * ce module applique donc les nouvelles valeurs (titre, prix, coût, variantes) aux produits existants.
 * Un produit est retrouvé par identifiant historique, puis par slug, puis par titre (même ordre que la base).
 */
export interface UpdateSummary {
  updated: number;
  notFound: number;
}

export async function applyUpdateToExisting(supabase: any, storeSlug: string, products: any[]): Promise<UpdateSummary> {
  const { data: shop } = await supabase.from("shops").select("id").eq("slug", storeSlug).maybeSingle();
  if (!shop?.id) return { updated: 0, notFound: products.length };

  let updated = 0;
  let notFound = 0;

  for (const p of products) {
    const legacy = String(p.legacy_id || p.id || "").trim();
    const slug = String(p.slug || "").trim();
    const title = String(p.title || p.name || "").trim();

    let id: string | null = null;
    if (legacy) {
      const { data } = await supabase.from("products").select("id").eq("store_id", shop.id).eq("legacy_id", legacy).limit(1).maybeSingle();
      id = data?.id ?? null;
    }
    if (!id && slug) {
      const { data } = await supabase.from("products").select("id").eq("store_id", shop.id).eq("slug", slug).limit(1).maybeSingle();
      id = data?.id ?? null;
    }
    if (!id && title) {
      const { data } = await supabase.from("products").select("id").eq("store_id", shop.id).ilike("title", title).limit(1).maybeSingle();
      id = data?.id ?? null;
    }
    if (!id) {
      notFound++;
      continue;
    }

    const salePrice = Math.round(Number(p.salePrice ?? p.price ?? 0)) || 0;
    const costPrice = Math.round(Number(p.costPrice || 0)) || 0;
    const compare = p.compareAtPrice ? Math.round(Number(p.compareAtPrice)) || null : null;

    const patch: Record<string, unknown> = {
      title: title || undefined,
      sale_price: salePrice,
      compare_at_price: compare,
      cost_price: costPrice,
    };
    if (p.description) patch.description = p.description;
    if (p.category) patch.category = p.category;
    for (const k of Object.keys(patch)) if (patch[k] === undefined) delete patch[k];
    await supabase.from("products").update(patch).eq("id", id);

    const { data: vars } = await supabase.from("variants").select("id, sku, title").eq("product_id", id);
    const existing: { id: string; sku: string | null; title: string | null }[] = vars || [];
    const incoming: any[] = Array.isArray(p.variants) ? p.variants : [];

    if (incoming.length) {
      for (const v of incoming) {
        const name = String(v.name || v.title || "").toLowerCase();
        const target =
          existing.find((x) => v.sku && x.sku === v.sku) ||
          existing.find((x) => (x.title || "").toLowerCase() === name);
        if (target) {
          await supabase
            .from("variants")
            .update({ price: Math.round(Number(v.price ?? salePrice)) || 0, cost_price: Math.round(Number(v.costPrice || 0)) || 0 })
            .eq("id", target.id);
        } else if (existing.length === 1 && incoming.length === 1) {
          // Produit à une seule variante : pas d'ambiguïté, le prix du fichier s'applique (même si le nom ou le SKU diffère)
          await supabase
            .from("variants")
            .update({ price: Math.round(Number(v.price ?? salePrice)) || 0, cost_price: Math.round(Number(v.costPrice || 0)) || 0 })
            .eq("id", existing[0].id);
        }
      }
    } else if (existing.length === 1) {
      await supabase.from("variants").update({ price: salePrice, cost_price: costPrice }).eq("id", existing[0].id);
    }
    updated++;
  }

  return { updated, notFound };
}
