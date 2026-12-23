import { NextRequest, NextResponse } from "next/server";
import { createAdminClient as createClient } from "@/lib/supabase/admin";

/**
 * Appelée par le service worker quand le navigateur renouvelle l'abonnement push
 * (sans que l'application soit ouverte). Remplace l'ancien endpoint par le nouveau
 * dans la ligne existante : seul l'appareil qui connaît l'ancien endpoint peut le faire.
 */
export async function POST(req: NextRequest) {
  try {
    const { oldEndpoint, subscription } = await req.json();
    const previous = String(oldEndpoint || "");
    const endpoint = String(subscription?.endpoint || "");
    const p256dh = String(subscription?.keys?.p256dh || "");
    const authKey = String(subscription?.keys?.auth || "");
    if (!previous.startsWith("https://") || !endpoint.startsWith("https://") || !p256dh || !authKey) {
      return NextResponse.json({ success: false, error: "Abonnement invalide." }, { status: 400 });
    }
    const supabase: any = await createClient();
    const { data, error } = await supabase
      .from("push_subscriptions")
      .update({ endpoint, p256dh, auth: authKey })
      .eq("endpoint", previous)
      .select("endpoint");
    if (error) return NextResponse.json({ success: false, error: "Mise à jour impossible." }, { status: 500 });
    if (!data?.length) return NextResponse.json({ success: false, error: "Abonnement inconnu." }, { status: 404 });
    return NextResponse.json({ success: true, updated: data.length });
  } catch {
    return NextResponse.json({ success: false, error: "Erreur interne" }, { status: 500 });
  }
}
