import { describe, it, expect } from "vitest";
import { normalizeWhatsAppNumber } from "./whatsapp-number";

describe("normalizeWhatsAppNumber", () => {
  it("garde un numéro international", () => expect(normalizeWhatsAppNumber("+228 90 12 34 56", "+228")).toBe("22890123456"));
  it("ajoute l'indicatif et retire le 0", () => expect(normalizeWhatsAppNumber("07 01 02 03 04", "+225")).toBe("225701020304"));
  it("n'ajoute pas l'indicatif deux fois", () => expect(normalizeWhatsAppNumber("22890123456", "+228")).toBe("22890123456"));
  it("gère le préfixe 00", () => expect(normalizeWhatsAppNumber("0022990123456", "+228")).toBe("22990123456"));
  it("refuse un numéro vide ou trop court", () => {
    expect(normalizeWhatsAppNumber("", "+228")).toBeNull();
    expect(normalizeWhatsAppNumber("123", "")).toBeNull();
  });
});
