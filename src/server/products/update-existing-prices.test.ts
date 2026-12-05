import { describe, it, expect } from "vitest";
import { applyUpdateToExisting } from "./update-existing-prices";

/** Faux client Supabase : tables en mémoire, requêtes chaînables. */
function fakeSupabase(db: Record<string, any[]>) {
  const log: { table: string; patch: any; id?: string }[] = [];
  const from = (table: string) => {
    const filters: [string, any][] = [];
    let ilikeTitle: string | null = null;
    const rows = () => (db[table] || []).filter((r) => filters.every(([k, v]) => r[k] === v) && (!ilikeTitle || (r.title || "").toLowerCase() === ilikeTitle.toLowerCase()));
    const q: any = {
      select: () => q,
      eq: (k: string, v: any) => { filters.push([k, v]); return q; },
      ilike: (_k: string, v: string) => { ilikeTitle = v; return q; },
      limit: () => q,
      maybeSingle: async () => ({ data: rows()[0] ?? null }),
      then: (res: any) => Promise.resolve({ data: rows() }).then(res),
      update: (patch: any) => ({
        eq: async (_k: string, id: string) => {
          log.push({ table, patch, id });
          const row = (db[table] || []).find((r) => r.id === id);
          if (row) Object.assign(row, patch);
          return { data: null };
        },
      }),
    };
    return q;
  };
  return { client: { from }, log };
}

describe("applyUpdateToExisting", () => {
  it("met à jour le prix de vente et le prix de la variante d'un produit existant", async () => {
    const db = {
      shops: [{ id: "s1", slug: "kelio" }],
      products: [{ id: "p1", store_id: "s1", legacy_id: "L1", slug: "spray", title: "Spray", sale_price: 100 }],
      variants: [{ id: "v1", product_id: "p1", sku: "SKU1", title: "Standard", price: 100 }],
    };
    const { client } = fakeSupabase(db);
    const r = await applyUpdateToExisting(client, "kelio", [
      { legacy_id: "L1", title: "Spray", salePrice: 160000, costPrice: 50000, variants: [{ sku: "SKU1", name: "Standard", price: 160000 }] },
    ]);
    expect(r).toEqual({ updated: 1, notFound: 0 });
    expect(db.products[0].sale_price).toBe(160000);
    expect(db.variants[0].price).toBe(160000);
  });

  it("applique le prix à l'unique variante même si son SKU ou son nom diffère", async () => {
    const db = {
      shops: [{ id: "s1", slug: "kelio" }],
      products: [{ id: "p2", store_id: "s1", legacy_id: "L2", slug: "x", title: "Produit X", sale_price: 100 }],
      variants: [{ id: "v2", product_id: "p2", sku: "AUTO-1", title: "Standard", price: 160000 }],
    };
    const { client } = fakeSupabase(db);
    await applyUpdateToExisting(client, "kelio", [
      { legacy_id: "L2", title: "Produit X", salePrice: 10900, variants: [{ sku: "CSV-9", name: "Default Title", price: 10900 }] },
    ]);
    expect(db.variants[0].price).toBe(10900);
  });

  it("compte les produits introuvables sans rien modifier", async () => {
    const db = { shops: [{ id: "s1", slug: "kelio" }], products: [], variants: [] };
    const { client, log } = fakeSupabase(db);
    const r = await applyUpdateToExisting(client, "kelio", [{ title: "Nouveau", salePrice: 1000 }]);
    expect(r).toEqual({ updated: 0, notFound: 1 });
    expect(log.length).toBe(0);
  });
});
