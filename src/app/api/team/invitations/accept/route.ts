import { NextRequest, NextResponse } from "next/server";
import { validatePasswordStrength } from "@/server/auth/password-security";
import { hashInviteToken, hashPassword, teamRpc } from "@/server/auth/team-store";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store" };

/** Page publique « Rejoindre » : vérifie le lien (aucune session requise, le jeton fait foi). */
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") || "";
  if (!token) return NextResponse.json({ error: "Lien d'invitation manquant." }, { status: 400, headers: noStore });
  const r = await teamRpc("team_invite_get_server", { p_token_hash: hashInviteToken(token) });
  if (!r?.success) return NextResponse.json({ error: r?.error || "Lien d'invitation invalide.", code: r?.code }, { status: r?.code === "NOT_FOUND" ? 404 : 410, headers: noStore });
  return NextResponse.json({ success: true, invitation: { email: r.email, role: r.role, country: r.country, shop: r.shop, expiresAt: r.expires_at } }, { headers: noStore });
}

/** Active le compte : nom, téléphone et mot de passe (haché avant enregistrement). */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { token, name, password, phone } = body as Record<string, string>;
  if (!token || !name?.trim() || !password) {
    return NextResponse.json({ error: "Veuillez renseigner votre nom complet et votre mot de passe." }, { status: 400, headers: noStore });
  }
  const pw = validatePasswordStrength(password);
  if (!pw.valid) return NextResponse.json({ error: pw.error }, { status: 400, headers: noStore });
  const r = await teamRpc("team_invite_accept_server", {
    p_token_hash: hashInviteToken(token), p_name: name.trim(), p_phone: phone || "", p_password_hash: hashPassword(password),
  });
  if (!r?.success) return NextResponse.json({ error: r?.error || "Activation impossible." }, { status: 400, headers: noStore });
  return NextResponse.json({ success: true, message: "Votre compte est activé. Vous pouvez maintenant vous connecter." }, { headers: noStore });
}
