import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";

export const dynamic = "force-dynamic";

const ALLOWED = ["owner", "admin", "manager"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f-]{36}$/i;
const denied = () => NextResponse.json({ success: false, error: "Accès réservé à la direction." }, { status: 403 });

/** Reversements des livreurs : ce que chacun doit encore remettre, et l'historique des remises. */
export async function GET(req: NextRequest) {
  const store = req.nextUrl.searchParams.get("store") || "";
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  // La direction voit toute la boutique ; une agence ne voit que ses propres livreurs (lecture seule)
  const agency = a.role === "agency";
  if (!ALLOWED.includes(a.role) && !agency) return denied();
  const { data, error } = await (a.supabase as any).rpc("remittances_summary_server", { p_secret: a.secret, p_slug: store, p_agency: agency ? a.email.toLowerCase() || "-" : null });
  if (error || !data?.success) return NextResponse.json({ success: false, error: "Lecture impossible." }, { status: 500 });
  return NextResponse.json({ success: true, riders: data.riders, history: data.history });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const a = await authorizeShop(req, body.store || "");
  if (!a.ok) return a.res;
  // La direction enregistre pour tous ; une agence seulement pour ses propres livreurs (contrôlé en base)
  const agency = a.role === "agency";
  if (!ALLOWED.includes(a.role) && !agency) return denied();
  const x = body.remittance || {};
  if (!UUID.test(String(x.rider_id || ""))) return NextResponse.json({ success: false, error: "Choisissez un livreur." }, { status: 400 });
  const { data, error } = await (a.supabase as any).rpc("remittance_add_server", {
    p_secret: a.secret,
    p_slug: body.store,
    p_agency: agency ? a.email.toLowerCase() || "-" : null,
    p_remittance: {
      rider_id: x.rider_id,
      amount: Math.round(Number(x.amount) || 0),
      paid_on: DATE.test(x.paid_on || "") ? x.paid_on : null,
      note: x.note,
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
  const { data, error } = await (a.supabase as any).rpc("remittance_delete_server", { p_secret: a.secret, p_slug: store, p_id: id });
  if (error || !data?.success) return NextResponse.json({ success: false, error: "Suppression impossible." }, { status: 500 });
  return NextResponse.json({ success: true });
}
