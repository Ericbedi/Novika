import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";

export const dynamic = "force-dynamic";

const STAFF = ["owner", "admin", "manager"];
const ADMIN = ["owner", "admin"];
const denied = (msg = "Accès réservé à la direction.") => NextResponse.json({ success: false, error: msg }, { status: 403 });
const NUM = /^[A-Za-z0-9#_-]{1,40}$/;

/** Historique réel d'une commande (événements enregistrés en base). */
export async function GET(req: NextRequest) {
  const store = req.nextUrl.searchParams.get("store") || "";
  const number = req.nextUrl.searchParams.get("number") || "";
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  if (!STAFF.includes(a.role)) return denied();
  if (!NUM.test(number)) return NextResponse.json({ success: false, error: "Numéro invalide." }, { status: 400 });
  const { data, error } = await (a.supabase as any).rpc("order_events_server", { p_secret: a.secret, p_slug: store, p_order_number: number });
  if (error || !data?.success) return NextResponse.json({ success: false, error: "Lecture impossible." }, { status: 500 });
  return NextResponse.json({ success: true, events: data.events });
}

/** Enregistre la note interne. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const a = await authorizeShop(req, body.store || "");
  if (!a.ok) return a.res;
  if (!STAFF.includes(a.role)) return denied();
  if (!NUM.test(String(body.orderNumber || ""))) return NextResponse.json({ success: false, error: "Numéro invalide." }, { status: 400 });
  const { data, error } = await (a.supabase as any).rpc("order_note_save_server", {
    p_secret: a.secret,
    p_slug: body.store,
    p_order_number: body.orderNumber,
    p_note: String(body.note ?? "").slice(0, 1000),
  });
  if (error || !data?.success) return NextResponse.json({ success: false, error: data?.error || "Enregistrement impossible." }, { status: error ? 500 : 404 });
  return NextResponse.json({ success: true });
}

/** Suppression définitive (direction seulement). */
export async function DELETE(req: NextRequest) {
  const store = req.nextUrl.searchParams.get("store") || "";
  const number = req.nextUrl.searchParams.get("number") || "";
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  if (!ADMIN.includes(a.role)) return denied("Seul l'administrateur peut supprimer une commande.");
  if (!NUM.test(number)) return NextResponse.json({ success: false, error: "Numéro invalide." }, { status: 400 });
  const { data, error } = await (a.supabase as any).rpc("order_delete_server", { p_secret: a.secret, p_slug: store, p_order_number: number });
  if (error || !data?.success) return NextResponse.json({ success: false, error: data?.error || "Suppression impossible." }, { status: error ? 500 : 404 });
  return NextResponse.json({ success: true });
}
