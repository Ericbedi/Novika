import { NextRequest, NextResponse } from "next/server";
import { getAuthFromRequest } from "@/server/auth/request-auth";

export const dynamic = "force-dynamic";

/** Identité et rôle réels de la session (jeton signé) : l'interface s'y aligne, le rôle n'est pas modifiable côté navigateur. */
export async function GET(req: NextRequest) {
  const auth = await getAuthFromRequest(req);
  if (!auth) return NextResponse.json({ success: false }, { status: 401, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ success: true, email: auth.email, role: auth.role }, { headers: { "Cache-Control": "no-store" } });
}
