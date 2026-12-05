import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** Avis approuvés d'un produit (vitrine). Aucun avis n'est inventé : seuls les avis validés par la boutique sortent. */
export async function GET(req: NextRequest) {
  const store = (req.nextUrl.searchParams.get("store") || "").replace(/[^a-z0-9-]/gi, "").slice(0, 60);
  const product = (req.nextUrl.searchParams.get("product") || "").slice(0, 120);
  const secret = process.env.PRODUCT_SYNC_SECRET;
  if (!store || !product || !secret) return NextResponse.json({ success: true, reviews: [] });
  const supabase = await createAdminClient();
  const { data, error } = await (supabase as any).rpc("reviews_public_server", { p_secret: secret, p_slug: store, p_product: product });
  if (error || !data?.success) return NextResponse.json({ success: true, reviews: [] });
  return NextResponse.json({ success: true, reviews: data.reviews || [] }, { headers: { "Cache-Control": "public, max-age=60" } });
}
