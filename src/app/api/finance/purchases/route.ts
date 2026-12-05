import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";
import { getAccountingStart } from "@/server/finance/accounting-start";

export const dynamic = "force-dynamic";

const ALLOWED = ["owner", "admin", "manager"];
const UUID = /^[0-9a-f-]{36}$/i;

/** Lots d'achat : chaque achat de stock (quantité, prix unitaire, transport). Réservé à la direction. */
export async function GET(req: NextRequest) {
  const store = req.nextUrl.searchParams.get("store") || "";
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  if (!ALLOWED.includes(a.role)) return NextResponse.json({ success: false, error: "Accès réservé à la direction." }, { status: 403 });
  const { data, error } = await (a.supabase as any).rpc("purchase_list_server", { p_secret: a.secret, p_slug: store });
  if (error || !data?.success) return NextResponse.json({ success: false, error: "Lecture impossible." }, { status: 500 });
  const start = await getAccountingStart(store);
  const lots = (data.lots || []).filter((l: any) => !start || String(l.purchased_on || "") >= start);
  return NextResponse.json({ success: true, lots });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const a = await authorizeShop(req, body.store || "");
  if (!a.ok) return a.res;
  if (!ALLOWED.includes(a.role)) return NextResponse.json({ success: false, error: "Accès réservé à la direction." }, { status: 403 });
  const x = body.lot || {};
  const quantity = Math.round(Number(x.quantity) || 0);
  const unitCost = Math.round(Number(x.unit_cost) || 0);
  if (quantity < 1) return NextResponse.json({ success: false, error: "La quantité doit être d'au moins 1." }, { status: 422 });
  if (unitCost < 0) return NextResponse.json({ success: false, error: "Le prix d'achat ne peut pas être négatif." }, { status: 422 });
  const { data, error } = await (a.supabase as any).rpc("purchase_add_server", {
    p_secret: a.secret,
    p_slug: body.store,
    p_lot: {
      product_id: x.product_id,
      purchased_on: x.purchased_on || null,
      quantity,
      unit_cost: unitCost,
      shipping_cost: Math.round(Number(x.shipping_cost) || 0),
      note: x.note || null,
    },
  });
  if (error || !data?.success) return NextResponse.json({ success: false, error: data?.error || "Enregistrement impossible." }, { status: error ? 500 : 422 });
  return NextResponse.json({ success: true });
}

export async function DELETE(req: NextRequest) {
  const store = req.nextUrl.searchParams.get("store") || "";
  const id = req.nextUrl.searchParams.get("id") || "";
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  if (!ALLOWED.includes(a.role)) return NextResponse.json({ success: false, error: "Accès réservé à la direction." }, { status: 403 });
  if (!UUID.test(id)) return NextResponse.json({ success: false, error: "Identifiant invalide." }, { status: 400 });
  const { data, error } = await (a.supabase as any).rpc("purchase_delete_server", { p_secret: a.secret, p_slug: store, p_id: id });
  if (error || !data?.success) return NextResponse.json({ success: false, error: "Suppression impossible." }, { status: 500 });
  return NextResponse.json({ success: true });
}
