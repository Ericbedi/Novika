import { createAdminClient as createClient } from "@/lib/supabase/admin";

/**
 * Date de départ de la comptabilité d'une boutique : rien d'antérieur n'est compté.
 * Renvoie null si la boutique ou la colonne est introuvable (pas de restriction).
 */
export async function getAccountingStart(slug: string): Promise<string | null> {
  const supabase = (await createClient()) as any;
  const { data } = await supabase.from("shops").select("accounting_start_date").eq("slug", slug).maybeSingle();
  const d = data?.accounting_start_date;
  return typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null;
}

/** Ne laisse jamais une date de début antérieure à la date de départ. */
export function clampFrom(from: string, start: string | null): string {
  return start && from < start ? start : from;
}
