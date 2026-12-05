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
    "--sf-soft": "#F3F3F1",
    "--sf-soft2": "#FAFAF9",
    "--sf-line": "#E4E4E0",
    "--sf-ink": "#0A0A0A",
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
  { name: "Indigo", hex: "#4338CA" },
  { name: "Cobalt", hex: "#1D4ED8" },
  { name: "Bleu ciel", hex: "#0284C7" },
  { name: "Turquoise", hex: "#0F766E" },
  { name: "Fuchsia", hex: "#A21CAF" },
  { name: "Bordeaux", hex: "#7F1D1D" },
  { name: "Corail", hex: "#E0654A" },
  { name: "Moutarde", hex: "#A16207" },
  { name: "Caramel", hex: "#92400E" },
  { name: "Vert olive", hex: "#4D5B2E" },
  { name: "Vert pomme", hex: "#4D7C0F" },
  { name: "Anthracite", hex: "#374151" },
];
