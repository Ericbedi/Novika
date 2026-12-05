import { NextRequest, NextResponse } from "next/server";
import { allowRequest, visitorRateKey } from "@/server/rate-limit";
import { createAdminClient as createClient } from "@/lib/supabase/admin";
import { classifyVisitSource, normalizeVisitPath } from "@/lib/visit-source";

export const dynamic = "force-dynamic";

/**
 * Collecte des visiteurs sans cookie et sans adresse IP enregistrée.
 * Le pays est déduit de l'en-tête d'hébergement puis l'IP est jetée ; seule une session volatile (id aléatoire de l'onglet) est conservée.
 */
const PAGES = ["home", "catalog", "product", "checkout"];

export async function POST(req: NextRequest) {
  // Limite de débit par visiteur (IP hachée, jamais stockée en clair)
  if (!(await allowRequest(await createClient(), visitorRateKey(req, "presence"), 60, 60))) {
    return NextResponse.json({ success: false, error: "Trop de requêtes." }, { status: 429 });
  }
  try {
    const body = await req.json().catch(() => ({}));
    const shopSlug = String(body.shopSlug || "").replace(/[^a-z0-9-]/gi, "").slice(0, 60);
    const visitorId = String(body.visitorId || "");
    const pageType = PAGES.includes(body.pageType) ? body.pageType : "home";
    if (!shopSlug || !visitorId) return NextResponse.json({ error: "Champs requis manquants" }, { status: 400 });

    const country = (req.headers.get("x-vercel-ip-country") || req.headers.get("cf-ipcountry") || "").slice(0, 2).toUpperCase();
    const secret = process.env.PRODUCT_SYNC_SECRET;
    if (!secret) return NextResponse.json({ success: false });
    const supabase = await createClient();
    const source = classifyVisitSource(
      typeof body.referrer === "string" ? body.referrer.slice(0, 500) : "",
      typeof body.utmSource === "string" ? body.utmSource.slice(0, 60) : "",
      req.headers.get("host") || undefined
    );
    // Chemin sans paramètres ni caractères douteux, pour la liste des pages les plus vues
    const path = normalizeVisitPath(typeof body.pathname === "string" ? body.pathname : "");
    await (supabase as any).rpc("visit_ping_v2_server", {
      p_secret: secret, p_slug: shopSlug, p_visitor: visitorId, p_page: pageType, p_country: country,
      p_source: source, p_path: path, p_view: body.isView === true,
    });
    return NextResponse.json({ success: true, timestamp: Date.now() });
  } catch {
    return NextResponse.json({ error: "Erreur traitement présence" }, { status: 500 });
  }
}
