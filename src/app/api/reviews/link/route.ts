import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";

export const dynamic = "force-dynamic";

/** Crée (ou retrouve) le lien d'avis d'une commande livrée. Réservé à la direction et aux gérants. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const a = await authorizeShop(req, body.store || "");
  if (!a.ok) return a.res;
  const orderNumber = String(body.orderNumber || "").slice(0, 60);
  if (!orderNumber) return NextResponse.json({ success: false, error: "Commande manquante." }, { status: 400 });
  const { data, error } = await (a.supabase as any).rpc("review_link_create_server", { p_secret: a.secret, p_slug: body.store, p_order_number: orderNumber });
  if (error || !data?.success) return NextResponse.json({ success: false, error: data?.error || "Lien impossible." }, { status: error ? 500 : 422 });
  return NextResponse.json({ success: true, url: `${req.nextUrl.origin}/avis/${data.token}` });
}
