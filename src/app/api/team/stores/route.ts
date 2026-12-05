import { listOwnerShops } from "@/server/auth/shop-owner";
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient as createClient } from "@/lib/supabase/admin";
import { getAuthFromRequest } from "@/server/auth/request-auth";
import { teamRpc } from "@/server/auth/team-store";

export const dynamic = "force-dynamic";

/** Boutiques que le membre connecté peut gérer (propriétaire : les siennes ; admin invité : celles de son équipe). */
export async function GET(req: NextRequest) {
  const auth = await getAuthFromRequest(req);
  if (!auth) return NextResponse.json({ success: false, error: "Session absente ou expirée." }, { status: 401 });
  const supabase = (await createClient()) as any;
  if (auth.role === "owner") {
    const owned = await listOwnerShops(supabase, auth.email);
    return NextResponse.json({ success: true, stores: owned.map((s) => ({ slug: s.slug, name: s.name })) });
  }
  if (auth.role === "admin" || auth.role === "manager") {
    const m = await teamRpc("team_login_get_server", { p_email: auth.email });
    const slugs: string[] = m?.success && m.active && Array.isArray(m.store_slugs) ? m.store_slugs : [];
    if (!slugs.length) return NextResponse.json({ success: true, stores: [] });
    const { data } = await supabase.from("shops").select("slug,name").in("slug", slugs).order("created_at", { ascending: true });
    return NextResponse.json({ success: true, stores: data || [] });
  }
  return NextResponse.json({ success: false, error: "Accès réservé à la direction." }, { status: 403 });
}
