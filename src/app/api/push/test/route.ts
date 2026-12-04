import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getAuthFromRequest } from "@/server/auth/request-auth";
import { sendPushDetailed } from "@/server/notify/web-push";

export const dynamic = "force-dynamic";

/** Envoie une vraie notification de test aux appareils de la personne connectée, et dit précisément si elle est partie. */
export async function POST(req: NextRequest) {
  const auth = await getAuthFromRequest(req);
  if (!auth) return NextResponse.json({ success: false, error: "Session absente ou expirée." }, { status: 401 });
  const secret = process.env.PRODUCT_SYNC_SECRET;
  if (!secret) return NextResponse.json({ success: false, error: "Non configuré." }, { status: 500 });
  const body = await req.json().catch(() => ({}));
  const store = String(body.store || "").slice(0, 80);
  if (!store) return NextResponse.json({ success: false, error: "Boutique manquante." }, { status: 400 });

  const supabase = await createClient();
  const r = await sendPushDetailed(
    supabase as any,
    secret,
    store,
    [auth.email],
    { title: "Alerte de test", body: "Les nouvelles commandes s'afficheront ainsi sur ce téléphone, même écran verrouillé.", url: `/app/${store}/commandes`, tag: "novika-test" },
    false
  );
  let message: string;
  if (!r.configured) message = "L'envoi des alertes n'est pas configuré sur le serveur.";
  else if (r.error) message = `Envoi impossible : ${r.error}`;
  else if (r.targets === 0) message = "Aucun appareil enregistré pour votre compte. Activez les alertes sur ce téléphone.";
  else if (r.sent === 0) message = `Le service de notification a refusé l'envoi (${r.failed.map((f) => f.status ?? "erreur").join(", ")}). Réactivez les alertes sur ce téléphone.`;
  else message = `Alerte de test envoyée à ${r.sent} appareil${r.sent > 1 ? "s" : ""}. Elle doit s'afficher sur le téléphone dans quelques secondes.`;
  console.log(`[Push] test ${store} configuré=${r.configured} appareils=${r.targets} envoyés=${r.sent} échecs=${JSON.stringify(r.failed)}${r.error ? " erreur=" + r.error : ""}`);
  return NextResponse.json({ success: r.sent > 0, message, targets: r.targets, sent: r.sent });
}
