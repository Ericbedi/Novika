import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";

export const dynamic = "force-dynamic";

const ALLOWED = ["owner", "admin"];
const UUID = /^[0-9a-f-]{36}$/i;
const denied = () => NextResponse.json({ success: false, error: "Accès réservé à l'administrateur." }, { status: 403 });

export async function GET(req: NextRequest) {
  const store = req.nextUrl.searchParams.get("store") || "";
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  if (!ALLOWED.includes(a.role)) return denied();
  const { data, error } = await (a.supabase as any).rpc("promos_list_server", { p_secret: a.secret, p_slug: store });
  if (error || !data?.success) return NextResponse.json({ success: false, error: "Lecture impossible." }, { status: 500 });
  return NextResponse.json({ success: true, promos: data.promos });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const a = await authorizeShop(req, body.store || "");
  if (!a.ok) return a.res;
  if (!ALLOWED.includes(a.role)) return denied();
  const x = body.promo || {};
  const { data, error } = await (a.supabase as any).rpc("promo_save_server", {
    p_secret: a.secret,
    p_slug: body.store,
    p_promo: {
      id: UUID.test(String(x.id || "")) ? x.id : null,
      code: String(x.code || ""),
      kind: x.kind,
      value: Math.round(Number(x.value) || 0),
      max_uses: x.max_uses ? Math.round(Number(x.max_uses)) : null,
      ends_at: x.ends_at ? new Date(x.ends_at).toISOString() : null,
      product_id: UUID.test(String(x.product_id || "")) ? x.product_id : null,
      active: x.active !== false,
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
  if (!ALLOWED.includes(a.role)) return denied();
  if (!UUID.test(id)) return NextResponse.json({ success: false, error: "Identifiant invalide." }, { status: 400 });
  const { data, error } = await (a.supabase as any).rpc("promo_delete_server", { p_secret: a.secret, p_slug: store, p_id: id });
  if (error || !data?.success) return NextResponse.json({ success: false, error: "Suppression impossible." }, { status: 500 });
  return NextResponse.json({ success: true });
}
