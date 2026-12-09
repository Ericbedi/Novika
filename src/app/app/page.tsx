import { Suspense } from "react";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { AppShell } from "@/components/layout/app-shell";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session-token";
import { listSessionShops } from "@/server/stores/shops-db";

// Page dépendante de la session (cookies) : jamais pré-rendue au build.
export const dynamic = "force-dynamic";

export default async function AppIndexPage() {
  try {
    // Boutique d'arrivée : la première boutique du compte connecté (jamais une boutique d'un autre compte)
    const auth = await verifySessionToken((await cookies()).get(SESSION_COOKIE)?.value);
    if (auth) {
      const shops = await listSessionShops(createAdminClient() as any, auth);
      if (shops.length > 0 && shops[0]?.slug) {
        redirect(`/app/${shops[0].slug}`);
      }
    }
  } catch (e: any) {
    if (e?.digest?.startsWith("NEXT_REDIRECT")) throw e;
  }

  // Si aucune boutique n'existe en base : AppShell affiche proprement l'état zéro
  return (
    <Suspense fallback={null}>
      <AppShell initialStoreSlug="">{null}</AppShell>
    </Suspense>
  );
}
