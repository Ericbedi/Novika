/**
 * Export des produits au format CSV Shopify (lisible par Shopify et par la plupart des applications de catalogue).
 * Une ligne par produit, séparateur virgule, guillemets selon la norme CSV.
 * Limite : les variantes ne sont pas détaillées (une ligne = le produit au prix de vente).
 */

export const SHOPIFY_PRODUCT_HEADERS = [
  "Handle",
  "Title",
  "Body (HTML)",
  "Vendor",
  "Type",
  "Tags",
  "Published",
  "Option1 Name",
  "Option1 Value",
  "Variant SKU",
  "Variant Inventory Tracker",
  "Variant Inventory Qty",
  "Variant Inventory Policy",
  "Variant Fulfillment Service",
  "Variant Price",
  "Variant Compare At Price",
  "Variant Requires Shipping",
  "Variant Taxable",
  "Cost per item",
  "Image Src",
  "Image Position",
  "Status",
] as const;

function cell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/[",\r\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

export function buildShopifyProductsCsv(products: any[], options: { includeCost: boolean }): string {
  const rows = products.map((p) => {
    const active = (p.productStatus || "active") === "active";
    const tracked = p.trackQuantity !== false;
    const firstImage = (Array.isArray(p.images) ? p.images : []).find((u: unknown) => typeof u === "string" && /^https?:\/\//i.test(u));
    const price = p.salePrice ?? p.price ?? 0;
    return [
      p.slug || p.id,
      p.name || p.title || "",
      p.description || "",
      p.supplierName || "",
      p.productType || p.type || "",
      (p.tags || []).join(", "),
      active ? "TRUE" : "FALSE",
      "Title",
      "Default Title",
      p.sku || "",
      tracked ? "shopify" : "",
      tracked ? p.availableStock ?? p.stock ?? 0 : "",
      "continue",
      "manual",
      price,
      "",
      "TRUE",
      "TRUE",
      options.includeCost ? p.costPrice ?? "" : "",
      firstImage || "",
      firstImage ? 1 : "",
      active ? "active" : "draft",
    ];
  });
  return "\uFEFF" + [SHOPIFY_PRODUCT_HEADERS.join(","), ...rows.map((r) => r.map(cell).join(","))].join("\r\n");
}
