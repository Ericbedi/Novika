import { describe, it, expect } from "vitest";
import { makeTr, normalizeLang } from "./storefront-i18n";

describe("storefront-i18n", () => {
  it("garde le français tel quel", () => {
    expect(makeTr("fr")("Code promo")).toBe("Code promo");
  });
  it("traduit en anglais et retombe sur le français si le texte est inconnu", () => {
    const en = makeTr("en");
    expect(en("Code promo")).toBe("Promo code");
    expect(en("Texte saisi par le vendeur")).toBe("Texte saisi par le vendeur");
  });
  it("ne reconnaît que fr et en", () => {
    expect(normalizeLang("en")).toBe("en");
    expect(normalizeLang("es")).toBe("fr");
    expect(normalizeLang(undefined)).toBe("fr");
  });
});
