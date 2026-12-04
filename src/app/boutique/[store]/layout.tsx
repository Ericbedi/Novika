import React from "react";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getHomeConfig } from "@/server/storefront/home-config";
import { StorefrontLayoutClient } from "./storefront-layout-client";

/** Icône d'onglet propre à la boutique (logo, sinon première lettre de son nom sur sa couleur). */
export async function generateMetadata({ params }: { params: Promise<{ store: string }> }): Promise<Metadata> {
  const { store } = await params;
  const slug = store.replace(/[^a-z0-9-]/gi, "").slice(0, 60);
  const icon = `/api/shop-icon?store=${slug}`;
  // Le nom de la boutique (et non celui de la plateforme) dans le titre des onglets
  let shopName = "";
  try {
    const supabase = await createClient();
    const { data } = await (supabase as any).from("shops").select("name").eq("slug", slug).maybeSingle();
    shopName = data?.name || "";
  } catch {
    /* titre par défaut */
  }
  return {
    ...(shopName ? { title: { default: shopName, template: `%s · ${shopName}` } } : {}),
    icons: { icon: [{ url: icon }], shortcut: [{ url: icon }], apple: [{ url: icon }] },
  };
}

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
