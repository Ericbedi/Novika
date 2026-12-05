import { NextRequest, NextResponse } from "next/server";
import { getAuthFromRequest } from "@/server/auth/request-auth";
import { generateMcpKey, hashMcpKey } from "@/server/mcp/keys";
import { createAdminClient as createClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store" };

/** Crée le jeton du compte (toutes les boutiques du propriétaire). Affiché une seule fois ; l'ancien est révoqué. */
export async function POST(req: NextRequest) {
  const auth = await getAuthFromRequest(req);
  if (!auth) return NextResponse.json({ success: false, error: "Session absente ou expirée." }, { status: 401, headers: noStore });
  if (auth.role !== "owner") return NextResponse.json({ success: false, error: "Accès réservé au propriétaire du compte." }, { status: 403, headers: noStore });
  const secret = process.env.PRODUCT_SYNC_SECRET;
  if (!secret) return NextResponse.json({ success: false, error: "Configuration serveur incomplète." }, { status: 500, headers: noStore });

  const key = generateMcpKey();
  const supabase = (await createClient()) as any;
  const { data, error } = await supabase.rpc("account_mcp_key_set_server", { p_secret: secret, p_owner: auth.email, p_hash: hashMcpKey(key) });
  if (error || !data?.success) return NextResponse.json({ success: false, error: "Création du jeton impossible." }, { status: 500, headers: noStore });
  return NextResponse.json({ success: true, key, url: `${req.nextUrl.origin}/api/mcp/account/${key}` }, { headers: noStore });
}
