import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { Database } from "@/types/database.types";
import { getSupabaseEnv } from "./env";

/**
 * Client Supabase sans cookies pour les lectures publiques de la vitrine.
 * Un visiteur de la vitrine est anonyme : ce client lit les mêmes données sans rendre la page dynamique,
 * ce qui permet de la mettre en cache pour tous les visiteurs.
 */
export function createPublicClient() {
  const { url, anonKey } = getSupabaseEnv();
  return createSupabaseClient<Database>(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
