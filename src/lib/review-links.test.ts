import { describe, expect, it } from "vitest";
import { reviewRequestMessage, REVIEW_MAX_PHOTOS, REVIEW_MAX_BYTES } from "./review-links";

describe("reviewRequestMessage", () => {
  it("inclut le prénom, le produit et le lien", () => {
    const m = reviewRequestMessage("Awa", "Magnésium", "https://x/avis/abc");
    expect(m.startsWith("Bonjour Awa")).toBe(true);
    expect(m).toContain("Magnésium");
    expect(m.endsWith("https://x/avis/abc")).toBe(true);
  });
  it("reste poli sans prénom", () => {
    expect(reviewRequestMessage("", "Produit", "https://x").startsWith("Bonjour,")).toBe(true);
  });
  it("garde les limites d'envoi", () => {
    expect(REVIEW_MAX_PHOTOS).toBe(3);
    expect(REVIEW_MAX_BYTES).toBe(8 * 1024 * 1024);
  });
});
