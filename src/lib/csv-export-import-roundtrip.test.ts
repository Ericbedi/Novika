import { describe, it, expect, beforeEach } from "vitest";
import { executeAutoCsvImport, sanitizeCellForCsv } from "./csv-import-engine";
import { saveShopProductsList, clearShopProductsMemory } from "./products-store";

/** Export d'une boutique relu dans une autre : la fiche doit arriver complète, sans valeur inventée. */
describe("Export CSV d'une boutique réimporté dans une autre", () => {
  beforeEach(() => {
    clearShopProductsMemory();
    saveShopProductsList("boutique-b", []);
  });

  const headers = [
    "ID", "Nom", "Slug", "Statut", "Prix Vente (FCFA)", "Prix Revient (FCFA)", "Stock Disponible", "Suivi Stock",
    "Catégorie", "Collection", "Fournisseur", "SKU", "Balises", "Date Création", "Description", "Images", "Variantes", "Offres",
  ];

  function exportRow(over: Record<string, string> = {}) {
    const base: Record<string, string> = {
      ID: "prod_a_1",
      Nom: "Bague Cœur Plaquée Or",
      Slug: "bague-coeur",
      Statut: "active",
      "Prix Vente (FCFA)": "9900",
      "Prix Revient (FCFA)": "3000",
      "Stock Disponible": "7",
      "Suivi Stock": "OUI",
      Catégorie: "Bijoux",
      Collection: "",
      Fournisseur: "",
      SKU: "BAG-1",
      Balises: "",
      "Date Création": "",
      Description: "<h2>Un bijou élégant</h2><p>Plaqué or 18 carats.</p>",
      Images: "https://exemple.com/a.jpg | https://exemple.com/b.jpg",
      Variantes: JSON.stringify([{ id: "v1", name: "Taille 52", price: 9900, stock: 3 }, { id: "v2", name: "Taille 54", price: 9900, stock: 4 }]),
      Offres: JSON.stringify([{ id: "o1", quantity: 2, price: 17900, label: "Pack duo" }]),
      ...over,
    };
    return headers.map((h) => sanitizeCellForCsv(base[h])).join(";");
  }

  async function run(csv: string) {
    return executeAutoCsvImport({
      csvContent: csv,
      fileName: "catalogue.csv",
      fileSizeBytes: csv.length,
      storeSlug: "boutique-b",
      userRole: "owner",
      existingProducts: [],
      duplicateStrategy: "skip",
    });
  }

  it("garde prix, description, photos, variantes et offres de la boutique d'origine, et rattache le produit à la boutique d'arrivée", async () => {
    const csv = "﻿" + [headers.join(";"), exportRow()].join("\n");
    const report = await run(csv);
    const p: any = report.importedProducts[0];
    expect(p).toBeTruthy();
    expect(p.storeSlug).toBe("boutique-b");
    expect(p.shop_id).toBe("boutique-b");
    expect(p.salePrice).toBe(9900);
    expect(p.costPrice).toBe(3000);
    expect(p.description).toContain("Un bijou élégant");
    expect(p.description).not.toContain("Article importé par CSV");
    expect(p.images).toEqual(["https://exemple.com/a.jpg", "https://exemple.com/b.jpg"]);
    expect(p.variants.map((v: any) => v.name)).toEqual(["Taille 52", "Taille 54"]);
    expect(p.quantityOffers).toHaveLength(1);
    expect(p.quantityOffers[0].quantity).toBe(2);
  });

  it("n'invente ni prix, ni stock, ni coût quand le fichier ne les donne pas", async () => {
    const csv = [headers.join(";"), exportRow({ "Prix Vente (FCFA)": "", "Prix Revient (FCFA)": "", "Stock Disponible": "", Description: "", Images: "", Variantes: "", Offres: "" })].join("\n");
    const report = await run(csv);
    const p: any = report.importedProducts[0];
    expect(p.salePrice).not.toBe(15000);
    expect(p.salePrice).toBe(0);
    expect(p.costPrice).toBe(0);
    expect(p.stock).toBe(0);
    expect(p.description).not.toContain("Article importé par CSV");
    expect(p.status).toBe("draft");
  });
});
