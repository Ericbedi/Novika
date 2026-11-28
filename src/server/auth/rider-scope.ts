import type { SupabaseClient } from "@supabase/supabase-js";

const digits = (v?: string | null) => (v || "").replace(/\D/g, "").slice(-8);
const norm = (v?: string | null) => (v || "").trim().toLowerCase();

/** Fiches livreur (table riders) qui correspondent au compte d'équipe : téléphone d'abord, sinon nom. */
export async function riderIdsForMember(
  supabase: SupabaseClient,
  secret: string,
  slug: string,
  member: { email?: string | null; name?: string | null; phone?: string | null }
): Promise<Set<string>> {
  const { data } = await (supabase as any).rpc("riders_list_server", { p_secret: secret, p_slug: slug });
  const riders: any[] = data?.riders || [];
  // Lien explicite (e-mail de connexion enregistré sur la fiche livreur) : prioritaire.
  const email = norm(member.email);
  const linked = email ? riders.filter((r) => norm(r.member_email) === email) : [];
  if (linked.length) return new Set(linked.map((r) => String(r.id)));
  // À défaut : rapprochement par téléphone, sinon par nom, parmi les fiches non liées à un autre compte.
  const mine = riders.filter(
    (r) =>
      !r.member_email &&
      ((digits(member.phone).length >= 6 && digits(r.phone) === digits(member.phone)) ||
        (norm(member.name) && norm(r.name) === norm(member.name)))
  );
  return new Set(mine.map((r) => String(r.id)));
}
