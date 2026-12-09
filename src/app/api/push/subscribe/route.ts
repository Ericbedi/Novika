import { NextRequest, NextResponse } from "next/server";
import { getShopOwnerRow, listOwnerShops } from "@/server/auth/shop-owner";
import { createAdminClient as createClient } from "@/lib/supabase/admin";
import { getAuthFromRequest } from "@/server/auth/request-auth";

/** Enregistre l'abonnement push de l'appareil du membre connecté. */
export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthFromRequest(req);
    if (!auth) return NextResponse.json({ success: false, error: "Session absente ou expirée." }, { status: 401 });
    const secret = process.env.PRODUCT_SYNC_SECRET;
    if (!secret) return NextResponse.json({ success: false, error: "Non configuré." }, { status: 500 });
    const { store, subscription } = await req.json();
    const endpoint = String(subscription?.endpoint || "");
    const p256dh = String(subscription?.keys?.p256dh || "");
    const authKey = String(subscription?.keys?.auth || "");
    if (!store || !endpoint.startsWith("https://") || !p256dh || !authKey) {
      return NextResponse.json({ success: false, error: "Abonnement invalide." }, { status: 400 });
    }
    const supabase = await createClient();
    // Boutiques pour lesquelles cet appareil reçoit les alertes : la boutique demandée + toutes celles auxquelles le compte a accès
    let slugs: string[] = [store];
    if (auth.role !== "owner") {
      const { teamRpc } = await import("@/server/auth/team-store");
      const m = await teamRpc("team_login_get_server", { p_email: auth.email });
      if (!m?.success || !m.active || !Array.isArray(m.store_slugs) || !m.store_slugs.includes(store)) {
        return NextResponse.json({ success: false, error: "Accès refusé." }, { status: 403 });
      }
      slugs = Array.from(new Set([store, ...m.store_slugs.map(String)]));
    } else {
      const shop = await getShopOwnerRow(supabase, store);
      if (shop?.owner_email && shop.owner_email.toLowerCase() !== auth.email) {
        return NextResponse.json({ success: false, error: "Accès refusé." }, { status: 403 });
      }
      const owned = await listOwnerShops(supabase, auth.email);
      slugs = Array.from(new Set([store, ...owned.map((s) => s.slug)]));
    }
    let saved = 0;
    const problems: string[] = [];
    for (const slug of slugs) {
      const { data, error } = await (supabase as any).rpc("push_subscribe_server", {
        p_secret: secret, p_slug: slug, p_email: auth.email, p_role: auth.role,
        p_endpoint: endpoint, p_p256dh: p256dh, p_auth: authKey,
      });
      if (!error && data?.success) saved++;
      else problems.push(`${slug}: ${String(error?.message || data?.error || "refus").slice(0, 120)}`);
    }
    if (saved === 0) {
      return NextResponse.json(
        { success: false, error: "Enregistrement impossible.", detail: problems.join(" | ") || "aucune boutique" },
        { status: 500 }
      );
    }
    return NextResponse.json({ success: true, stores: saved });
  } catch (e: unknown) {
    return NextResponse.json({ success: false, error: "Erreur interne", detail: String((e as Error)?.message || e).slice(0, 120) }, { status: 500 });
  }
}
