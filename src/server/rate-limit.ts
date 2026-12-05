import { createHash } from "crypto";
import type { NextRequest } from "next/server";

/** Adresse IP du visiteur (Vercel place la vraie IP en premier dans x-forwarded-for). */
export function clientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for") || "";
  return fwd.split(",")[0].trim() || req.headers.get("x-real-ip") || "inconnue";
}

/**
 * Limiteur de débit partagé entre toutes les instances (stocké en base).
 * Renvoie false quand la limite est dépassée. En cas de panne du limiteur, laisse passer
 * (mieux vaut accepter une vraie commande qu'en perdre une).
 */
export async function allowRequest(supabase: unknown, key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const secret = process.env.PRODUCT_SYNC_SECRET;
  if (!secret) return true;
  try {
    const { data, error } = await (supabase as any).rpc("rate_limit_hit", {
      p_secret: secret,
      p_key: key,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });
    if (error) return true;
    return data !== false;
  } catch {
    return true;
  }
}

export const TOO_MANY = { success: false, error: "Trop de demandes. Réessayez dans quelques minutes.", code: "RATE_LIMITED" };

/**
 * Clé de limitation pour un visiteur, sans jamais stocker son adresse IP :
 * l'IP est hachée (salée avec un secret serveur) avant d'entrer dans la base.
 */
export function visitorRateKey(req: NextRequest, scope: string): string {
  const salt = process.env.AUTH_COOKIE_SECRET || "";
  const digest = createHash("sha256").update(`${clientIp(req)}|${salt}`).digest("hex").slice(0, 32);
  return `${scope}:${digest}`;
}
