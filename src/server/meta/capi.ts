import { createHash } from "crypto";
import type { ShopPixel, StorePixelSettings } from "@/lib/meta-pixels";
import { loadPixelConfig } from "./pixel-config";

const sha = (v: string) => createHash("sha256").update(v).digest("hex");
const norm = (v?: string | null) => (v || "").trim().toLowerCase();

export interface CapiOrder {
  orderNumber: string;
  total: number;
  currency?: string;
  phone?: string;
  name?: string;
  city?: string;
  country?: string;
  productIds?: string[];
  quantity?: number;
  meta?: { fbp?: string; fbc?: string; ua?: string; ip?: string; url?: string } | null;
}

function userData(o: CapiOrder) {
  const digits = (o.phone || "").replace(/\D/g, "");
  const first = norm((o.name || "").split(/\s+/)[0]);
  const ud: Record<string, unknown> = {};
  if (digits) {
    ud.ph = [sha(digits)];
    ud.external_id = [sha(digits)];
  }
  if (first) ud.fn = [sha(first)];
  if (o.city) ud.ct = [sha(norm(o.city).replace(/\s+/g, ""))];
  if (o.country) ud.country = [sha(norm(o.country))];
  if (o.meta?.ip) ud.client_ip_address = o.meta.ip;
  if (o.meta?.ua) ud.client_user_agent = o.meta.ua;
  if (o.meta?.fbp) ud.fbp = o.meta.fbp;
  if (o.meta?.fbc) ud.fbc = o.meta.fbc;
  return ud;
}

function appliesTo(p: ShopPixel, productIds: string[] = []) {
  return p.applyToAllProducts || (p.productIds || []).some((id) => productIds.includes(id));
}

/**
 * Envoi serveur (API Conversions de Meta) pour les pixels de la boutique configurés sur ce moment :
 * « on_order » = à la commande (même identifiant d'événement que le navigateur → pas de doublon),
 * « on_delivery » = quand la commande passe en « Livrée » (achat réel).
 * Jamais bloquant : une erreur Meta n'empêche ni la commande ni le changement de statut.
 */
export async function sendCapiEvent(storeSlug: string, trigger: "on_order" | "on_delivery", order: CapiOrder): Promise<number> {
  const cfg = await loadPixelConfig(storeSlug);
  const pixels = (cfg?.pixels || []).filter(
    (p) => p.isActive && p.capiEnabled && p.capiToken && (p.capiTrigger || "on_order") === trigger && appliesTo(p, order.productIds)
  );
  if (!pixels.length) return 0;
  const settings: StorePixelSettings = cfg?.settings || { storeSlug, orderEventToSend: "Purchase" };
  const eventName = trigger === "on_delivery" ? "Purchase" : settings.orderEventToSend || "Purchase";
  const eventId = trigger === "on_delivery" ? `evt_delivered_${order.orderNumber}` : `evt_order_${order.orderNumber}`;
  const hasBrowser = Boolean(order.meta?.ua);
  let sent = 0;
  await Promise.all(
    pixels.map(async (p) => {
      try {
        const body: Record<string, unknown> = {
          data: [
            {
              event_name: eventName,
              event_time: Math.floor(Date.now() / 1000),
              event_id: eventId,
              action_source: hasBrowser ? "website" : "system_generated",
              ...(order.meta?.url ? { event_source_url: order.meta.url } : {}),
              user_data: userData(order),
              custom_data: {
                value: Math.round(Number(order.total) || 0),
                currency: order.currency === "XAF" ? "XAF" : "XOF",
                order_id: order.orderNumber,
                content_ids: order.productIds || [],
                content_type: "product",
                num_items: order.quantity || 1,
              },
            },
          ],
          access_token: p.capiToken,
          ...(p.testEventCode ? { test_event_code: p.testEventCode } : {}),
        };
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 4000);
        const res = await fetch(`https://graph.facebook.com/v21.0/${p.pixelId}/events`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: ctrl.signal,
        }).finally(() => clearTimeout(t));
        if (res.ok) sent++;
        else console.warn("[CAPI] refus Meta", p.pixelId, res.status);
      } catch {
        /* jamais bloquant */
      }
    })
  );
  return sent;
}

/** Événement de test réel envoyé à Meta (visible dans « Tester les événements »). */
export async function sendCapiTest(pixel: ShopPixel): Promise<{ ok: boolean; status: number; body: unknown }> {
  const res = await fetch(`https://graph.facebook.com/v21.0/${pixel.pixelId}/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      data: [{ event_name: "PageView", event_time: Math.floor(Date.now() / 1000), action_source: "system_generated", user_data: { external_id: [sha("novika-test")] } }],
      access_token: pixel.capiToken,
      ...(pixel.testEventCode ? { test_event_code: pixel.testEventCode } : {}),
    }),
  });
  return { ok: res.ok, status: res.status, body: await res.json().catch(() => ({})) };
}
