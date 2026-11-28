/**
 * Palette de la vitrine dérivée d'UNE couleur principale choisie par le propriétaire.
 * Les variables CSS (--sf-*) sont lues partout : bannière, boutons, formulaire, variantes…
 * Sans couleur choisie, aucune variable n'est posée et l'apparence par défaut est conservée.
 */
const HEX = /^#[0-9a-fA-F]{6}$/;

export function readableOn(hex: string): string {
  if (!HEX.test(hex)) return "#FFFFFF";
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return L > 0.45 ? "#111111" : "#FFFFFF";
}

export function storefrontPaletteVars(primary?: string | null): Record<string, string> {
  if (!primary || !HEX.test(primary)) return {};
  return {
    "--sf-primary": primary,
    "--sf-on-primary": readableOn(primary),
    "--sf-soft": `color-mix(in srgb, ${primary} 12%, #ffffff)`,
    "--sf-soft2": `color-mix(in srgb, ${primary} 6%, #ffffff)`,
    "--sf-line": `color-mix(in srgb, ${primary} 35%, #ffffff)`,
    "--sf-ink": `color-mix(in srgb, ${primary} 35%, #000000)`,
  };
}

/** Couleurs proposées aux propriétaires (choix libre possible en plus). */
export const SUGGESTED_PRIMARIES: { name: string; hex: string }[] = [
  { name: "Vert forêt", hex: "#0B4A14" },
  { name: "Émeraude", hex: "#047857" },
  { name: "Bleu nuit", hex: "#1E3A8A" },
  { name: "Bleu océan", hex: "#0369A1" },
  { name: "Violet prune", hex: "#6B21A8" },
  { name: "Rose framboise", hex: "#BE185D" },
  { name: "Rouge brique", hex: "#B91C1C" },
  { name: "Orange terre", hex: "#C2410C" },
  { name: "Ambre doré", hex: "#B45309" },
  { name: "Brun chocolat", hex: "#5B3A29" },
  { name: "Ardoise", hex: "#334155" },
  { name: "Noir", hex: "#111111" },
];
