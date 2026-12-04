
/** Montant lisible : « 19 800 FCFA » (XOF et XAF s'écrivent FCFA). */
export function formatPushAmount(amount: number, currency?: string): string {
  const unit = !currency || currency === "XOF" || currency === "XAF" ? "FCFA" : currency;
  return `${Math.round(amount).toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g, " ")} ${unit}`;
}

/**
 * Notification push (téléphone / ordinateur) pour une nouvelle commande.
 * Active seulement si NEXT_PUBLIC_VAPID_PUBLIC_KEY et VAPID_PRIVATE_KEY sont configurées. Ne bloque jamais la commande.
 */
export function isPushConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

export async function sendOrderPush(
  supabase: any,
  secret: string,
  slug: string,
  closerEmail: string | null | undefined,
  payload: { title: string; body: string; url: string; tag?: string },
  includeOwner = true
): Promise<void> {
  if (!isPushConfigured()) return;
  try {
    const { data } = await supabase.rpc("push_targets_server", {
      p_secret: secret,
      p_slug: slug,
      p_emails: closerEmail ? [closerEmail.toLowerCase()] : [],
      p_include_owner: includeOwner,
    });
    const subs: { endpoint: string; p256dh: string; auth: string }[] = data?.subs || [];
    if (!subs.length) return;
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
        } catch (e: any) {
          if (e?.statusCode === 404 || e?.statusCode === 410) {
            await supabase.rpc("push_delete_server", { p_secret: secret, p_endpoint: s.endpoint });
          } else {
            console.error("[Push] envoi refusé:", e?.statusCode || "", String(e?.body || e?.message || "").slice(0, 120));
          }
        }
      })
    );
  } catch {
    /* ignoré */
  }
}
