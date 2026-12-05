import React, { Suspense } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { ProductsRemoteSync } from "@/components/products/products-remote-sync";
import { MOCK_STORES } from "@/mock-data/stores";
import { createClient as createPublicClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { StoreCurrencyProvider } from "@/lib/store-currency";

/** Devise enregistrée pour la boutique (GNF pour une boutique de Guinée, même si le propriétaire est ailleurs). */
async function loadStoreCurrency(slug: string): Promise<string> {
  try {
    // Client public sans cookies : la page reste statique (aucun appel à cookies() ici)
    const { url, anonKey } = getSupabaseEnv() as any;
    const supabase = createPublicClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data } = await (supabase as any).from("shops").select("primary_currency").eq("slug", slug).maybeSingle();
    return String(data?.primary_currency || "XOF").toUpperCase();
  } catch {
    return "XOF";
  }
}

export const revalidate = 300;

export function generateStaticParams() {
  return MOCK_STORES.map((s) => ({ store: s.slug }));
}

export default async function StoreLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ store: string }>;
}) {
  const { store } = await params;
  const currency = await loadStoreCurrency(store);

  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Chargement de la boutique...</div>}>
      <StoreCurrencyProvider currency={currency}>
        <AppShell initialStoreSlug={store}>
          <ProductsRemoteSync storeSlug={store} />
          {children}
        </AppShell>
      </StoreCurrencyProvider>
    </Suspense>
  );
}
