import React from "react";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { sanitizeHomeConfig } from "@/lib/storefront-home-config";
import { StorefrontLayoutClient } from "./storefront-layout-client";

/** Personnalisation publique de la boutique, lue une seule fois par requête. */
const getHomeConfig = cache(async (slug: string) => {
  try {
    const supabase = await createClient();
    const { data } = await (supabase as any).rpc("shop_home_public", { p_slug: slug });
    return sanitizeHomeConfig(data);
  } catch {
    return {};
  }
});

export default async function StorefrontLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ store: string }>;
}) {
  const { store } = await params;
  const storeSlug = store.replace(/[^a-z0-9-]/gi, "").slice(0, 60);
  const initialHomeConfig = await getHomeConfig(storeSlug);
  return (
    <StorefrontLayoutClient storeSlug={storeSlug} initialHomeConfig={initialHomeConfig}>
      {children}
    </StorefrontLayoutClient>
  );
}
