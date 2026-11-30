import { describe, expect, it } from "vitest";
import { csvCell } from "./csv";

describe("csvCell", () => {
  it("double les guillemets et entoure la valeur", () => {
    expect(csvCell('Awa "la grande"')).toBe('"Awa ""la grande"""');
  });
  it("neutralise les formules lues par Excel et Google Sheets", () => {
    expect(csvCell("=HYPERLINK(\"http://x\")")).toBe('"\'=HYPERLINK(""http://x"")"');
    expect(csvCell("+cmd|' /C calc'!A0")).toBe('"\'+cmd|\' /C calc\'!A0"');
    expect(csvCell("@cmd")).toBe('"\'@cmd"');
  });
  it("laisse les numéros de téléphone, les nombres négatifs et les vides intacts", () => {
    expect(csvCell("+228 90 12 34 56")).toBe('"+228 90 12 34 56"');
    expect(csvCell(-1500)).toBe('"-1500"');
    expect(csvCell(null)).toBe('""');
  });
});
