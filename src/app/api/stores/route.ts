import { listOwnerShops } from "@/server/auth/shop-owner";
import { NextRequest, NextResponse } from "next/server";
import { getAllStores } from "@/server/data/store-repository";
import { createClient } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const email = searchParams.get("email");

    const supabase = await createClient();

    let dbStores: any[] | null = null;
    let error: unknown = null;
    if (email) {
      dbStores = await listOwnerShops(supabase, email.trim().toLowerCase());
    } else {
      const res = await (supabase as any)
        .from("shops")
        .select("id,name,slug,country_code,primary_currency,created_at")
        .order("created_at", { ascending: true });
      dbStores = res.data;
      error = res.error;
    }

    if (!error && dbStores) {
      if (dbStores.length === 0) {
        return NextResponse.json({ stores: [], source: "supabase" });
      }

      const mappedStores = dbStores.map((s: any) => ({
        id: s.id,
        name: s.name,
        slug: s.slug,
        country: s.country_code,
        countryName: s.country_name || s.country_code,
        flag: s.flag || "🌍",
        currency: s.primary_currency || s.currency,
        whatsappNumber: s.whatsapp_number || "",
        role: "owner" as const,
        status: "active" as const,
        orderCount: 0,
        productCount: 0,
      }));
      return NextResponse.json({ stores: mappedStores, source: "supabase" });
    }
  } catch (err) {
    console.warn("[Stores API] Supabase fallback to local repository:", err);
  }

  // Fallback to local store repository (seulement pour démo ou sans filtre email spécifique)
  const stores = getAllStores();
  return NextResponse.json({ stores, source: "local" });
}
