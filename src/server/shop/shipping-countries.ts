import { ALL_54_AFRICAN_COUNTRIES, getCountriesInSameCurrencyZone, getCountryByCode } from "@/config/countries";

const VALID = new Set(ALL_54_AFRICAN_COUNTRIES.map((c) => c.code));

/**
 * Pays où la boutique livre (même règle que la liste du formulaire) :
 * les pays choisis par le vendeur, sinon ceux de la même zone monétaire que la boutique.
 */
export async function getEnabledShippingCountries(supabase: any, slug: string): Promise<string[]> {
  try {
    const { data } = await supabase.rpc("shop_brand_public", { p_slug: slug });
    const saved = data?.brand?.shippingCountries;
    const enabled: string[] = Array.isArray(saved) && saved.length ? saved.filter((c: string) => VALID.has(c)) : [];
    if (enabled.length) return enabled;
    const { data: shop } = await supabase.from("shops").select("country_code, currency").eq("slug", slug).maybeSingle();
    const currency = shop?.currency || getCountryByCode(shop?.country_code)?.currency;
    const zone = getCountriesInSameCurrencyZone(currency).map((c) => c.code);
    if (zone.length) return zone;
    return shop?.country_code ? [shop.country_code] : [];
  } catch {
    return [];
  }
}
