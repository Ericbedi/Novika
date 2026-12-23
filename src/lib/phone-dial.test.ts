import { describe, expect, it } from "vitest";
import { cleanLocalPhone, fixDoubledDial, stripTypedDial } from "./phone-dial";

describe("stripTypedDial", () => {
  it("retire l'indicatif retapé (Guinée)", () => {
    expect(stripTypedDial("224612936062", "+224")).toBe("612936062");
    expect(stripTypedDial("+224 612 93 60 62", "+224")).toBe("612936062");
  });
  it("garde la saisie telle quelle tant qu'il n'y a rien à retirer", () => {
    expect(stripTypedDial("90 12 34 56", "+228")).toBe("90 12 34 56");
    expect(stripTypedDial("224", "+224")).toBe("224");
  });
  it("retire l'indicatif précédé de 00", () => {
    expect(stripTypedDial("00242069356565", "+242")).toBe("069356565");
    expect(stripTypedDial("242 00 242 069356565", "+242")).toBe("069356565");
  });
  it("retire les doublons répétés dans le champ", () => {
    expect(stripTypedDial("228228 90 12 34 56", "+228")).toBe("90123456");
  });
});

describe("fixDoubledDial", () => {
  it("garde un seul indicatif", () => {
    expect(fixDoubledDial("+224224612936062", "+224")).toBe("+224612936062");
    expect(fixDoubledDial("+22822890206192", "+228")).toBe("+22890206192");
  });
  it("garde un seul indicatif quand 00 sépare les deux", () => {
    expect(fixDoubledDial("+24200242069356565", "+242")).toBe("+242069356565");
  });
  it("laisse un numéro correct intact", () => {
    expect(fixDoubledDial("+224612936062", "+224")).toBe("+224612936062");
  });
  it("sans indicatif connu, ne change rien", () => {
    expect(fixDoubledDial("+224224612936062", null)).toBe("+224224612936062");
  });
});

describe("cleanLocalPhone", () => {
  it("limite le numéro au nombre de chiffres du pays", () => {
    expect(cleanLocalPhone("90123456789", "+228")).toBe("90123456");
    expect(cleanLocalPhone("0612345678901", "+224")).toBe("061234567");
  });
  it("garde la saisie quand elle respecte la limite", () => {
    expect(cleanLocalPhone("90 12 34 56", "+228")).toBe("90 12 34 56");
  });
  it("retire l'indicatif puis limite", () => {
    expect(cleanLocalPhone("228 90123456789", "+228")).toBe("90123456");
  });
});
