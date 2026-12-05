import type { Product, QuantityOffer, QuantityOfferDraft, QuantityOfferGroup } from "@/server/data/types";

/** Prix total d'une formule pour un produit donné (remise en pourcentage, en montant fixe, ou aucune). */
export function packTotal(salePrice: number, offer: QuantityOfferDraft): number {
  const regular = Math.max(0, salePrice) * Math.max(1, offer.quantity || 1);
  if (offer.discountType === "percent") {
    const pct = Math.min(100, Math.max(0, Number(offer.discountValue) || 0));
    return Math.round(regular * (1 - pct / 100));
  }
  if (offer.discountType === "fixed") {
    return Math.max(0, Math.round(regular - (Number(offer.discountValue) || 0)));
  }
  return Math.round(regular);
}

/** Formules du groupe traduites dans le format lu par la vitrine (même forme que les formules saisies sur la fiche produit). */
export function toStorefrontOffers(salePrice: number, offers: QuantityOfferDraft[]): QuantityOffer[] {
  return [...offers]
    .sort((a, b) => (a.quantity || 0) - (b.quantity || 0))
    .map((o) => {
      const total = packTotal(salePrice, o);
      const qty = Math.max(1, o.quantity || 1);
      return {
        id: o.id,
        quantity: qty,
        unitPrice: Math.round(total / qty),
        totalPrice: total,
        badgeText: o.label?.trim() || undefined,
        badgeColor: o.tagColor || undefined,
        savingsText: o.tag?.trim() || undefined,
        isDefault: Boolean(o.isDefault),
        label: o.title?.trim() || undefined,
      };
    });
}

/** Produits qui appartiennent à un groupe donné. */
export function productsInGroup(products: Product[], groupId: string): Product[] {
  return products.filter((p) => p.quantityOfferGroup?.id === groupId);
}

/** Tous les groupes de la boutique, reconstitués à partir des produits (un groupe = un identifiant partagé). */
export function groupsFromProducts(products: Product[]): { group: QuantityOfferGroup; productIds: string[] }[] {
  const map = new Map<string, { group: QuantityOfferGroup; productIds: string[] }>();
  for (const p of products) {
    const g = p.quantityOfferGroup;
    if (!g) continue;
    const entry = map.get(g.id) || { group: g, productIds: [] };
    entry.productIds.push(p.id);
    map.set(g.id, entry);
  }
  return [...map.values()];
}
