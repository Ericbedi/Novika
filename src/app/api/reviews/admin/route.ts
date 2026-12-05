import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";

export const dynamic = "force-dynamic";

/** Liste des avis de la boutique (en attente, approuvés, refusés). Réservé à la direction et aux gérants. */
export async function GET(req: NextRequest) {
  const store = req.nextUrl.searchParams.get("store") || "";
  const status = req.nextUrl.searchParams.get("status") || "pending";
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  const { data, error } = await (a.supabase as any).rpc("reviews_list_server", { p_secret: a.secret, p_slug: store, p_status: status });
  if (error || !data?.success) return NextResponse.json({ success: false, error: "Chargement impossible." }, { status: 500 });
  return NextResponse.json({ success: true, reviews: data.reviews });
}

/** Approuver (crée le code promo de 15 %) ou refuser un avis. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const a = await authorizeShop(req, body.store || "");
  if (!a.ok) return a.res;
  const action = body.action === "approve" ? "approve" : "reject";
  if (!/^[0-9a-f-]{36}$/i.test(String(body.id || ""))) return NextResponse.json({ success: false, error: "Avis invalide." }, { status: 400 });
  const { data, error } = await (a.supabase as any).rpc("review_decide_server", { p_secret: a.secret, p_slug: body.store, p_id: body.id, p_action: action });
  if (error || !data?.success) return NextResponse.json({ success: false, error: data?.error || "Action impossible." }, { status: error ? 500 : 422 });
  return NextResponse.json({ success: true, status: data.status, promoCode: data.promo_code || null });
}
