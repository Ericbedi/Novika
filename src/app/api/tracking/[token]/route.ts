import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { allowRequest, clientIp, TOO_MANY } from "@/server/rate-limit";
import { loadPublicTracking } from "@/server/tracking/public-tracking";

export const dynamic = "force-dynamic";

/** Suivi public d'une commande par jeton. Aucune donnée personnelle du client n'est renvoyée. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await createClient();
  if (!(await allowRequest(supabase, `tracking:${clientIp(req)}`, 60, 60))) {
    return NextResponse.json(TOO_MANY, { status: 429, headers: { "Retry-After": "60" } });
  }
  const view = await loadPublicTracking(token);
  if (!view) return NextResponse.json({ success: false, error: "Lien de suivi introuvable ou expiré." }, { status: 404 });
  return NextResponse.json({ success: true, tracking: view }, { headers: { "Cache-Control": "no-store" } });
}
