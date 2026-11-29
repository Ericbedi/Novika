import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const HEX = /^#[0-9a-fA-F]{6}$/;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function readable(hex: string) {
  const h = hex.slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return (r * 299 + g * 587 + b * 114) / 1000 > 160 ? "#111111" : "#FFFFFF";
}

/**
 * Icône d'onglet (favicon) propre à chaque boutique :
 * son logo s'il en a un, sinon la première lettre de son nom sur sa couleur principale.
 */
export async function GET(req: NextRequest) {
  const slug = (req.nextUrl.searchParams.get("store") || "").replace(/[^a-z0-9-]/gi, "").slice(0, 60);
  let name = slug;
  let color = "#111111";
  let logo: string | undefined;
  try {
    const supabase = await createClient();
    const [{ data: shop }, home, brand] = await Promise.all([
      (supabase as any).from("shops").select("name").eq("slug", slug).maybeSingle(),
      (supabase as any).rpc("shop_home_public", { p_slug: slug }),
      (supabase as any).rpc("shop_brand_public", { p_slug: slug }),
    ]);
    if (shop?.name) name = shop.name;
    const h = home?.data || {};
    const b = brand?.data?.brand || {};
    const c = h?.colors?.primary || b?.color;
    if (typeof c === "string" && HEX.test(c)) color = c;
    const l = h?.header?.logoUrl;
    if (typeof l === "string" && /^https:\/\//.test(l)) logo = l;
  } catch {
    /* lettre par défaut */
  }
  const cacheHeaders = { "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400" };
  if (logo) return NextResponse.redirect(logo, { status: 302, headers: cacheHeaders });

  const letter = esc((name.trim().match(/[\p{L}\p{N}]/u)?.[0] || "B").toUpperCase());
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${color}"/><text x="32" y="44" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="38" font-weight="700" fill="${readable(color)}">${letter}</text></svg>`;
  return new NextResponse(svg, { headers: { "Content-Type": "image/svg+xml", ...cacheHeaders } });
}
