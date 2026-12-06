import { describe, it, expect } from "vitest";
import { resolveOrderEvents, metaPixelsStore, type StorePixelSettings } from "./meta-pixels";

const base: StorePixelSettings = { storeSlug: "t", orderEventToSend: "Purchase" };

describe("événements Meta selon le mode de paiement", () => {
  it("paiement à la livraison : jamais de Purchase à la commande, même sans réglage enregistré", () => {
    expect(resolveOrderEvents(base, { capiTrigger: "on_order" }, "cod")).toEqual({ when: "on_order", orderEvent: "Purchase", purchaseOnDelivery: false });
    expect(resolveOrderEvents(base, { capiTrigger: "on_delivery" }, "cod")).toEqual({ when: "on_delivery", orderEvent: "Lead", purchaseOnDelivery: true });
    expect(resolveOrderEvents({ ...base, orderEventToSend: "Lead" }, { capiTrigger: "on_order" }, "cod").orderEvent).toBe("Lead");
  });

  it("achat direct : Purchase dès la commande, paiement à la livraison : Lead puis Purchase à la livraison", () => {
    const s = { ...base, paymentEvents: { prepaid: "on_order", cod: "on_delivery" } } as StorePixelSettings;
    expect(resolveOrderEvents(s, { capiTrigger: "on_order" }, "prepaid")).toEqual({ when: "on_order", orderEvent: "Purchase", purchaseOnDelivery: false });
    expect(resolveOrderEvents(s, { capiTrigger: "on_order" }, "cod")).toEqual({ when: "on_delivery", orderEvent: "Lead", purchaseOnDelivery: true });
  });

  it("le réglage de la boutique l'emporte sur le réglage de secours du pixel", () => {
    const s = { ...base, paymentEvents: { cod: "lead_only" } } as StorePixelSettings;
    expect(resolveOrderEvents(s, { capiTrigger: "on_delivery" }, "cod")).toEqual({ when: "lead_only", orderEvent: "Lead", purchaseOnDelivery: false });
  });

  it("enregistre les deux modes sans écraser l'autre", () => {
    metaPixelsStore.updateSettings("boutique-test", undefined, { cod: "on_delivery" });
    const s = metaPixelsStore.updateSettings("boutique-test", undefined, { prepaid: "on_order" });
    expect(s.paymentEvents).toEqual({ cod: "on_delivery", prepaid: "on_order" });
    expect(s.orderEventToSend).toBe("Purchase");
  });

  it("achat direct et livraison réelle : Purchase à la commande et Purchase à la livraison", () => {
    const s = { ...base, paymentEvents: { cod: "order_and_delivery" } } as StorePixelSettings;
    expect(resolveOrderEvents(s, null, "cod")).toEqual({ when: "order_and_delivery", orderEvent: "Purchase", purchaseOnDelivery: true });
  });
});
