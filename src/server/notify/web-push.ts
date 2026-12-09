import { createAdminClient } from "@/lib/supabase/admin";

/** Montant lisible : « 19 800 FCFA » (XOF et XAF s'écrivent FCFA). */
export function formatPushAmount(amount: number, currency?: string): string {
  const unit = !currency || currency === "XOF" || currency === "XAF" ? "FCFA" : currency;
  return `${Math.round(amount).toLocaleString("fr-FR").replace(/[  ]/g, " ")} ${unit}`;
}

/**
 * Notification push (téléphone / ordinateur) pour une nouvelle commande.
 * Active seulement si NEXT_PUBLIC_VAPID_PUBLIC_KEY et VAPID_PRIVATE_KEY sont configurées. Ne bloque jamais la commande.
 */
export function isPushConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

export interface PushResult {
  configured: boolean;
  targets: number;
  sent: number;
  failed: { status: number | null; reason: string }[];
  error?: string;
}

/** Envoie et rend compte : combien d'appareils visés, combien reçus par le service de notification, et pourquoi les autres ont échoué. */
export async function sendPushDetailed(
  supabase: any,
  secret: string,
  slug: string,
  emails: string[],
  payload: { title: string; body: string; url: string; tag?: string; icon?: string },
  includeOwner: boolean
): Promise<PushResult> {
  const out: PushResult = { configured: isPushConfigured(), targets: 0, sent: 0, failed: [] };
  if (!out.configured) return out;
  // Les fonctions push_* ne sont exécutables que par service_role : on passe toujours par le client admin,
  // quel que soit le client reçu (anon ou cookie), sinon Postgres refuse avec « permission denied ».
  const admin: any = await createAdminClient();
  try {
    const { data, error } = await admin.rpc("push_targets_server", {
      p_secret: secret,
      p_slug: slug,
      p_emails: emails.map((e) => e.toLowerCase()),
      p_include_owner: includeOwner,
    });
    if (error) {
      out.error = `lecture des appareils : ${String(error.message || error).slice(0, 120)}`;
      return out;
    }
    const subs: { endpoint: string; p256dh: string; auth: string }[] = data?.subs || [];
    out.targets = subs.length;
    if (!subs.length) return out;
    // web-push est un module CommonJS : on accepte les deux formes d'export selon le bundler
    const mod: any = await import("web-push");
    const webpush = mod.default ?? mod;
    webpush.setVapidDetails(
      process.env.VAPID_SUBJECT || "mailto:contact@novika.app",
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY as string,
      process.env.VAPID_PRIVATE_KEY as string
    );
    await Promise.all(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify({ ...payload, tag: payload.tag || "novika-order" }),
            { TTL: 3600, urgency: "high" }
          );
          out.sent += 1;
        } catch (e: any) {
          const status = typeof e?.statusCode === "number" ? e.statusCode : null;
          if (status === 404 || status === 410) {
            // Abonnement expiré ou désinstallé : on le retire, la personne devra réactiver les alertes
            await admin.rpc("push_delete_server", { p_secret: secret, p_endpoint: s.endpoint });
          }
          out.failed.push({ status, reason: String(e?.body || e?.message || "").slice(0, 160) });
        }
      })
    );
  } catch (e: any) {
    out.error = String(e?.message || e).slice(0, 160);
  }
  return out;
}

export async function sendOrderPush(
  supabase: any,
  secret: string,
  slug: string,
  closerEmail: string | null | undefined,
  payload: { title: string; body: string; url: string; tag?: string; icon?: string },
  includeOwner = true
): Promise<void> {
  const r = await sendPushDetailed(supabase, secret, slug, closerEmail ? [closerEmail] : [], payload, includeOwner);
  // Une ligne par envoi : visible dans les journaux Vercel, sans aucune donnée personnelle
  console.log(`[Push] ${slug} configuré=${r.configured} appareils=${r.targets} envoyés=${r.sent} échecs=${JSON.stringify(r.failed)}${r.error ? " erreur=" + r.error : ""}`);
}
