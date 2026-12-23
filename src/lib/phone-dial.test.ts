import { describe, expect, it } from "vitest";
import { fixDoubledDial, stripTypedDial } from "./phone-dial";

describe("stripTypedDial", () => {
  it("retire l'indicatif retapé (Guinée)", () => {
    expect(stripTypedDial("224612936062", "+224")).toBe("612936062");
    expect(stripTypedDial("+224 612 93 60 62", "+224")).toBe("612936062");
  });
  it("garde la saisie telle quelle tant qu'il n'y a rien à retirer", () => {
    expect(stripTypedDial("90 12 34 56", "+228")).toBe("90 12 34 56");
    expect(stripTypedDial("224", "+224")).toBe("224");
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
  it("laisse un numéro correct intact", () => {
    expect(fixDoubledDial("+224612936062", "+224")).toBe("+224612936062");
  });
  it("sans indicatif connu, ne change rien", () => {
    expect(fixDoubledDial("+224224612936062", null)).toBe("+224224612936062");
  });
});
