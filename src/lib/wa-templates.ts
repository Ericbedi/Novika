/**
 * Modèles de messages WhatsApp des closeuses. Modifiables par la boutique (Réglages > WhatsApp),
 * enregistrés dans brand.waTemplates. Variables : {nom} {commande} {produit} {montant} {ville} {lien}.
 */

export type WaTemplateKey = "confirm" | "shipped" | "followup" | "new_order" | "abandoned";
export type WaTemplates = Record<WaTemplateKey, string>;

export const WA_TEMPLATE_KEYS: WaTemplateKey[] = ["confirm", "shipped", "followup", "new_order", "abandoned"];
export const WA_TEMPLATE_MAX = 600;

export const WA_TEMPLATE_LABELS: Record<WaTemplateKey, { title: string; hint: string }> = {
  confirm: { title: "Confirmation de commande", hint: "Pour une commande à confirmer ou confirmée." },
  shipped: { title: "Colis en route", hint: "Quand la commande est expédiée. Le lien de suivi s'ajoute avec {lien}." },
  followup: { title: "Client injoignable", hint: "Relance quand le client ne répond pas." },
  new_order: { title: "Nouvelle commande", hint: "Envoyé au client après une commande saisie à la main (bouton « Contacter sur WhatsApp »)." },
  abandoned: { title: "Panier abandonné", hint: "Relance d'un client qui a commencé une commande sans la valider. {produit} = nom du produit." },
};

export const WA_VARIABLES = ["{nom}", "{commande}", "{produit}", "{montant}", "{ville}", "{lien}"] as const;

export const DEFAULT_WA_TEMPLATES: WaTemplates = {
  confirm: "Bonjour {nom}, nous vous contactons au sujet de votre commande {commande} : {produit}, d'un montant de {montant}. Pourriez-vous nous confirmer votre disponibilité pour la livraison à {ville} ? Merci beaucoup et très bonne journée.",
  shipped: "Bonjour {nom}, bonne nouvelle : votre commande {commande} ({produit}) est en route et sera livrée très prochainement. Merci de préparer {montant} pour le paiement à la livraison. Vous pouvez suivre votre commande ici : {lien}. Merci de votre confiance !",
  followup: "Bonjour {nom}, nous avons essayé de vous joindre au sujet de votre commande {commande}. Quand pouvons-nous vous livrer à {ville} ?",
  new_order: "Bonjour {nom}, votre commande de {produit} d'un montant de {montant} a bien été enregistrée pour livraison à {ville}. Êtes-vous bien disponible pour réceptionner le colis ? Merci de votre confiance !",
  abandoned: "Bonjour {nom}, vous avez commencé la commande de {produit} sur notre boutique. Souhaitez-vous la finaliser ? Paiement à la livraison.",
};

/** Fusionne les modèles de la boutique avec les modèles par défaut (un modèle vide revient au défaut). */
export function resolveWaTemplates(custom: unknown): WaTemplates {
  const out = { ...DEFAULT_WA_TEMPLATES };
  if (custom && typeof custom === "object") {
    for (const k of WA_TEMPLATE_KEYS) {
      const v = (custom as Record<string, unknown>)[k];
      if (typeof v === "string" && v.trim()) out[k] = v.trim().slice(0, WA_TEMPLATE_MAX);
    }
  }
  return out;
}

/** Quel modèle utiliser selon le statut de la commande. */
export function templateKeyForStatus(status: string): WaTemplateKey {
  if (status === "shipped") return "shipped";
  if (status === "unreachable" || status === "no_answer" || status === "postponed" || status === "failed") return "followup";
  return "confirm";
}

export interface WaVars {
  nom: string;
  commande: string;
  produit: string;
  montant: string;
  ville: string;
  lien: string;
}

/** Remplace les variables ; une variable sans valeur disparaît proprement (pas de « {lien} » brut chez le client). */
export function renderWaTemplate(template: string, vars: WaVars): string {
  return template
    .replace(/\{(nom|commande|produit|montant|ville|lien)\}/g, (_, k: keyof WaVars) => vars[k] || "")
    .replace(/\(\s*\)/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([.,?!])/g, "$1")
    .replace(/\s*:\s*$/g, "")
    .trim();
}

/** Nettoyage serveur : seulement les 3 clés connues, texte borné. */
export function sanitizeWaTemplates(input: unknown): Partial<WaTemplates> | null {
  if (!input || typeof input !== "object") return null;
  const out: Partial<WaTemplates> = {};
  for (const k of WA_TEMPLATE_KEYS) {
    const v = (input as Record<string, unknown>)[k];
    if (typeof v === "string") out[k] = v.trim().slice(0, WA_TEMPLATE_MAX);
  }
  return out;
}

export interface WaOrderLike {
  customerName: string;
  orderNumber: string;
  city?: string;
  totalAmount: number;
  currency?: string;
  items?: { productName: string }[];
  trackingToken?: string;
}

/** Variables d'un message pour une commande ; `origin` sert à bâtir le lien public de suivi. */
export function orderWaVars(order: WaOrderLike, origin: string): WaVars {
  const first = order.items?.[0]?.productName || "";
  const extra = (order.items?.length || 0) - 1;
  const cur = !order.currency || order.currency === "XOF" || order.currency === "XAF" ? "F CFA" : order.currency;
  return {
    nom: (order.customerName || "").split(" ")[0] || "Client",
    commande: order.orderNumber,
    produit: first ? (extra > 0 ? `${first} et ${extra} autre${extra > 1 ? "s" : ""}` : first) : "votre commande",
    montant: `${Math.round(order.totalAmount).toLocaleString("fr-FR")} ${cur}`,
    ville: order.city || "",
    lien: order.trackingToken ? `${origin}/suivi/${order.trackingToken}` : "",
  };
}
