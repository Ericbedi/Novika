import { NextRequest, NextResponse } from "next/server";
import { getShopOwnerRow } from "@/server/auth/shop-owner";
import { createAdminClient as createClient } from "@/lib/supabase/admin";
import { getAuthFromRequest } from "@/server/auth/request-auth";

export const dynamic = "force-dynamic";

/**
 * Enregistre les blocs de la fiche d'un produit (bouton « Enregistrer » de l'éditeur).
 * - Identité lue uniquement dans le cookie de session signé.
 * - Réservé au propriétaire, à l'admin et au manager, et seulement pour une boutique à eux.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthFromRequest(req);
    if (!auth) return NextResponse.json({ success: false, error: "Session absente ou expirée." }, { status: 401 });
    if (!["owner", "admin", "manager"].includes(auth.role)) {
      return NextResponse.json({ success: false, error: "Accès refusé." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const storeSlug = typeof body.storeSlug === "string" ? body.storeSlug : "";
    const productSlug = typeof body.productSlug === "string" ? body.productSlug : "";
    const blocks = body.blocks;
    if (!storeSlug || !productSlug || !Array.isArray(blocks)) {
      return NextResponse.json({ success: false, error: "Paramètres invalides." }, { status: 400 });
    }

    const secret = process.env.PRODUCT_SYNC_SECRET;
    if (!secret) return NextResponse.json({ success: false, error: "Non configuré sur le serveur." }, { status: 500 });

    const supabase = await createClient();
    const shop = await getShopOwnerRow(supabase, storeSlug);
    if (!shop) return NextResponse.json({ success: false, error: "Boutique introuvable." }, { status: 404 });
    if (auth.role === "owner" && shop.owner_email && shop.owner_email.toLowerCase() !== auth.email) {
      return NextResponse.json({ success: false, error: "Cette boutique ne vous appartient pas." }, { status: 403 });
    }

    const { data, error } = await (supabase as any).rpc("product_blocks_save_server", {
      p_secret: secret,
      p_shop_slug: storeSlug,
      p_product_slug: productSlug,
      p_blocks: blocks,
    });
    if (error || !data?.success) {
      return NextResponse.json({ success: false, error: data?.error || "Enregistrement impossible." }, { status: error ? 500 : 422 });
    }
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: false, error: "Erreur serveur." }, { status: 500 });
  }
}
