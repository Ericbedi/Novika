import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";
import { riderIdsForMember } from "@/server/auth/rider-scope";

export const dynamic = "force-dynamic";

const DIRECTION = ["owner", "admin", "manager"];
const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Stock détenu par chaque livreur.
 * - direction : tout (produits, entrepôt, livreurs, mouvements)
 * - agence : ses livreurs seulement
 * - livreur : son propre stock seulement
 */
export async function GET(req: NextRequest) {
  const store = req.nextUrl.searchParams.get("store") || "";
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  const sb = a.supabase as any;
  let riderIds: string[] | null = null;
  if (a.role === "agency") {
    const { data } = await sb.rpc("riders_list_server", { p_secret: a.secret, p_slug: store });
    riderIds = (data?.riders || []).filter((r: any) => r.agency_email === a.email.toLowerCase()).map((r: any) => String(r.id));
  } else if (a.role === "rider" || a.role === "courier") {
    const { teamRpc } = await import("@/server/auth/team-store");
    const m = await teamRpc("team_login_get_server", { p_email: a.email });
    riderIds = [...(await riderIdsForMember(sb, a.secret, store, { email: a.email, name: m?.name, phone: m?.phone }))];
  } else if (!DIRECTION.includes(a.role)) {
    return NextResponse.json({ success: false, error: "Accès non autorisé." }, { status: 403 });
  }
  const { data, error } = await sb.rpc("rider_stock_list_server", { p_secret: a.secret, p_slug: store, p_riders: riderIds });
  if (error || !data?.success) return NextResponse.json({ success: false, error: "Lecture impossible." }, { status: 500 });
  return NextResponse.json({
    success: true,
    products: DIRECTION.includes(a.role) ? data.products : [],
    stock: data.stock,
    movements: data.movements,
  });
}

/** Attribue du stock à un livreur, le retire (retour entrepôt) ou le corrige. Direction uniquement. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const a = await authorizeShop(req, body.store || "");
  if (!a.ok) return a.res;
  if (!DIRECTION.includes(a.role)) return NextResponse.json({ success: false, error: "Action réservée à la direction." }, { status: 403 });
  if (!UUID.test(String(body.riderId || "")) || !UUID.test(String(body.productId || ""))) {
    return NextResponse.json({ success: false, error: "Livreur ou produit invalide." }, { status: 400 });
  }
  const qty = Math.round(Number(body.qty));
  if (!Number.isFinite(qty) || qty < 0) return NextResponse.json({ success: false, error: "Quantité invalide." }, { status: 400 });
  const { data, error } = await (a.supabase as any).rpc("rider_stock_move_server", {
    p_secret: a.secret,
    p_slug: body.store,
    p_rider: body.riderId,
    p_product: body.productId,
    p_mode: body.mode,
    p_qty: qty,
    p_note: body.note || null,
    p_author: a.email,
  });
  if (error || !data?.success) return NextResponse.json({ success: false, error: data?.error || "Opération impossible." }, { status: error ? 500 : 422 });
  return NextResponse.json({ success: true, qty: data.qty });
}
