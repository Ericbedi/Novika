import React from "react";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getHomeConfig } from "@/server/storefront/home-config";
import { StorefrontLayoutClient } from "./storefront-layout-client";
import { ShopLocaleProvider, DEFAULT_SHOP_LOCALE, type ShopLocale } from "@/lib/shop-locale";
import { getCountryByCode } from "@/config/countries";
import { headers } from "next/headers";
import { VisitorCountryProvider } from "@/lib/visitor-country";

/** Pays, devise et ville réels de la boutique, lus dans la base. */
async function loadShopLocale(slug: string): Promise<ShopLocale> {
  try {
    const supabase = await createClient();
    const { data } = await (supabase as any).from("shops").select("country_code, primary_currency").eq("slug", slug).maybeSingle();
    const code = String(data?.country_code || "").toUpperCase();
    const c = getCountryByCode(code);
    if (!c) return DEFAULT_SHOP_LOCALE;
    const flag = code.length === 2 ? String.fromCodePoint(...[...code].map((ch) => 127397 + ch.charCodeAt(0))) : "";
    return {
      country: code,
      countryName: c.name,
      currency: String(data?.primary_currency || c.currency || "XOF").toUpperCase(),
      capital: c.majorCities?.[0] || c.name,
      flag,
    };
  } catch {
    return DEFAULT_SHOP_LOCALE;
  }
}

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
  const locale = await loadShopLocale(storeSlug);
  const h = await headers();
  const raw = String(h.get("x-vercel-ip-country") || "").toUpperCase();
  const visitorCountry = /^[A-Z]{2}$/.test(raw) ? raw : null;
  return (
    <ShopLocaleProvider value={locale}>
      <VisitorCountryProvider value={visitorCountry}>
        <StorefrontLayoutClient storeSlug={storeSlug} initialHomeConfig={initialHomeConfig}>
          {children}
        </StorefrontLayoutClient>
      </VisitorCountryProvider>
    </ShopLocaleProvider>
  );
}
