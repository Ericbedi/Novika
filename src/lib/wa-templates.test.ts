import { describe, it, expect } from "vitest";
import { renderWaTemplate, resolveWaTemplates, sanitizeWaTemplates, templateKeyForStatus, DEFAULT_WA_TEMPLATES } from "./wa-templates";

const vars = { nom: "Awa", commande: "ORD-1", produit: "Baume", montant: "5 000 F CFA", ville: "Lomé", lien: "https://x.test/suivi/abc" };

describe("modèles WhatsApp", () => {
  it("remplace les variables", () => {
    expect(renderWaTemplate("Bonjour {nom}, {commande} à {ville}", vars)).toBe("Bonjour Awa, ORD-1 à Lomé");
  });
  it("retire proprement une variable vide", () => {
    const out = renderWaTemplate(DEFAULT_WA_TEMPLATES.shipped, { ...vars, lien: "" });
    expect(out).not.toContain("{");
    expect(out).not.toMatch(/:\s*$/);
    expect(out).toContain("ORD-1");
  });
  it("revient au défaut quand le modèle est vide ou invalide", () => {
    expect(resolveWaTemplates({ confirm: "  ", shipped: 5 }).confirm).toBe(DEFAULT_WA_TEMPLATES.confirm);
    expect(resolveWaTemplates({ followup: "Relance {nom}" }).followup).toBe("Relance {nom}");
    expect(resolveWaTemplates(null).shipped).toBe(DEFAULT_WA_TEMPLATES.shipped);
  });
  it("choisit le modèle selon le statut", () => {
    expect(templateKeyForStatus("shipped")).toBe("shipped");
    expect(templateKeyForStatus("no_answer")).toBe("followup");
    expect(templateKeyForStatus("pending")).toBe("confirm");
  });
  it("nettoie ce que le serveur reçoit", () => {
    expect(sanitizeWaTemplates({ confirm: "a".repeat(900), evil: "x" })).toEqual({ confirm: "a".repeat(600) });
    expect(sanitizeWaTemplates("x")).toBeNull();
  });
});
