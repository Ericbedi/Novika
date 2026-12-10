/** Slug d'URL propre : minuscules, sans accents ni symboles (™, ®, –, emoji…), tirets simples, 80 caractères max. */
export function cleanSlug(input: string, fallback = "produit"): string {
  const s = String(input || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return s || fallback;
}

/** Décode un identifiant d'URL (même encodé deux fois) sans jamais lever d'erreur. */
export function safeDecode(v: string): string {
  let out = String(v || "");
  for (let i = 0; i < 2; i++) {
    try {
      const d = decodeURIComponent(out);
      if (d === out) break;
      out = d;
    } catch {
      break;
    }
  }
  return out;
}

/** Slug court pour une URL partageable : 4 à 5 mots, 40 caractères max, coupé entre deux mots. */
export function shortSlug(input: string, fallback = "produit"): string {
  const full = cleanSlug(input, fallback);
  if (full.length <= 40) return full;
  const cut = full.slice(0, 40);
  const i = cut.lastIndexOf("-");
  return (i > 8 ? cut.slice(0, i) : cut).replace(/-+$/g, "");
}

/**
 * Slug d'un produit au format « titre-boutique » (ex. detecteur-de-cameras-mbote-store).
 * Un slug provisoire (« nouveau-produit… ») ou absent est remplacé ; un slug déjà choisi est gardé.
 */
export function productSlugWithShop(slug: string | undefined | null, title: string, shopSlug: string): string {
  const current = String(slug || "").trim();
  if (current && !/^nouveau-produit/.test(current)) return current;
  const base = shortSlug(String(title || ""), "");
  if (!base || !shopSlug) return current;
  return `${base}-${shopSlug}`;
}

/**
 * Slug d'une copie : toujours « titre-boutique d'arrivée ».
 * Le slug de la boutique d'origine n'est jamais repris, car il peut porter le nom d'autres boutiques.
 */
export function copySlugForShop(title: string, shopSlug: string): string {
  const base = shortSlug(String(title || ""), "");
  if (!base || !shopSlug) return "";
  return `${base}-${shopSlug}`;
}
