/**
 * Suivi client d'une commande : traduit ce que la base renvoie (statut, événements) en une vue simple.
 * Jamais de téléphone du client, d'adresse, de GPS ni de note interne.
 */

export type TrackLang = "fr" | "en";

export interface TrackingRaw {
  success: boolean;
  order_number?: string;
  first_name?: string;
  status?: string;
  city?: string | null;
  country_code?: string | null;
  created_at?: string;
  updated_at?: string;
  shop_name?: string;
  shop_slug?: string;
  color?: string | null;
  lang?: string | null;
  shop_whatsapp?: string | null;
  closer_phone?: string | null;
  items?: { name: string; quantity: number }[];
  events?: { status: string; at: string }[];
}

export interface TrackingStepView {
  key: string;
  label: string;
  at: string | null;
  done: boolean;
  current: boolean;
}

export interface TrackingView {
  orderNumber: string;
  firstName: string;
  shopName: string;
  shopSlug: string;
  color: string | null;
  lang: TrackLang;
  city: string | null;
  status: string;
  headline: string;
  detail: string;
  /** « alert » : la commande n'avance pas normalement (report, échec, annulation…) */
  tone: "progress" | "done" | "alert";
  steps: TrackingStepView[];
  items: { name: string; quantity: number }[];
  /** Numéro WhatsApp international (chiffres seulement) de la closeuse du pays, sinon celui de la boutique */
  whatsapp: string | null;
  updatedAt: string | null;
}

/** Étapes normales, dans l'ordre. */
const STEPS = ["received", "confirmed", "prepared", "shipped", "delivered"] as const;
type StepKey = (typeof STEPS)[number];

/** Rang de chaque statut de la base dans la frise (les statuts hors frise n'ont pas de rang). */
const RANK: Record<string, StepKey> = {
  pending: "received",
  pending_stock: "received",
  variant_unavailable: "received",
  confirmed: "confirmed",
  prepared: "prepared",
  scheduled: "prepared",
  shipped: "shipped",
  delivered: "delivered",
};

const TEXT: Record<TrackLang, {
  steps: Record<StepKey, string>;
  status: Record<string, { headline: string; detail: string; tone: "progress" | "done" | "alert" }>;
}> = {
  fr: {
    steps: { received: "Commande reçue", confirmed: "Commande confirmée", prepared: "Colis préparé", shipped: "En cours de livraison", delivered: "Livrée" },
    status: {
      pending: { headline: "Commande reçue", detail: "Notre équipe va vous appeler pour confirmer votre commande.", tone: "progress" },
      pending_stock: { headline: "Commande en préparation", detail: "Votre commande est enregistrée, notre équipe vous tient informé.", tone: "progress" },
      variant_unavailable: { headline: "Nous devons vous joindre", detail: "Notre équipe vous contacte pour confirmer votre choix.", tone: "alert" },
      confirmed: { headline: "Commande confirmée", detail: "Votre commande est confirmée et en cours de préparation.", tone: "progress" },
      prepared: { headline: "Colis préparé", detail: "Votre colis est prêt, il sera bientôt remis au livreur.", tone: "progress" },
      scheduled: { headline: "Livraison programmée", detail: "Votre livraison est programmée, le livreur vous contactera.", tone: "progress" },
      shipped: { headline: "En cours de livraison", detail: "Le livreur est en route. Gardez votre téléphone à portée de main.", tone: "progress" },
      delivered: { headline: "Commande livrée", detail: "Votre colis a été remis. Merci pour votre confiance.", tone: "done" },
      unreachable: { headline: "Nous n'arrivons pas à vous joindre", detail: "Rappelez-nous ou écrivez-nous sur WhatsApp pour convenir de la livraison.", tone: "alert" },
      no_answer: { headline: "Nous n'arrivons pas à vous joindre", detail: "Rappelez-nous ou écrivez-nous sur WhatsApp pour convenir de la livraison.", tone: "alert" },
      postponed: { headline: "Livraison reportée", detail: "La livraison est reportée à une date convenue avec vous.", tone: "alert" },
      failed: { headline: "Livraison non aboutie", detail: "Le livreur n'a pas pu vous remettre le colis. Notre équipe vous recontacte.", tone: "alert" },
      returned: { headline: "Colis retourné", detail: "Le colis n'a pas pu être remis et est retourné à la boutique.", tone: "alert" },
      cancelled: { headline: "Commande annulée", detail: "Cette commande est annulée. Écrivez-nous si vous avez une question.", tone: "alert" },
      rejected: { headline: "Commande annulée", detail: "Cette commande est annulée. Écrivez-nous si vous avez une question.", tone: "alert" },
      rejected_invalid_number: { headline: "Commande annulée", detail: "Le numéro indiqué n'a pas permis de vous joindre. Passez une nouvelle commande si besoin.", tone: "alert" },
      lost_unreachable: { headline: "Commande annulée", detail: "Nous n'avons pas pu vous joindre. Passez une nouvelle commande si besoin.", tone: "alert" },
      duplicate: { headline: "Commande en double", detail: "Cette commande a été regroupée avec une autre. Écrivez-nous si besoin.", tone: "alert" },
    },
  },
  en: {
    steps: { received: "Order received", confirmed: "Order confirmed", prepared: "Parcel prepared", shipped: "Out for delivery", delivered: "Delivered" },
    status: {
      pending: { headline: "Order received", detail: "Our team will call you to confirm your order.", tone: "progress" },
      pending_stock: { headline: "Order being prepared", detail: "Your order is registered, our team keeps you informed.", tone: "progress" },
      variant_unavailable: { headline: "We need to reach you", detail: "Our team will contact you to confirm your choice.", tone: "alert" },
      confirmed: { headline: "Order confirmed", detail: "Your order is confirmed and being prepared.", tone: "progress" },
      prepared: { headline: "Parcel prepared", detail: "Your parcel is ready and will soon be handed to the courier.", tone: "progress" },
      scheduled: { headline: "Delivery scheduled", detail: "Your delivery is scheduled, the courier will contact you.", tone: "progress" },
      shipped: { headline: "Out for delivery", detail: "The courier is on the way. Keep your phone within reach.", tone: "progress" },
      delivered: { headline: "Order delivered", detail: "Your parcel has been handed over. Thank you for your trust.", tone: "done" },
      unreachable: { headline: "We cannot reach you", detail: "Call us back or message us on WhatsApp to arrange the delivery.", tone: "alert" },
      no_answer: { headline: "We cannot reach you", detail: "Call us back or message us on WhatsApp to arrange the delivery.", tone: "alert" },
      postponed: { headline: "Delivery postponed", detail: "The delivery is postponed to a date agreed with you.", tone: "alert" },
      failed: { headline: "Delivery unsuccessful", detail: "The courier could not hand over the parcel. Our team will contact you.", tone: "alert" },
      returned: { headline: "Parcel returned", detail: "The parcel could not be delivered and is back at the shop.", tone: "alert" },
      cancelled: { headline: "Order cancelled", detail: "This order is cancelled. Message us if you have a question.", tone: "alert" },
      rejected: { headline: "Order cancelled", detail: "This order is cancelled. Message us if you have a question.", tone: "alert" },
      rejected_invalid_number: { headline: "Order cancelled", detail: "We could not reach you with the number provided. Place a new order if needed.", tone: "alert" },
      lost_unreachable: { headline: "Order cancelled", detail: "We could not reach you. Place a new order if needed.", tone: "alert" },
      duplicate: { headline: "Duplicate order", detail: "This order was merged with another one. Message us if needed.", tone: "alert" },
    },
  },
};

export function normalizeTrackLang(v: unknown): TrackLang {
  return String(v || "").toLowerCase().startsWith("en") ? "en" : "fr";
}

/** Construit la vue publique. `whatsapp` est déjà normalisé côté serveur (chiffres internationaux). */
export function buildTrackingView(raw: TrackingRaw, whatsapp: string | null): TrackingView | null {
  if (!raw?.success || !raw.order_number) return null;
  const lang = normalizeTrackLang(raw.lang);
  const t = TEXT[lang];
  const status = String(raw.status || "pending");
  const info = t.status[status] || t.status.pending;

  // Première date à laquelle chaque étape a été atteinte, d'après l'historique réel
  const reachedAt = new Map<StepKey, string>();
  let maxRank = -1;
  for (const e of raw.events || []) {
    const key = RANK[String(e.status)];
    if (!key) continue;
    if (!reachedAt.has(key)) reachedAt.set(key, e.at);
    maxRank = Math.max(maxRank, STEPS.indexOf(key));
  }
  const ownRank = RANK[status] ? STEPS.indexOf(RANK[status]) : -1;
  const reached = Math.max(maxRank, ownRank, 0);
  const onTrack = ownRank >= 0;
  if (!reachedAt.has("received") && raw.created_at) reachedAt.set("received", raw.created_at);

  const steps: TrackingStepView[] = STEPS.map((key, i) => ({
    key,
    label: t.steps[key],
    at: reachedAt.get(key) || null,
    done: i < reached || (i === reached && status === "delivered"),
    // Hors frise (report, échec, annulation) : aucune étape n'est présentée comme en cours
    current: onTrack && i === reached && status !== "delivered",
  }));

  return {
    orderNumber: raw.order_number,
    firstName: raw.first_name || "",
    shopName: raw.shop_name || "",
    shopSlug: raw.shop_slug || "",
    color: raw.color && /^#[0-9a-f]{6}$/i.test(raw.color) ? raw.color : null,
    lang,
    city: raw.city || null,
    status,
    headline: info.headline,
    detail: info.detail,
    tone: info.tone,
    steps,
    items: (raw.items || []).map((i) => ({ name: String(i.name || ""), quantity: Number(i.quantity) || 1 })),
    whatsapp,
    updatedAt: raw.updated_at || null,
  };
}
