import type { SupabaseClient } from "@supabase/supabase-js";

const digits = (v?: string | null) => (v || "").replace(/\D/g, "").slice(-8);
const norm = (v?: string | null) => (v || "").trim().toLowerCase();

/** Fiches livreur (table riders) qui correspondent au compte d'équipe : téléphone d'abord, sinon nom. */
export async function riderIdsForMember(
  supabase: SupabaseClient,
  secret: string,
  slug: string,
  member: { name?: string | null; phone?: string | null }
): Promise<Set<string>> {
  const { data } = await (supabase as any).rpc("riders_list_server", { p_secret: secret, p_slug: slug });
  const riders: any[] = data?.riders || [];
  const mine = riders.filter(
    (r) =>
      (digits(member.phone).length >= 6 && digits(r.phone) === digits(member.phone)) ||
      (norm(member.name) && norm(r.name) === norm(member.name))
  );
  return new Set(mine.map((r) => String(r.id)));
}
