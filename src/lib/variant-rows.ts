/**
 * La vue product_availability renvoie une ligne par variante (et par niveau de stock).
 * On regroupe par produit : une seule fiche, toutes ses variantes.
 */
export function groupAvailabilityRows(rows: any[]): { row: any; variants: any[] }[] {
  const order: string[] = [];
  const byProduct = new Map<string, { row: any; variants: any[]; seen: Set<string> }>();
  for (const r of rows) {
    let g = byProduct.get(r.product_id);
    if (!g) {
      g = { row: r, variants: [], seen: new Set() };
      byProduct.set(r.product_id, g);
      order.push(r.product_id);
    }
    if (r.variant_id && !g.seen.has(r.variant_id)) {
      g.seen.add(r.variant_id);
      const opts = Array.isArray(r.variant_options)
        ? r.variant_options.filter((o: any) => o && o.optionName && o.value)
        : [];
      g.variants.push({
        id: r.variant_id,
        name: r.variant_title || "Standard",
        title: r.variant_title || "Standard",
        price: Number(r.variant_price) > 0 ? Number(r.variant_price) : Number(r.sale_price) || 0,
        costPrice: 0,
        stock: 9999,
        sku: r.variant_title || "DEFAULT-SKU",
        image: r.variant_image || r.image_url || "/products/serum-eclat.png",
        ...(opts.length ? { optionValues: opts } : {}),
      });
    }
  }
  return order.map((id) => {
    const g = byProduct.get(id)!;
    return { row: g.row, variants: g.variants };
  });
}
