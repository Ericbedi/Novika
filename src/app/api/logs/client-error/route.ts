import { NextRequest, NextResponse } from "next/server";
import { allowRequest, visitorRateKey } from "@/server/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(req: NextRequest) {
  // Limite de débit par visiteur (IP hachée, jamais stockée en clair)
  if (!(await allowRequest(await createAdminClient(), visitorRateKey(req, "client-error"), 30, 60))) {
    return NextResponse.json({ success: false, error: "Trop de requêtes." }, { status: 429 });
  }
  try {
    const body = await req.json();
    const {
      incidentId = "ERR-UNKNOWN",
      message = "Unknown error",
      route = "unknown",
      store = "unknown",
      userId = "anonymous",
      timestamp = new Date().toISOString(),
    } = body;

    // Journalisation sécurisée : texte nettoyé (pas de fausses lignes de journal) et borné
    const clean = (v: unknown, n = 120) => String(v ?? "").replace(/[\r\n\u2028\u2029]+/g, " ").slice(0, n);
    console.error(`[NOVIKA INCIDENT LOG] Code: ${clean(incidentId)} | Route: ${clean(route)} | Boutique: ${clean(store)} | Utilisateur: ${clean(userId)} | Date: ${clean(timestamp)}`);
    console.error(`[NOVIKA INCIDENT DETAILS] Message: ${clean(message, 300)}`);

    return NextResponse.json({
      success: true,
      incidentId,
      loggedAt: timestamp,
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Erreur journalisation";
    console.error("[NOVIKA INCIDENT LOG ERROR]:", errorMsg);
    return NextResponse.json({ success: false, error: errorMsg }, { status: 500 });
  }
}
