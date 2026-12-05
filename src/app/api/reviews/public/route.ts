import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** Infos du lien d'avis pour la page du client (aucune donnée confidentielle). */
export async function GET(req: NextRequest) {
  const token = (req.nextUrl.searchParams.get("token") || "").replace(/[^a-f0-9]/gi, "").slice(0, 80);
  const secret = process.env.PRODUCT_SYNC_SECRET;
  if (!token || !secret) return NextResponse.json({ success: false, error: "Lien d'avis invalide." }, { status: 400 });
  const supabase = await createAdminClient();
  const { data, error } = await (supabase as any).rpc("review_link_get_server", { p_secret: secret, p_token: token });
  if (error || !data?.success) return NextResponse.json({ success: false, error: data?.error || "Lien d'avis invalide." }, { status: 404 });
  return NextResponse.json(data);
}
