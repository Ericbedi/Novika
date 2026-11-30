import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";

export const dynamic = "force-dynamic";

const MAX_RANGE_MS = 400 * 24 * 3600 * 1000;

function parseRange(from: string | null, to: string | null): { from: string; to: string } | null {
  if (!from || !to) return null;
  const a = new Date(from).getTime();
  const b = new Date(to).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a || b - a > MAX_RANGE_MS) return null;
  return { from: new Date(a).toISOString(), to: new Date(b).toISOString() };
}

/**
 * Visiteurs d'une période et de la période d'avant : total, entonnoir, courbe, sources, pays, pages vues.
 * GET ?store=<slug>&from=<ISO>&to=<ISO>&prevFrom=<ISO>&prevTo=<ISO>&offset=<minutes>
 * Réservé à la direction de la boutique.
 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const store = String(sp.get("store") || "").replace(/[^a-z0-9-]/gi, "").slice(0, 60);
  const access = await authorizeShop(req, store);
  if (!access.ok) return access.res;
  if (!["owner", "admin", "manager"].includes(access.role)) {
    return NextResponse.json({ success: false, error: "Accès réservé à la direction." }, { status: 403 });
  }
  const cur = parseRange(sp.get("from"), sp.get("to"));
  const prev = parseRange(sp.get("prevFrom"), sp.get("prevTo"));
  if (!cur) return NextResponse.json({ success: false, error: "Période invalide." }, { status: 400 });
  const offset = Math.max(-840, Math.min(840, parseInt(sp.get("offset") || "0", 10) || 0));

  const supabase = access.supabase as any;
  const call = async (r: { from: string; to: string }) => {
    const { data, error } = await supabase.rpc("visitor_overview_server", {
      p_secret: access.secret, p_slug: store, p_from: r.from, p_to: r.to, p_offset_min: offset,
    });
    return !error && data?.success ? data : null;
  };
  const [current, previous] = await Promise.all([call(cur), prev ? call(prev) : Promise.resolve(null)]);
  if (!current) return NextResponse.json({ success: false, error: "Statistiques indisponibles." }, { status: 502 });
  return NextResponse.json({ success: true, current, previous });
}
