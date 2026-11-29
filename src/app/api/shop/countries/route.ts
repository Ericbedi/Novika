import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";
import { ALL_54_AFRICAN_COUNTRIES } from "@/config/countries";
import { syncShopConfig } from "@/server/shop-sync";

export const dynamic = "force-dynamic";

const DEFAULT_ENABLED = ["TG", "CI", "BJ", "SN", "BF", "ML", "CM"];
const VALID = new Set(ALL_54_AFRICAN_COUNTRIES.map((c) => c.code));

/** Pays de livraison activés (enregistrés en base, communs à toutes les boutiques du propriétaire). */
export async function GET(req: NextRequest) {
  const store = req.nextUrl.searchParams.get("store") || req.nextUrl.searchParams.get("shopId") || "";
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  const { data } = await (a.supabase as any).rpc("shop_brand_public", { p_slug: store });
  const saved = data?.brand?.shippingCountries;
  const enabled = Array.isArray(saved) && saved.length ? saved.filter((c: string) => VALID.has(c)) : DEFAULT_ENABLED;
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
  await syncShopConfig(a.supabase, store);
  return NextResponse.json({ success: true, enabled: list });
}
