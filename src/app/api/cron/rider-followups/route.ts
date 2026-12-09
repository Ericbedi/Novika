import { NextRequest, NextResponse } from "next/server";
import { createAdminClient as createClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Relance automatique des commandes non traitées par le livreur.
 * Tâche planifiée chaque jour à 12h00 UTC (= 12h à Lomé) : toute commande encore « en cours » chez un livreur
 * depuis avant aujourd'hui (assignée la veille ou plus tôt) passe en « injoignable » et apparaît dans les relances
 * du closer. Les commandes assignées aujourd'hui ne sont pas touchées.
 */
export async function GET(req: NextRequest) {
  const cron = process.env.CRON_SECRET;
  if (!cron || req.headers.get("authorization") !== `Bearer ${cron}`) {
    return NextResponse.json({ success: false, error: "Non autorisé" }, { status: 401 });
  }
  const secret = process.env.PRODUCT_SYNC_SECRET;
  if (!secret) return NextResponse.json({ success: false, error: "Non configuré" }, { status: 500 });

  const admin = (await createClient()) as any;
  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);

  const { data: shops } = await admin.from("shops").select("slug");
  let moved = 0;
  const errors: string[] = [];

  for (const shop of (shops as { slug: string }[]) || []) {
    const { data: list } = await admin.rpc("orders_list_server", { p_secret: secret, p_shop_slug: shop.slug });
    const late = ((list?.orders as any[]) || []).filter(
      (o) => o.status === "shipped" && o.rider_id && new Date(o.updated_at) < startOfToday
    );
    for (const o of late) {
      const { data, error } = await admin.rpc("order_set_status_server", {
        p_secret: secret,
        p_shop_slug: shop.slug,
        p_order_number: String(o.order_number),
        p_status: "unreachable",
        p_note: "Non traitée par le livreur avant 12h : relance closer",
        p_actor: "auto-12h",
        p_scheduled_at: null,
      });
      if (!error && data?.success) moved++;
      else errors.push(`${shop.slug}/${o.order_number}: ${String(error?.message || data?.error || "échec").slice(0, 80)}`);
    }
  }

  return NextResponse.json({ success: true, moved, errors: errors.slice(0, 20) });
}
