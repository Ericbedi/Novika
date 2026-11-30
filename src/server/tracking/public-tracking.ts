import { createClient } from "@/lib/supabase/server";
import { buildTrackingView, type TrackingRaw, type TrackingView } from "@/lib/order-tracking";
import { normalizeWhatsAppNumber } from "@/lib/whatsapp-number";
import { getCountryByCode } from "@/config/countries";

/** Charge le suivi public d'une commande par son jeton. Renvoie null si le jeton est inconnu ou expiré. */
export async function loadPublicTracking(token: string): Promise<TrackingView | null> {
  if (!token || token.length < 20 || token.length > 80 || !/^[A-Za-z0-9_-]+$/.test(token)) return null;
  try {
    const supabase = await createClient();
    const { data, error } = await (supabase as any).rpc("order_tracking_public", { p_token: token }); // eslint-disable-line @typescript-eslint/no-explicit-any
    if (error || !data) return null;
    const raw = data as TrackingRaw;
    if (!raw.success) return null;
    const dial = getCountryByCode(raw.country_code || undefined)?.dialCode;
    // La closeuse de la commande d'abord, sinon le numéro WhatsApp de la boutique
    const whatsapp = normalizeWhatsAppNumber(raw.closer_phone, dial) || normalizeWhatsAppNumber(raw.shop_whatsapp, dial);
    return buildTrackingView(raw, whatsapp);
  } catch {
    return null;
  }
}
