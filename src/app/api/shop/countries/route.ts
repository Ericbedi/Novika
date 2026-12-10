import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";
import { ALL_54_AFRICAN_COUNTRIES, getCountriesInSameCurrencyZone, getCountryByCode } from "@/config/countries";

export const dynamic = "force-dynamic";

const VALID = new Set(ALL_54_AFRICAN_COUNTRIES.map((c) => c.code));

/** Pays de livraison activés, enregistrés en base pour cette boutique uniquement. */
export async function GET(req: NextRequest) {
  const store = req.nextUrl.searchParams.get("store") || req.nextUrl.searchParams.get("shopId") || "";
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  const { data } = await (a.supabase as any).rpc("shop_brand_public", { p_slug: store });
  const saved = data?.brand?.shippingCountries;
  let enabled: string[] = Array.isArray(saved) && saved.length ? saved.filter((c: string) => VALID.has(c)) : [];
  if (enabled.length === 0) {
    // Par défaut : tous les pays qui utilisent la même monnaie que la boutique
    const { data: shop } = await (a.supabase as any).from("shops").select("country_code, currency").eq("slug", store).maybeSingle();
    const currency = shop?.currency || getCountryByCode(shop?.country_code)?.currency;
    enabled = getCountriesInSameCurrencyZone(currency).map((c) => c.code);
    if (enabled.length === 0 && shop?.country_code) enabled = [shop.country_code];
  }
  return NextResponse.json({ success: true, enabled, countries: ALL_54_AFRICAN_COUNTRIES.map((c) => ({ ...c, enabled: enabled.includes(c.code) })) });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const store = String(body.store || body.shopId || "");
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  if (!["owner", "admin"].includes(a.role)) {
    return NextResponse.json({ success: false, error: "Seul l'administrateur peut modifier les pays." }, { status: 403 });
  }
  const list: string[] = Array.isArray(body.enabled) ? body.enabled.map((c: unknown) => String(c).toUpperCase()).filter((c: string) => VALID.has(c)) : [];
  if (list.length === 0) return NextResponse.json({ success: false, error: "Au moins un pays doit rester activé." }, { status: 400 });
  const { data } = await (a.supabase as any).rpc("shop_set_brand_server", {
    p_secret: a.secret,
    p_slug: store,
    p_brand: { shippingCountries: Array.from(new Set(list)) },
  });
  if (!data?.success) return NextResponse.json({ success: false, error: "Enregistrement impossible." }, { status: 500 });
  // La vitrine affiche la liste du formulaire de commande en priorité : on la met à jour avec les mêmes pays
  const { data: current } = await (a.supabase as any).rpc("shop_brand_public", { p_slug: store });
  const formConfig = current?.brand?.formConfig;
  if (formConfig && typeof formConfig === "object") {
    const { data: synced } = await (a.supabase as any).rpc("shop_set_brand_server", {
      p_secret: a.secret,
      p_slug: store,
      p_brand: { formConfig: { ...formConfig, countries: Array.from(new Set(list)) } },
    });
    if (!synced?.success) return NextResponse.json({ success: false, error: "Pays enregistrés, mais le formulaire de commande n'a pas pu être mis à jour." }, { status: 500 });
  }
  return NextResponse.json({ success: true, enabled: list });
}
