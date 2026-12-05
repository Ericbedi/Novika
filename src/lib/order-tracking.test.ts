import { describe, it, expect } from "vitest";
import { buildTrackingView, normalizeTrackLang, type TrackingRaw } from "./order-tracking";

const base: TrackingRaw = {
  success: true,
  order_number: "ORD-0001",
  first_name: "Awa",
  status: "shipped",
  city: "Lomé",
  created_at: "2026-11-30T10:00:00Z",
  shop_name: "Kelio",
  shop_slug: "kelio",
  items: [{ name: "Baume", quantity: 2 }],
  events: [
    { status: "pending", at: "2026-11-30T10:00:00Z" },
    { status: "confirmed", at: "2026-11-30T10:05:00Z" },
    { status: "shipped", at: "2026-11-30T11:00:00Z" },
  ],
};

describe("suivi client", () => {
  it("place la commande expédiée à l'étape de livraison avec les dates réelles", () => {
    const v = buildTrackingView(base, "22890000000")!;
    expect(v.headline).toBe("En cours de livraison");
    expect(v.steps.map((s) => s.done)).toEqual([true, true, true, false, false]);
    expect(v.steps[3].current).toBe(true);
    expect(v.steps[1].at).toBe("2026-11-30T10:05:00Z");
    expect(v.steps[2].at).toBeNull();
    expect(v.whatsapp).toBe("22890000000");
  });

  it("marque tout comme terminé une fois livrée", () => {
    const v = buildTrackingView({ ...base, status: "delivered" }, null)!;
    expect(v.tone).toBe("done");
    expect(v.steps.every((s) => s.done)).toBe(true);
    expect(v.steps.some((s) => s.current)).toBe(false);
  });

  it("n'affiche aucune étape en cours pour un statut hors frise et ne mentionne jamais le stock", () => {
    const v = buildTrackingView({ ...base, status: "postponed" }, null)!;
    expect(v.tone).toBe("alert");
    expect(v.steps.some((s) => s.current)).toBe(false);
    const stock = buildTrackingView({ ...base, status: "pending_stock", events: [] }, null)!;
    expect(`${stock.headline} ${stock.detail}`.toLowerCase()).not.toContain("stock");
    expect(`${stock.headline} ${stock.detail}`.toLowerCase()).not.toContain("rupture");
  });

  it("traduit selon la langue de la boutique et refuse une couleur invalide", () => {
    const v = buildTrackingView({ ...base, lang: "en", color: "red" }, null)!;
    expect(v.headline).toBe("Out for delivery");
    expect(v.color).toBeNull();
    expect(buildTrackingView({ ...base, color: "#0B0B0F" }, null)!.color).toBe("#0B0B0F");
    expect(normalizeTrackLang(undefined)).toBe("fr");
  });

  it("renvoie null quand le jeton est inconnu", () => {
    expect(buildTrackingView({ success: false }, null)).toBeNull();
  });
});
