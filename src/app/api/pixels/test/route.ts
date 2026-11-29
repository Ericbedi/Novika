import { NextRequest, NextResponse } from "next/server";
import { validatePixelId, metaPixelsStore } from "@/lib/meta-pixels";
import { getAuthFromRequest } from "@/server/auth/request-auth";
import { loadPixelConfig } from "@/server/meta/pixel-config";
import { sendCapiTest } from "@/server/meta/capi";

/** POST /api/pixels/test : envoie un VRAI événement de test à Meta avec le jeton enregistré du pixel. */
export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthFromRequest(req);
    if (!auth || !["owner", "admin", "manager"].includes(auth.role)) {
      return NextResponse.json({ error: "Accès refusé." }, { status: 403 });
    }
    const body = await req.json();
    const { pixelId, storeSlug = "kelio" } = body;
    const val = validatePixelId(pixelId || "");
    if (!val.isValid) return NextResponse.json({ error: val.error }, { status: 400 });

    await loadPixelConfig(storeSlug);
    const pixel = metaPixelsStore.getPixels(storeSlug, false).find((p) => p.pixelId === String(pixelId).trim());
    if (!pixel) return NextResponse.json({ error: "Enregistrez d'abord ce pixel." }, { status: 404 });
    if (!pixel.capiToken) {
      return NextResponse.json({ error: "Ajoutez le jeton de l'API Conversions sur ce pixel pour tester l'envoi serveur." }, { status: 400 });
    }
    const r = await sendCapiTest({ ...pixel, testEventCode: body.testEventCode || pixel.testEventCode });
    if (!r.ok) {
      const msg = (r.body as any)?.error?.message || `Meta a refusé l'événement (code ${r.status}).`;
      return NextResponse.json({ success: false, status: r.status, error: msg }, { status: 400 });
    }
    return NextResponse.json({
      success: true,
      status: r.status,
      pixelId: pixel.pixelId,
      eventsReceived: (r.body as any)?.events_received ?? 1,
      fbTraceId: (r.body as any)?.fbtrace_id,
      timestamp: new Date().toISOString(),
      message: "Événement de test reçu par Meta.",
      metaTestUrl: `https://business.facebook.com/events_manager2/list/dataset/${pixel.pixelId}/test_events`,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Erreur de test" }, { status: 500 });
  }
}
