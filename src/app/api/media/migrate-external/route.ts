import { NextRequest, NextResponse } from "next/server";
import { migrateExternalImagesBatch } from "@/lib/media-storage";
import { authorizeShop } from "@/server/auth/shop-access";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const storeSlug = String(body.storeSlug || "");
    const urls: unknown = body.urls ?? [];
    const access = await authorizeShop(req, storeSlug);
    if (!access.ok) return access.res;

    if (!Array.isArray(urls) || urls.length === 0) {
      return NextResponse.json(
        { error: "Veuillez fournir une liste d'URLs d'images à migrer." },
        { status: 400 }
      );
    }

    const report = await migrateExternalImagesBatch(storeSlug, urls.filter((u): u is string => typeof u === "string").slice(0, 30));

    return NextResponse.json({
      success: true,
      report,
      message: `Migration terminée : ${report.migratedCount} image(s) copiée(s) dans votre stockage, ${report.failedCount} échec(s).`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur serveur";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
