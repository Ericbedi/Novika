import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";
import { hashInviteToken, newInviteToken, sendInvitationEmail, teamRpc } from "@/server/auth/team-store";

export const dynamic = "force-dynamic";
const MANAGERS = ["owner", "admin", "manager"];
const noStore = { "Cache-Control": "no-store" };
const ROLES = ["admin", "manager", "closer", "rider", "agency"];

/** Membres et invitations en attente de la boutique. */
export async function GET(req: NextRequest) {
  const store = req.nextUrl.searchParams.get("store") || "";
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  if (!MANAGERS.includes(a.role)) return NextResponse.json({ success: false, error: "Accès réservé à la direction." }, { status: 403 });
  const data = await teamRpc("team_list_server", { p_slug: store });
  return NextResponse.json({ success: !!data?.success, members: data?.members || [], invitations: data?.invitations || [] }, { headers: noStore });
}

/** Crée une invitation réelle, enregistrée en base, et l'envoie par e-mail si l'envoi est configuré. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const store = String(body.store || "");
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  if (!MANAGERS.includes(a.role)) return NextResponse.json({ success: false, error: "Seule la direction peut inviter un membre." }, { status: 403 });

  const email = String(body.email || "").trim().toLowerCase();
  const role = body.role === "owner" ? "admin" : String(body.role || "");
  if (!ROLES.includes(role)) return NextResponse.json({ success: false, error: "Rôle invalide." }, { status: 400 });
  if (!email) return NextResponse.json({ success: false, error: "L'adresse e-mail est obligatoire pour envoyer l'invitation." }, { status: 400 });

  const token = newInviteToken();
  const res = await teamRpc("team_invite_create_server", {
    p_slug: store, p_email: email, p_role: role, p_country: body.country || "", p_invited_by: a.email, p_token_hash: hashInviteToken(token),
  });
  if (!res?.success) return NextResponse.json({ success: false, error: res?.error || "Création de l'invitation impossible." }, { status: 400 });

  const link = `${req.nextUrl.origin}/rejoindre?token=${token}`;
  const { data: shop } = await (a.supabase as any).from("shops").select("name").eq("slug", store).maybeSingle();
  const emailSent = await sendInvitationEmail({ to: email, shopName: shop?.name || store, role, link, invitedBy: a.email });
  return NextResponse.json({ success: true, id: res.id, link, emailSent, email, role }, { headers: noStore });
}

export async function DELETE(req: NextRequest) {
  const store = req.nextUrl.searchParams.get("store") || "";
  const id = req.nextUrl.searchParams.get("id") || "";
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  if (!MANAGERS.includes(a.role)) return NextResponse.json({ success: false, error: "Accès réservé à la direction." }, { status: 403 });
  const data = await teamRpc("team_invite_cancel_server", { p_slug: store, p_id: id });
  return NextResponse.json({ success: !!data?.success }, { headers: noStore });
}

/** Suspend ou réactive un membre (il ne peut plus se connecter tant qu'il est suspendu). */
export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const store = String(body.store || "");
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  if (!MANAGERS.includes(a.role)) return NextResponse.json({ success: false, error: "Accès réservé à la direction." }, { status: 403 });
  const data = await teamRpc("team_member_set_active_server", { p_slug: store, p_email: String(body.email || ""), p_active: !!body.active });
  return NextResponse.json({ success: !!data?.success }, { headers: noStore });
}
