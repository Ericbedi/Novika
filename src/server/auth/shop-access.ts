import { NextRequest, NextResponse } from "next/server";
import { getShopOwnerRow } from "./shop-owner";
import { createAdminClient as createClient } from "@/lib/supabase/admin";
import { getAuthFromRequest } from "./request-auth";
import { teamRpc } from "./team-store";

type Access =
  | { ok: true; supabase: Awaited<ReturnType<typeof createClient>>; secret: string; role: string; email: string }
  | { ok: false; res: NextResponse };

/** Vérifie la session et que la boutique appartient bien au compte connecté. */
export async function authorizeShop(req: NextRequest, store: string): Promise<Access> {
  const auth = await getAuthFromRequest(req);
  if (!auth) return { ok: false, res: NextResponse.json({ success: false, error: "Session absente ou expirée." }, { status: 401 }) };
  const slug = (store || "").replace(/[^a-z0-9-]/gi, "");
  const secret = process.env.PRODUCT_SYNC_SECRET;
  if (!slug || !secret) return { ok: false, res: NextResponse.json({ success: false, error: "Paramètres invalides." }, { status: 400 }) };
  const supabase = await createClient();
  if (auth.role === "owner") {
    const shop = await getShopOwnerRow(supabase, slug);
    if (shop?.owner_email && shop.owner_email.toLowerCase() !== auth.email) {
      return { ok: false, res: NextResponse.json({ success: false, error: "Cette boutique ne vous appartient pas." }, { status: 403 }) };
    }
  }
  if (auth.role !== "owner") {
    // Membre d'équipe : il ne peut agir que sur les boutiques auxquelles il a été invité
    const m = await teamRpc("team_login_get_server", { p_email: auth.email });
    if (!m?.success || !m.active || !Array.isArray(m.store_slugs) || !m.store_slugs.includes(slug)) {
      return { ok: false, res: NextResponse.json({ success: false, error: "Vous n'avez pas accès à cette boutique." }, { status: 403 }) };
    }
  }
  return { ok: true, supabase, secret, role: auth.role, email: auth.email };
}
