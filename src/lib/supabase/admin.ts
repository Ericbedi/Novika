import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { createClient as createCookieClient } from "./server";
import { getSupabaseEnv } from "./env";

/**
 * Client serveur pour les fonctions « _server » (protégées par le secret serveur).
 * - Avec SUPABASE_SERVICE_ROLE_KEY : ces appels passent par la clé service_role, côté serveur uniquement.
 *   Une fois cette clé en place, l'accès anonyme à ces fonctions peut être retiré sans rien casser.
 * - Sans la clé : repli sur le client actuel (même comportement qu'avant).
 * La clé n'est jamais envoyée au navigateur (pas de préfixe NEXT_PUBLIC_).
 */
export async function createAdminClient(): Promise<any> {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || key.trim() === "") return createCookieClient();
  const { url } = getSupabaseEnv();
  return createSupabaseClient(url, key.trim(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
