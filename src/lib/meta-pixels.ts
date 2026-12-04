import { createHash } from "crypto";

// Prompt 05-Px : Jusqu'à 3 pixels Facebook (Meta) par boutique
// Sécurité : Validation stricte 15-16 chiffres, non-doublons, isolation multi-boutique,
// masquage du jeton CAPI, audit log et conformité vie privée (hachage SHA-256).

export interface ShopPixel {
  id: string;
  storeSlug: string;
  name: string;
  pixelId: string; // 15 à 16 chiffres uniquement
  isActive: boolean;
  applyToAllProducts: boolean;
  productIds: string[];
  capiEnabled: boolean;
  capiToken?: string; // Jamais renvoyé en clair au navigateur
  capiTokenSaved?: boolean;
  capiTrigger: "on_order" | "on_delivery";
  testEventCode?: string;
  createdAt: string;
  updatedAt: string;
}

/** Comment la commande a été réglée : « prepaid » = achat direct sur le site (payé avant l'envoi), « cod » = paiement à la livraison. */
export type PaymentMode = "prepaid" | "cod";

/**
 * Quand Meta reçoit l'événement « Purchase » :
 * - on_order : dès la commande ;
 * - on_delivery : « Lead » à la commande, puis « Purchase » quand la commande est livrée (chiffres réels) ;
 * - lead_only : « Lead » à la commande, jamais de « Purchase ».
 */
export type PurchaseWhen = "on_order" | "on_delivery" | "lead_only" | "order_and_delivery";

export interface StorePixelSettings {
  storeSlug: string;
  orderEventToSend: "Purchase" | "Lead"; // Ancien réglage (conservé) : événement envoyé à la commande
  /** Réglage par mode de paiement. S'il est absent pour un mode, l'ancien réglage (par pixel) s'applique. */
  paymentEvents?: { prepaid?: PurchaseWhen; cod?: PurchaseWhen };
}

export const PURCHASE_WHEN_VALUES: PurchaseWhen[] = ["on_order", "on_delivery", "lead_only", "order_and_delivery"];

/**
 * Événements Meta d'une commande pour un pixel : celui envoyé à la commande (navigateur + serveur, même event_id)
 * et si un « Purchase » part à la livraison. Source unique, utilisée par la vitrine et par le serveur.
 */
export function resolveOrderEvents(
  settings: Pick<StorePixelSettings, "orderEventToSend" | "paymentEvents"> | null | undefined,
  pixel: Pick<ShopPixel, "capiTrigger"> | null | undefined,
  mode: PaymentMode = "cod"
): { when: PurchaseWhen; orderEvent: "Purchase" | "Lead"; purchaseOnDelivery: boolean } {
  const chosen = settings?.paymentEvents?.[mode];
  // Paiement à la livraison : jamais de « Purchase » à la commande (le client n'a pas encore payé)
  const codOrderPurchase = mode === "cod" && chosen === "on_order";
  const when: PurchaseWhen =
    chosen && PURCHASE_WHEN_VALUES.includes(chosen) && !codOrderPurchase
      ? chosen
      : codOrderPurchase
        ? "on_delivery"
        : pixel?.capiTrigger === "on_delivery"
        ? "on_delivery"
        : settings?.orderEventToSend === "Lead"
          ? "lead_only"
          : "on_order";
  // « order_and_delivery » : « Purchase » à la commande ET un second « Purchase » à la livraison réelle (identifiants distincts)
  const orderEvent: "Purchase" | "Lead" = when === "on_order" || when === "order_and_delivery" ? "Purchase" : "Lead";
  const purchaseOnDelivery = when === "on_delivery" || when === "order_and_delivery";
  return { when, orderEvent, purchaseOnDelivery };
}

export interface PixelAuditLog {
  id: string;
  storeSlug: string;
  action: "create" | "update" | "delete" | "toggle_active";
  pixelId: string;
  pixelName: string;
  performedBy: string;
  timestamp: string;
  details?: string;
}

// Validation de l'ID du Pixel Meta : uniquement des chiffres, 15 à 16 caractères
export function validatePixelId(pixelId: string): { isValid: boolean; error?: string } {
  const clean = pixelId.trim();
  if (!clean) {
    return { isValid: false, error: "L'identifiant du pixel est requis." };
  }
  if (!/^\d+$/.test(clean)) {
    return {
      isValid: false,
      error: "L'identifiant du pixel ne doit contenir que des chiffres (aucun espace ni lettre).",
    };
  }
  if (clean.length < 15 || clean.length > 16) {
    return {
      isValid: false,
      error: "L'identifiant du pixel Meta doit comporter exactement 15 ou 16 chiffres.",
    };
  }
  return { isValid: true };
}

// Vérification de la limite de 3 pixels et des doublons
export function canAddPixel(
  existingPixels: ShopPixel[],
  newPixelId: string,
  ignorePixelInternalId?: string
): { allowed: boolean; error?: string } {
  const otherPixels = ignorePixelInternalId
    ? existingPixels.filter((p) => p.id !== ignorePixelInternalId)
    : existingPixels;

  if (otherPixels.length >= 3) {
    return {
      allowed: false,
      error: "Maximum 3 pixels par boutique atteint. Supprimez un pixel existant pour en ajouter un nouveau.",
    };
  }

  const isDuplicate = otherPixels.some((p) => p.pixelId === newPixelId.trim());
  if (isDuplicate) {
    return {
      allowed: false,
      error: "Cet identifiant de pixel est déjà configuré sur cette boutique. Les doublons sont refusés.",
    };
  }

  return { allowed: true };
}

// Hachage normalisé SHA-256 pour les données de correspondance avancée CAPI (Meta Advanced Matching)
export function hashUserData(value: string, type: "email" | "phone" | "text" = "text"): string {
  if (!value) return "";
  let normalized = value.trim().toLowerCase();

  if (type === "phone") {
    // Normalisation téléphone : supprimer tous les espaces, tirets et le + initial
    normalized = normalized.replace(/\D/g, "");
  }

  return createHash("sha256").update(normalized).digest("hex");
}

// Données de démonstration : UNIQUEMENT pour les tests automatisés (jamais de faux pixel sur une vraie boutique)
const DEMO_PIXELS: Record<string, ShopPixel[]> = {
  "kelio": [
    {
      id: "pix_tg_01",
      storeSlug: "kelio",
      name: "Pixel Togo – Montres & Santé",
      pixelId: "109283746501928",
      isActive: true,
      applyToAllProducts: true,
      productIds: [],
      capiEnabled: true,
      capiToken: "EAAG...mockEncryptedSecretTokenLome01",
      capiTokenSaved: true,
      capiTrigger: "on_order",
      testEventCode: "TEST98231",
      createdAt: "2026-11-01T10:00:00.000Z",
      updatedAt: "2026-11-15T08:30:00.000Z",
    },
    {
      id: "pix_tg_02",
      storeSlug: "kelio",
      name: "Pixel Retargeting Beauté",
      pixelId: "982341098456123",
      isActive: true,
      applyToAllProducts: false,
      productIds: ["prod_02"],
      capiEnabled: false,
      capiTokenSaved: false,
      capiTrigger: "on_delivery",
      createdAt: "2026-11-05T14:20:00.000Z",
      updatedAt: "2026-11-12T16:45:00.000Z",
    },
  ],
  "abidjan-bio": [
    {
      id: "pix_ci_01",
      storeSlug: "abidjan-bio",
      name: "Pixel Abidjan BioSanté",
      pixelId: "450192837465019",
      isActive: true,
      applyToAllProducts: true,
      productIds: [],
      capiEnabled: true,
      capiToken: "EAAG...mockEncryptedSecretTokenAbidjan01",
      capiTokenSaved: true,
      capiTrigger: "on_order",
      testEventCode: "TEST_ABJ_44",
      createdAt: "2026-11-08T09:15:00.000Z",
      updatedAt: "2026-11-14T11:00:00.000Z",
    },
  ],
};

// Réglages globaux par boutique
const DEMO_SETTINGS: Record<string, StorePixelSettings> = {
  "kelio": {
    storeSlug: "kelio",
    orderEventToSend: "Purchase",
  },
  "abidjan-bio": {
    storeSlug: "abidjan-bio",
    orderEventToSend: "Purchase",
  },
};

// Journal d'audit en mémoire
const AUDIT_LOGS: PixelAuditLog[] = [
  {
    id: "aud_01",
    storeSlug: "kelio",
    action: "create",
    pixelId: "109283746501928",
    pixelName: "Pixel Togo – Montres & Santé",
    performedBy: "promises@afribuilder.com (Admin)",
    timestamp: "2026-11-01T10:00:00.000Z",
    details: "Création initiale avec API de conversions",
  },
];

// Magasin en mémoire (thread-safe en Node / Next API)
class MetaPixelsStore {
  private pixels: Record<string, ShopPixel[]> = process.env.NODE_ENV === "test" ? { ...DEMO_PIXELS } : {};
  private settings: Record<string, StorePixelSettings> = process.env.NODE_ENV === "test" ? { ...DEMO_SETTINGS } : {};
  private auditLogs: PixelAuditLog[] = process.env.NODE_ENV === "test" ? [...AUDIT_LOGS] : [];

  /** Charge la configuration enregistrée en base pour une boutique (remplace l'état en mémoire). */
  hydrate(storeSlug: string, data: { pixels?: ShopPixel[]; settings?: StorePixelSettings; audit?: PixelAuditLog[] } | null | undefined): void {
    if (!data) return;
    this.pixels[storeSlug] = Array.isArray(data.pixels) ? data.pixels : [];
    if (data.settings) this.settings[storeSlug] = data.settings;
    const others = this.auditLogs.filter((l) => l.storeSlug !== storeSlug);
    this.auditLogs = [...(Array.isArray(data.audit) ? data.audit : []), ...others];
  }

  /** État complet d'une boutique, à enregistrer en base (jeton compris, jamais renvoyé au navigateur). */
  snapshot(storeSlug: string): { pixels: ShopPixel[]; settings: StorePixelSettings; audit: PixelAuditLog[] } {
    return {
      pixels: this.pixels[storeSlug] || [],
      settings: this.getSettings(storeSlug),
      audit: this.auditLogs.filter((l) => l.storeSlug === storeSlug).slice(0, 50),
    };
  }

  getPixels(storeSlug: string, maskSecret: boolean = true): ShopPixel[] {
    const list = this.pixels[storeSlug] || [];
    if (!maskSecret) return list;
    // Règle de sécurité : Le jeton CAPI n'est JAMAIS renvoyé au client
    return list.map((p) => ({
      ...p,
      capiToken: undefined,
      capiTokenSaved: Boolean(p.capiToken && p.capiToken.length > 0),
    }));
  }

  getSettings(storeSlug: string): StorePixelSettings {
    return this.settings[storeSlug] || { storeSlug, orderEventToSend: "Purchase" };
  }

  updateSettings(
    storeSlug: string,
    orderEventToSend?: "Purchase" | "Lead",
    paymentEvents?: { prepaid?: PurchaseWhen; cod?: PurchaseWhen }
  ): StorePixelSettings {
    const current = this.getSettings(storeSlug);
    const s: StorePixelSettings = {
      ...current,
      storeSlug,
      orderEventToSend: orderEventToSend ?? current.orderEventToSend,
      ...(paymentEvents ? { paymentEvents: { ...current.paymentEvents, ...paymentEvents } } : {}),
    };
    this.settings[storeSlug] = s;
    return s;
  }

  addPixel(storeSlug: string, data: Omit<ShopPixel, "id" | "storeSlug" | "createdAt" | "updatedAt">, performedBy: string = "Admin"): { success: boolean; pixel?: ShopPixel; error?: string } {
    const current = this.pixels[storeSlug] || [];
    const check = canAddPixel(current, data.pixelId);
    if (!check.allowed) {
      return { success: false, error: check.error };
    }

    const val = validatePixelId(data.pixelId);
    if (!val.isValid) {
      return { success: false, error: val.error };
    }

    const newPixel: ShopPixel = {
      ...data,
      id: `pix_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      storeSlug,
      capiTokenSaved: Boolean(data.capiToken && data.capiToken.trim().length > 0),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (!this.pixels[storeSlug]) {
      this.pixels[storeSlug] = [];
    }
    this.pixels[storeSlug].push(newPixel);

    // Audit log
    this.auditLogs.unshift({
      id: `aud_${Date.now()}`,
      storeSlug,
      action: "create",
      pixelId: newPixel.pixelId,
      pixelName: newPixel.name,
      performedBy,
      timestamp: new Date().toISOString(),
      details: `Ajout d'un pixel (${newPixel.applyToAllProducts ? "Tous les produits" : `${newPixel.productIds.length} produits`})`,
    });

    return {
      success: true,
      pixel: {
        ...newPixel,
        capiToken: undefined,
      },
    };
  }

  updatePixel(storeSlug: string, pixelIdInternal: string, updates: Partial<ShopPixel>, performedBy: string = "Admin"): { success: boolean; pixel?: ShopPixel; error?: string } {
    const current = this.pixels[storeSlug] || [];
    const idx = current.findIndex((p) => p.id === pixelIdInternal);
    if (idx === -1) {
      return { success: false, error: "Pixel introuvable." };
    }

    if (updates.pixelId) {
      const val = validatePixelId(updates.pixelId);
      if (!val.isValid) {
        return { success: false, error: val.error };
      }
      const check = canAddPixel(current, updates.pixelId, pixelIdInternal);
      if (!check.allowed) {
        return { success: false, error: check.error };
      }
    }

    const existing = current[idx];
    const updated: ShopPixel = {
      ...existing,
      ...updates,
      capiToken: updates.capiToken !== undefined ? (updates.capiToken || existing.capiToken) : existing.capiToken,
      capiTokenSaved: updates.capiToken !== undefined ? Boolean(updates.capiToken && updates.capiToken.length > 0) : existing.capiTokenSaved,
      updatedAt: new Date().toISOString(),
    };

    current[idx] = updated;

    // Audit log
    this.auditLogs.unshift({
      id: `aud_${Date.now()}`,
      storeSlug,
      action: updates.isActive !== undefined && Object.keys(updates).length === 1 ? "toggle_active" : "update",
      pixelId: updated.pixelId,
      pixelName: updated.name,
      performedBy,
      timestamp: new Date().toISOString(),
      details: `Mise à jour (Actif: ${updated.isActive})`,
    });

    return {
      success: true,
      pixel: {
        ...updated,
        capiToken: undefined,
      },
    };
  }

  deletePixel(storeSlug: string, pixelIdInternal: string, performedBy: string = "Admin"): { success: boolean; error?: string } {
    const current = this.pixels[storeSlug] || [];
    const target = current.find((p) => p.id === pixelIdInternal);
    if (!target) {
      return { success: false, error: "Pixel introuvable." };
    }

    this.pixels[storeSlug] = current.filter((p) => p.id !== pixelIdInternal);

    // Audit log
    this.auditLogs.unshift({
      id: `aud_${Date.now()}`,
      storeSlug,
      action: "delete",
      pixelId: target.pixelId,
      pixelName: target.name,
      performedBy,
      timestamp: new Date().toISOString(),
      details: "Suppression définitive du pixel",
    });

    return { success: true };
  }

  getAuditLogs(storeSlug: string): PixelAuditLog[] {
    return this.auditLogs.filter((a) => a.storeSlug === storeSlug);
  }
}

/**
 * Règle Prompt 05-RL & 05-Px2 :
 * Les commandes ayant un statut final "rejected", "rejected_invalid_number", "lost_unreachable" ou "cancelled"
 * ne doivent JAMAIS déclencher d'événement Purchase Meta.
 */
export function shouldSendPurchaseEvent(orderStatus: string): boolean {
  const disallowed = ["rejected", "rejected_invalid_number", "lost_unreachable", "cancelled"];
  return !disallowed.includes(orderStatus);
}

export const metaPixelsStore = new MetaPixelsStore();
