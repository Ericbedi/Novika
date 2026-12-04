import { NextRequest, NextResponse } from "next/server";
import { getAuthFromRequest } from "@/server/auth/request-auth";

export async function POST(req: NextRequest) {
  // Journal réservé aux sessions connectées : le rôle est pris dans la session signée, jamais dans le corps
  const auth = await getAuthFromRequest(req);
  if (!auth) return NextResponse.json({ success: false, error: "Session absente ou expirée." }, { status: 401 });
  try {
    const body = await req.json();
    const { action, shopSlug, count, details, timestamp } = body || {};
    const userRole = auth.role;

    const clean = (v: unknown) => String(v ?? "").replace(/[\r\n\u2028\u2029]+/g, " ").slice(0, 200);
    console.info(
      `[AUDIT] [${clean(timestamp) || new Date().toISOString()}] shop=${clean(shopSlug)} role=${clean(userRole)} action=${clean(action)} count=${clean(count)} details="${clean(details)}"`
    );

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}
