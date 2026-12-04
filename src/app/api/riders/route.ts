import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";

export const dynamic = "force-dynamic";

const DIRECTION = ["owner", "admin", "manager"];
const forbidden = () => NextResponse.json({ success: false, error: "Action réservée à la direction." }, { status: 403 });

export async function GET(req: NextRequest) {
  const store = req.nextUrl.searchParams.get("store") || "";
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  const { data, error } = await (a.supabase as any).rpc("riders_list_server", { p_secret: a.secret, p_slug: store });
  if (error || !data?.success) return NextResponse.json({ success: false, error: "Lecture impossible." }, { status: 500 });
  // La closeuse n'a besoin que de l'identité et du contact des livreurs, pas de leurs tarifs.
  const mine = a.email.toLowerCase();
  let ownIds: Set<string> | null = null;
  if (a.role === "rider" || a.role === "courier") {
    // Un livreur ne voit que sa propre fiche (son CA, son stock), jamais celles des autres.
    const { teamRpc } = await import("@/server/auth/team-store");
    const { riderIdsForMember } = await import("@/server/auth/rider-scope");
    const m = await teamRpc("team_login_get_server", { p_email: a.email });
    ownIds = await riderIdsForMember(a.supabase as any, a.secret, store, { email: a.email, name: m?.name, phone: m?.phone });
  }
  const riders = ownIds
    ? (data.riders || []).filter((r: any) => ownIds!.has(String(r.id)))
    : a.role === "closer"
    ? (data.riders || []).map((r: any) => ({ id: r.id, name: r.name, phone: r.phone, city: r.city, active: r.active }))
    : a.role === "agency"
      ? (data.riders || []).filter((r: any) => r.agency_email === mine)
      : data.riders;
  return NextResponse.json({ success: true, riders });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const a = await authorizeShop(req, body.store || "");
  if (!a.ok) return a.res;
  if (!DIRECTION.includes(a.role)) return forbidden();
  const r = body.rider || {};
  const { data, error } = await (a.supabase as any).rpc("rider_save_server", {
    p_secret: a.secret,
    p_slug: body.store,
    p_rider: { id: r.id, name: r.name, phone: r.phone, city: r.city, default_fee: r.default_fee, active: r.active, ...(r.member_email !== undefined ? { member_email: r.member_email } : {}), ...(r.agency_email !== undefined ? { agency_email: r.agency_email } : {}) },
  });
  if (error || !data?.success) return NextResponse.json({ success: false, error: data?.error || "Enregistrement impossible." }, { status: error ? 500 : 422 });
  return NextResponse.json({ success: true, id: data.id });
}

export async function DELETE(req: NextRequest) {
  const store = req.nextUrl.searchParams.get("store") || "";
  const id = req.nextUrl.searchParams.get("id") || "";
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ success: false, error: "Identifiant invalide." }, { status: 400 });
  if (!DIRECTION.includes(a.role)) return forbidden();
  const { data, error } = await (a.supabase as any).rpc("rider_delete_server", { p_secret: a.secret, p_slug: store, p_id: id });
  if (error || !data?.success) return NextResponse.json({ success: false, error: "Suppression impossible." }, { status: 500 });
  return NextResponse.json({ success: true });
}
