/**
 * Thèmes de la vitrine, à la manière d'une bibliothèque Shopify.
 * Un thème règle les surfaces, les bordures, l'encre, les rayons et les accents.
 * La couleur de la boutique reste celle des boutons (elle ne change pas avec le thème).
 */
export interface StoreTheme {
  id: string;
  name: string;
  description: string;
  /** Aperçu dans la bibliothèque. */
  preview: { bg: string; accent: string; ink: string };
  vars: Record<string, string>;
  /** Fond de la vitrine, sauf si la boutique a choisi sa propre couleur de fond. */
  background?: string;
  /** Police des titres, sauf si la boutique a choisi la sienne. */
  headingFont?: string;
}

export const STORE_THEMES: StoreTheme[] = [
  {
    id: "minimal",
    name: "Minimal",
    description: "Blanc, noir et bordures fines. Sobre et net.",
    preview: { bg: "#FFFFFF", accent: "#FFB8D2", ink: "#0A0A0A" },
    vars: {
      "--sf-theme-bg": "#FFFFFF",
      "--sf-soft": "#F3F3F1",
      "--sf-soft2": "#FAFAF9",
      "--sf-line": "#E4E4E0",
      "--sf-ink": "#0A0A0A",
      "--sf-radius": "16px",
      "--sf-accent": "#FFB8D2",
    },
  },
  {
    id: "pastel",
    name: "Pastel",
    description: "Roses et lavandes doux, cartes arrondies.",
    preview: { bg: "#FFF8FB", accent: "#C9B8FF", ink: "#1F1B24" },
    vars: {
      "--sf-theme-bg": "#FFF8FB",
      "--sf-soft": "#FFEAF3",
      "--sf-soft2": "#FFF5F9",
      "--sf-line": "#F3C9DD",
      "--sf-ink": "#1F1B24",
      "--sf-radius": "22px",
      "--sf-accent": "#C9B8FF",
    },
  },
  {
    id: "chaleureux",
    name: "Chaleureux",
    description: "Crème et tons chauds, pour une boutique artisanale.",
    preview: { bg: "#FFFDF9", accent: "#FFD23F", ink: "#2B1D12" },
    vars: {
      "--sf-theme-bg": "#FFFDF9",
      "--sf-soft": "#FBF3E8",
      "--sf-soft2": "#FFF9F2",
      "--sf-line": "#EADCCB",
      "--sf-ink": "#2B1D12",
      "--sf-radius": "14px",
      "--sf-accent": "#FFD23F",
    },
  },
  {
    id: "frais",
    name: "Frais",
    description: "Menthe et blanc, pour une image légère et moderne.",
    preview: { bg: "#FFFFFF", accent: "#7EE0B6", ink: "#0B1F17" },
    vars: {
      "--sf-theme-bg": "#FFFFFF",
      "--sf-soft": "#EAF8F2",
      "--sf-soft2": "#F5FCF9",
      "--sf-line": "#C9EBDC",
      "--sf-ink": "#0B1F17",
      "--sf-radius": "18px",
      "--sf-accent": "#7EE0B6",
    },
  },
  {
    id: "galerie",
    name: "Galerie",
    description: "Fond crème, titres en serif, bordures nettes. Une vitrine de mode classique.",
    preview: { bg: "#FBF8F3", accent: "#D9CBB4", ink: "#1A1714" },
    background: "#FBF8F3",
    headingFont: "Playfair Display",
    vars: {
      "--sf-theme-bg": "#FBF8F3",
      "--sf-soft": "#F2EDE4",
      "--sf-soft2": "#F9F6F0",
      "--sf-line": "#D9CFC0",
      "--sf-ink": "#1A1714",
      "--sf-radius": "0px",
      "--sf-accent": "#D9CBB4",
    },
  },
];

export function getStoreTheme(id?: string | null): StoreTheme {
  return STORE_THEMES.find((t) => t.id === id) || STORE_THEMES[0];
}

/** Variables CSS d'un thème, appliquées sur la racine de la vitrine. */
export function storeThemeVars(id?: string | null): Record<string, string> {
  return getStoreTheme(id).vars;
}
