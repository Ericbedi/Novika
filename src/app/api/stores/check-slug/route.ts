import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getShopOwnerRow } from "@/server/auth/shop-owner";
import { getAuthFromRequest } from "@/server/auth/request-auth";

export const dynamic = "force-dynamic";

/** Disponibilité d'un lien de boutique, lue en base. */
export async function GET(req: NextRequest) {
  const auth = await getAuthFromRequest(req);
  if (!auth) return NextResponse.json({ available: false, error: "Session absente ou expirée." }, { status: 401 });
  const slug = (new URL(req.url).searchParams.get("slug") || "").toLowerCase().trim();
  if (!slug) return NextResponse.json({ available: false, error: "Lien manquant." }, { status: 400 });
  if (!/^[a-z0-9-]{3,40}$/.test(slug)) {
    return NextResponse.json({
      available: false,
      error: "Le lien doit contenir 3 à 40 caractères : minuscules, chiffres et tirets.",
    });
  }
  const supabase = await createClient();
  const existing = await getShopOwnerRow(supabase, slug);
  // Si la base ne répond pas, on ne promet pas que le lien est libre
  if (existing?.owner_email === "__indisponible__") {
    return NextResponse.json({ available: false, error: "Vérification impossible pour le moment." }, { status: 503 });
  }
  const available = !existing;
  return NextResponse.json({ available, slug, error: available ? undefined : "Ce lien de boutique est déjà pris." });
}
