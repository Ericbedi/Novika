import { NextRequest, NextResponse } from "next/server";
import { canUseAiProductGenerator } from "@/config/permissions";
import { createClient } from "@/lib/supabase/server";
import { allowRequest } from "@/server/rate-limit";
import { UserRole } from "@/server/data/types";
import { getAuthFromRequest } from "./request-auth";

type Guard = { ok: true; role: string; email: string } | { ok: false; res: NextResponse };

/**
 * Protège les routes IA : le rôle vient de la session signée (jamais du corps de la requête),
 * et chaque compte est limité en débit pour qu'une clé IA ne puisse pas être épuisée.
 */
export async function guardAi(req: NextRequest): Promise<Guard> {
  const auth = await getAuthFromRequest(req);
  if (!auth) {
    return { ok: false, res: NextResponse.json({ success: false, error: "Session absente ou expirée." }, { status: 401 }) };
  }
  if (!canUseAiProductGenerator(auth.role as UserRole)) {
    return { ok: false, res: NextResponse.json({ success: false, error: "Accès refusé. Réservé à l'administrateur de la boutique." }, { status: 403 }) };
  }
  const key = auth.email.toLowerCase();
  // Limiteur partagé entre toutes les instances (en base) : 15 demandes par minute, 300 par jour et par compte
  const supabase = await createClient();
  if (!(await allowRequest(supabase, `ai-min:${key}`, 15, 60)) || !(await allowRequest(supabase, `ai-day:${key}`, 300, 86400))) {
    return { ok: false, res: NextResponse.json({ success: false, error: "Trop de demandes IA. Réessayez dans une minute." }, { status: 429 }) };
  }
  return { ok: true, role: auth.role, email: auth.email };
}
