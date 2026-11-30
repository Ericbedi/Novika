import { describe, expect, it } from "vitest";
import { classifyVisitSource, normalizeVisitPath, sourceLabel } from "./visit-source";

describe("classifyVisitSource", () => {
  it("renvoie direct sans référent", () => {
    expect(classifyVisitSource("", "")).toBe("direct");
    expect(classifyVisitSource(null, undefined)).toBe("direct");
  });
  it("reconnaît les réseaux connus", () => {
    expect(classifyVisitSource("https://l.facebook.com/l.php?u=x", "")).toBe("facebook");
    expect(classifyVisitSource("https://www.instagram.com/", "")).toBe("instagram");
    expect(classifyVisitSource("https://www.google.com/search?q=a", "")).toBe("google");
    expect(classifyVisitSource("https://www.google.co.uk/", "")).toBe("google");
    expect(classifyVisitSource("https://wa.me/228", "")).toBe("whatsapp");
  });
  it("utm_source est prioritaire et normalisé", () => {
    expect(classifyVisitSource("https://google.com", "fb")).toBe("facebook");
    expect(classifyVisitSource("", "newsletter")).toBe("newsletter");
  });
  it("refuse un utm_source douteux", () => {
    expect(classifyVisitSource("", "<script>")).toBe("direct");
  });
  it("ignore le référent interne", () => {
    expect(classifyVisitSource("https://boutique.exemple.com/produits/a", "", "boutique.exemple.com")).toBe("direct");
  });
  it("garde le domaine pour un site inconnu", () => {
    expect(classifyVisitSource("https://blog.exemple.org/article", "")).toBe("blog.exemple.org");
  });
});

describe("normalizeVisitPath", () => {
  it("retire paramètres et slash final", () => {
    expect(normalizeVisitPath("/produits/bague/?utm=1#x")).toBe("/produits/bague");
    expect(normalizeVisitPath("/")).toBe("/");
  });
  it("refuse les chemins invalides", () => {
    expect(normalizeVisitPath("produits")).toBeNull();
    expect(normalizeVisitPath("/a b")).toBeNull();
    expect(normalizeVisitPath("/" + "a".repeat(130))).toBeNull();
  });
});

describe("sourceLabel", () => {
  it("donne un libellé lisible", () => {
    expect(sourceLabel("direct")).toBe("Lien direct");
    expect(sourceLabel("blog.exemple.org")).toBe("blog.exemple.org");
  });
});
