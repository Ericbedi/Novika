import { describe, it, expect } from "vitest";
import { insertCopyOfProduct, isCopySlug } from "./insert-copies";

function fake() {
  const inserts: Record<string, any[]> = {};
  const from = (table: string) => {
    const api: any = {
      select: () => api,
      eq: () => api,
      maybeSingle: async () => ({ data: { id: "shop-1" } }),
      single: async () => ({ data: { id: "new-prod" }, error: null }),
      insert: (rows: any) => {
        inserts[table] = [...(inserts[table] || []), ...(Array.isArray(rows) ? rows : [rows])];
        return api;
      },
    };
    return api;
  };
  return { client: { from }, inserts };
}

describe("copies d'import", () => {
  it("reconnaît le slug d'une copie", () => {
    expect(isCopySlug("spray-nasal-copie-x7k2")).toBe(true);
    expect(isCopySlug("spray-nasal")).toBe(false);
  });

  it("insère un nouveau produit, ses variantes et ses photos sans toucher l'original", async () => {
    const { client, inserts } = fake();
    const ok = await insertCopyOfProduct(client, "kelio", {
      id: "prod_imp_1", title: "Spray nasal", slug: "spray-nasal-copie-x7k2", salePrice: 160000, costPrice: 50000,
      images: ["https://cdn.example.com/a.png"],
      variants: [{ name: "Standard", sku: "SP1", price: 160000, costPrice: 50000 }],
    });
    expect(ok).toBe(true);
    expect(inserts.products[0].legacy_id).toBe("prod_imp_1");
    expect(inserts.products[0].sale_price).toBe(160000);
    expect(inserts.variants[0].sku).toMatch(/^SP1-copie-/);
    expect(inserts.product_media[0].media_url).toBe("https://cdn.example.com/a.png");
  });
});
