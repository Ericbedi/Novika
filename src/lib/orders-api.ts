import type { Order, OrderStatus } from "@/server/data/types";

export const ORDER_SOURCE_OPTIONS: { value: string; label: string }[] = [
  { value: "whatsapp", label: "WhatsApp" },
  { value: "facebook", label: "Facebook" },
  { value: "instagram", label: "Instagram" },
  { value: "tiktok", label: "TikTok" },
  { value: "snapchat", label: "Snapchat" },
  { value: "manual", label: "Manuel" },
  { value: "online_store", label: "Boutique en ligne" },
];

/** Transforme une commande renvoyée par /api/orders en commande de l'interface. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapApiOrder(o: any): Order {
  return {
    id: o.id || o.order_number,
    orderNumber: o.order_number || o.orderNumber,
    trackingToken: o.tracking_token || o.trackingToken || undefined,
    customerName: o.customer_name || o.customerName,
    customerPhone: o.customer_phone || o.customerPhone,
    city: o.city,
    district: o.district || "",
    country: o.country || "TG",
    currency: o.currency || "XOF",
    deliveryAddress: o.delivery_address || o.deliveryAddress,
    status: (o.status === "NOUVELLE" ? "pending" : o.status || "pending") as OrderStatus,
    subtotal: Number(o.subtotal) || Number(o.total_amount) || 0,
    shippingFee: Number(o.shipping_fee) || 0,
    totalAmount: Number(o.total_amount) || Number(o.subtotal) || 0,
    createdAt: o.created_at || new Date().toISOString(),
    updatedAt: o.updated_at || o.updatedAt || o.created_at || new Date().toISOString(),
    items: (o.order_items || o.items || []).map((i: any) => ({
      ...i,
      id: i.id,
      productId: i.product_ref || i.productId || i.product_id || "",
      productSlug: i.product_slug || i.productSlug || "",
      productName: i.product_name || i.productName || i.name || "",
      quantity: Number(i.quantity) || 1,
      unitPrice: Number(i.unit_price ?? i.unitPrice) || 0,
      totalPrice: Number(i.total_price ?? i.totalPrice) || (Number(i.unit_price ?? i.unitPrice) || 0) * (Number(i.quantity) || 1),
    })),
    scheduledAt: o.scheduled_at || undefined,
    notes: o.notes || undefined,
    statusReason: o.failure_reason || o.status_reason || null,
    assignedRider: o.rider_id ? { id: o.rider_id, name: o.rider_name || "", phone: o.rider_phone || "" } : undefined,
    assignedCloser: o.closer_id ? { id: o.closer_id, name: o.closer_name || "" } : undefined,
    riderFee: Number(o.rider_fee) || 0,
    utm: o.source_channel
      ? { source: ORDER_SOURCE_OPTIONS.find((x) => x.value === o.source_channel)?.label || o.source_channel }
      : undefined,
  } as Order;
}

/** Enregistre un changement de statut en base. Renvoie null si OK, sinon le message d'erreur. */
export async function persistOrderStatus(
  storeSlug: string,
  orderNumber: string,
  status: string,
  note?: string,
  scheduledAt?: string
): Promise<string | null> {
  try {
    const res = await fetch("/api/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ store: storeSlug, orderNumber, status, note, scheduledAt }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) return data?.error || "Le statut n'a pas pu être enregistré.";
    return null;
  } catch {
    return "Connexion impossible : le statut n'a pas été enregistré.";
  }
}

/** Affecte un livreur (ou retire-le avec null). Renvoie null si OK, sinon le message d'erreur. */
export async function assignOrderRider(storeSlug: string, orderNumber: string, riderId: string | null): Promise<string | null> {
  try {
    const res = await fetch("/api/orders/assign", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ store: storeSlug, orderNumber, riderId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) return data?.error || "Affectation impossible.";
    return null;
  } catch {
    return "Connexion impossible : le livreur n'a pas été enregistré.";
  }
}

export interface RiderRow {
  id: string;
  name: string;
  phone: string;
  city: string | null;
  default_fee: number;
  active: boolean;
  member_email?: string | null;
  active_count: number;
  delivered_count: number;
  failed_count: number;
  /** CA du livreur : tarif par course × clients réellement livrés */
  revenue?: number;
  /** Unités de stock détenues par le livreur */
  stock_units?: number;
}

/** Affecte une closeuse (ou retire-la avec null). Renvoie null si OK, sinon le message d'erreur. */
export async function assignOrderCloser(storeSlug: string, orderNumber: string, closerId: string | null): Promise<string | null> {
  try {
    const res = await fetch("/api/orders/assign-closer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ store: storeSlug, orderNumber, closerId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) return data?.error || "Affectation impossible.";
    return null;
  } catch {
    return "Connexion impossible : la closeuse n'a pas été enregistrée.";
  }
}

export interface CloserRow {
  id: string;
  name: string;
  phone: string | null;
  country: string | null;
  commission: number;
  active: boolean;
  member_email?: string | null;
  assigned: number;
  delivered: number;
  failed: number;
  revenue: number;
}
