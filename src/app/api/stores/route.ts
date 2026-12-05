import { NextRequest, NextResponse } from "next/server";
import { createAdminClient as createClient } from "@/lib/supabase/admin";
import { getAuthFromRequest } from "@/server/auth/request-auth";
import { listSessionShops, shopToStore } from "@/server/stores/shops-db";

export const dynamic = "force-dynamic";

/** Boutiques du compte connecté (jamais celles des autres comptes). */
export async function GET(req: NextRequest) {
  const auth = await getAuthFromRequest(req);
  if (!auth) return NextResponse.json({ error: "Session absente ou expirée." }, { status: 401 });
  const supabase = await createClient();
  const rows = await listSessionShops(supabase, auth);
  return NextResponse.json({ stores: rows.map((s) => shopToStore(s, auth.role)), source: "supabase" });
}
