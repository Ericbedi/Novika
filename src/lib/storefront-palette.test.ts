import { describe, it, expect } from "vitest";
import { readableOn, storefrontPaletteVars } from "./storefront-palette";

describe("storefront-palette", () => {
  it("texte lisible selon la couleur", () => {
    expect(readableOn("#0B4A14")).toBe("#FFFFFF");
    expect(readableOn("#FDE68A")).toBe("#111111");
  });
  it("aucune variable sans couleur valide", () => {
    expect(storefrontPaletteVars(undefined)).toEqual({});
    expect(storefrontPaletteVars("rouge")).toEqual({});
  });
  it("variables dérivées d'une couleur valide", () => {
    const v = storefrontPaletteVars("#1E3A8A");
    expect(v["--sf-primary"]).toBe("#1E3A8A");
    expect(v["--sf-soft"]).toContain("#1E3A8A");
  });
});
