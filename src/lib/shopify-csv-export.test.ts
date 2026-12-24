import { describe, expect, it } from "vitest";
import { buildShopifyProductsCsv, SHOPIFY_PRODUCT_HEADERS } from "./shopify-csv-export";
import { detectCsvFormat } from "./shopify-csv-mapper";

describe("buildShopifyProductsCsv", () => {
  const csv = buildShopifyProductsCsv(
    [{ id: "p1", slug: "montre-1", name: "Montre, édition \"or\"", salePrice: 15000, costPrice: 8000, availableStock: 4, productStatus: "active", images: ["https://cdn.example.com/a.jpg"], tags: ["homme", "sport"] }],
    { includeCost: false }
  );

  it("commence par les en-têtes Shopify (Handle, Title) et est reconnu à l'import", () => {
    const lines = csv.replace(/^\uFEFF/, "").split("\r\n");
    expect(lines[0]).toBe(SHOPIFY_PRODUCT_HEADERS.join(","));
    expect(detectCsvFormat(lines[0].split(","))).toBe("shopify");
  });

  it("met une ligne par produit avec prix, stock et image", () => {
    const lines = csv.replace(/^\uFEFF/, "").split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("montre-1");
    expect(lines[1]).toContain('"Montre, édition ""or"""');
    expect(lines[1]).toContain("15000");
    expect(lines[1]).toContain("https://cdn.example.com/a.jpg");
    expect(lines[1]).not.toContain("8000");
  });
});
