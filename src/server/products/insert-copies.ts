/**
 * Mode « Créer une copie distincte » de l'import CSV.
 * Une copie est un nouveau produit : l'ancienne fiche n'est jamais touchée.
 * La synchronisation SQL reconnaît un produit par son identifiant, son slug ou son titre, donc une copie
 * (même titre, identifiant historique repris) ne serait jamais créée. On l'insère ici directement.
 */
const COPY_SLUG = /-copie-[a-z0-9]{4}$/;

export function isCopySlug(slug: string | undefined | null): boolean {
  return COPY_SLUG.test(String(slug || ""));
}

export async function insertCopyOfProduct(supabase: any, storeSlug: string, p: any): Promise<boolean> {
  const { data: shop } = await supabase.from("shops").select("id").eq("slug", storeSlug).maybeSingle();
  if (!shop?.id) return false;

  const suffix = Math.random().toString(36).slice(2, 6);
  const title = String(p.title || p.name || "Produit sans titre").trim();
  const salePrice = Math.round(Number(p.salePrice ?? p.price ?? 0)) || 0;
  const costPrice = Math.round(Number(p.costPrice || 0)) || 0;
  const compare = p.compareAtPrice ? Math.round(Number(p.compareAtPrice)) || null : null;
  const baseSku = String(p.sku || p.variants?.[0]?.sku || "SKU").trim() || "SKU";

  const { data: row, error } = await supabase
    .from("products")
    .insert({
      store_id: shop.id,
      title,
      slug: p.slug,
      legacy_id: String(p.id),
      short_code: `c${suffix}`,
      description: p.description || "",
      category: p.category || null,
      sale_price: salePrice,
      compare_at_price: compare,
      cost_price: costPrice,
      sku: `${baseSku}-copie-${suffix}`,
      status: p.status === "draft" ? "draft" : "active",
      published_to_storefront: p.status !== "draft",
      track_quantity: false,
    })
    .select("id")
    .single();
  if (error || !row?.id) return false;

  const incoming: any[] = Array.isArray(p.variants) && p.variants.length ? p.variants : [{ name: "Standard", price: salePrice, costPrice }];
  const variants = incoming.map((v) => ({
    product_id: row.id,
    title: String(v.name || v.title || "Standard"),
    sku: `${String(v.sku || baseSku)}-copie-${suffix}`,
    barcode: v.barcode || null,
    price: Math.round(Number(v.price ?? salePrice)) || 0,
    cost_price: Math.round(Number(v.costPrice ?? costPrice)) || 0,
    image_url: v.image || null,
    option_values: v.optionValues || null,
  }));
  await supabase.from("variants").insert(variants);

  const images: string[] = Array.isArray(p.images) ? p.images.filter((u: any) => typeof u === "string" && u.startsWith("https://")) : [];
  if (images.length) {
    await supabase.from("product_media").insert(
      images.map((url, i) => ({ product_id: row.id, media_url: url, media_type: "image", position: i, alt_text: title }))
    );
  }
  return true;
}
