import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session-token";

export const dynamic = "force-dynamic";

/**
 * Remet le cookie de session à partir de la preuve signée gardée sur l'appareil.
 * La preuve doit être valide (signature et date) : aucun rôle n'est accepté depuis le navigateur.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const token = typeof body?.token === "string" ? body.token : "";
  const auth = await verifySessionToken(token);
  if (!auth) return NextResponse.json({ success: false }, { status: 401, headers: { "Cache-Control": "no-store" } });

  const res = NextResponse.json({ success: true, email: auth.email, role: auth.role }, { headers: { "Cache-Control": "no-store" } });
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
