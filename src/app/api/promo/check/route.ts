import { NextRequest, NextResponse } from "next/server";
import { createAdminClient as createClient } from "@/lib/supabase/admin";
import { allowRequest, clientIp, TOO_MANY } from "@/server/rate-limit";

export const dynamic = "force-dynamic";

/** Aperçu public d'un code promo sur la vitrine. La remise définitive est recalculée en base à la commande. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const store = String(body.store || "").replace(/[^a-z0-9-]/gi, "").slice(0, 60);
  const code = String(body.code || "").trim().slice(0, 40);
  const product = String(body.productId || "").slice(0, 80);
  const subtotal = Math.round(Number(body.subtotal) || 0);
  const secret = process.env.PRODUCT_SYNC_SECRET;
  if (!store || !code || !product || subtotal <= 0 || !secret) {
    return NextResponse.json({ success: false, error: "Code promo invalide." }, { status: 400 });
  }
  const supabase = await createClient();
  // Anti-devinette : peu d'essais par adresse IP
  if (!(await allowRequest(supabase, `promo:ip:${clientIp(req)}`, 10, 600))) {
    return NextResponse.json(TOO_MANY, { status: 429 });
  }
  const { data, error } = await (supabase as any).rpc("promo_check_server", {
    p_secret: secret,
    p_slug: store,
    p_code: code,
    p_product: product,
    p_subtotal: subtotal,
  });
  if (error) return NextResponse.json({ success: false, error: "Vérification impossible. Réessayez." }, { status: 500 });
  if (!data?.success) return NextResponse.json({ success: false, error: data?.error || "Ce code promo est invalide ou expiré." }, { status: 422 });
  return NextResponse.json({ success: true, discount: data.discount, total: data.total });
}
