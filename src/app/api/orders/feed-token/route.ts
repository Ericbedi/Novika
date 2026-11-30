import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";

export const dynamic = "force-dynamic";

const ALLOWED = ["owner", "admin"];

async function run(req: NextRequest, store: string, rotate: boolean) {
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  if (!ALLOWED.includes(a.role)) return NextResponse.json({ success: false, error: "Accès réservé à l'administrateur." }, { status: 403 });
  const { data, error } = await (a.supabase as any).rpc("feed_token_server", { p_secret: a.secret, p_slug: store, p_rotate: rotate });
  if (error || !data?.success) return NextResponse.json({ success: false, error: "Opération impossible." }, { status: 500 });
  return NextResponse.json({ success: true, token: data.token });
}

/** Lien du flux Google Sheets (créé à la première demande). */
export async function GET(req: NextRequest) {
  return run(req, req.nextUrl.searchParams.get("store") || "", false);
}

/** Génère un nouveau jeton : l'ancien lien cesse de fonctionner. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  return run(req, body.store || "", true);
}
