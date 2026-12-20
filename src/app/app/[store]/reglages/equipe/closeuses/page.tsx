import React from "react";
import { createClient } from "@/lib/supabase/server";
import { ClosersClient } from "./closers-client";

export default async function ClosersPage({ params }: { params: Promise<{ store: string }> }) {
  const { store } = await params;
  // Une closeuse est toujours rattachée au pays de la boutique
  const supabase = await createClient();
  const { data: shop } = await supabase.from("shops").select("country_code").eq("slug", store).maybeSingle();
  const shopCountry = String(shop?.country_code || "").toUpperCase() || null;
  return <ClosersClient storeSlug={store} shopCountry={shopCountry} />;
}
