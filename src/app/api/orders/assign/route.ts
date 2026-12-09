import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";
import { closerIdsForMember } from "@/server/auth/rider-scope";
import { teamRpc } from "@/server/auth/team-store";
import { formatPushAmount, sendOrderPush } from "@/server/notify/web-push";

export const dynamic = "force-dynamic";

/** Affecte (ou retire) un livreur sur une commande. */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const a = await authorizeShop(req, body.store || "");
  if (!a.ok) return a.res;
  const riderId = body.riderId ? String(body.riderId) : null;
  if (!body.orderNumber || (riderId && !/^[0-9a-f-]{36}$/i.test(riderId))) {
    return NextResponse.json({ success: false, error: "Paramètres invalides." }, { status: 400 });
  }
  if (a.role === "closer") {
    // Une closeuse n'affecte un livreur que sur les commandes qui lui sont confiées, et pas sur une commande livrée.
    const m = await teamRpc("team_login_get_server", { p_email: a.email });
    const { data: ol } = await (a.supabase as any).rpc("orders_list_server", { p_secret: a.secret, p_shop_slug: body.store });
    const target = ((ol?.orders as any[]) || []).find((o) => o.order_number === String(body.orderNumber));
    if (!target) return NextResponse.json({ success: false, error: "Commande introuvable." }, { status: 404 });
    const ids = await closerIdsForMember(a.supabase as any, a.secret, body.store, { email: a.email, name: m?.name, phone: m?.phone });
    if (!target.closer_id || !ids.has(String(target.closer_id))) {
      return NextResponse.json({ success: false, error: "Cette commande ne vous est pas confiée." }, { status: 403 });
    }
    if (target.status === "delivered") {
      return NextResponse.json({ success: false, error: "Commande livrée : le livreur ne peut plus être changé." }, { status: 409 });
    }
  } else if (a.role !== "owner") {
    return NextResponse.json({ success: false, error: "Action réservée à la direction ou à la closeuse." }, { status: 403 });
  }
  const { data, error } = await (a.supabase as any).rpc("order_assign_rider_server", {
    p_secret: a.secret,
    p_slug: body.store,
    p_order_number: String(body.orderNumber),
    p_rider_id: riderId,
  });
  if (error || !data?.success) return NextResponse.json({ success: false, error: data?.error || "Affectation impossible." }, { status: error ? 500 : 422 });
  // Une commande confiée à un livreur part en livraison : si elle est encore « nouvelle », elle passe en « confirmée »
  // pour apparaître tout de suite dans « À livrer » chez le livreur (pas d'étape manuelle en plus).
  let cur: any = null;
  if (riderId) {
    try {
      const { data: ol } = await (a.supabase as any).rpc("orders_list_server", { p_secret: a.secret, p_shop_slug: body.store });
      cur = ((ol?.orders as any[]) || []).find((o) => o.order_number === String(body.orderNumber)) || null;
      if (cur && ["pending", "unreachable", "callback"].includes(String(cur.status))) {
        await (a.supabase as any).rpc("order_set_status_server", {
          p_secret: a.secret,
          p_shop_slug: body.store,
          p_order_number: String(body.orderNumber),
          p_status: "confirmed",
          p_note: "Confirmée automatiquement à l'affectation du livreur",
          p_actor: a.email || a.role,
        });
      }
    } catch { /* jamais bloquant */ }
  }
  // Alerte immédiate sur l'appareil du livreur : une nouvelle livraison lui est confiée
  if (riderId) {
    try {
      const { data: rl } = await (a.supabase as any).rpc("riders_list_server", { p_secret: a.secret, p_slug: body.store });
      const rider = ((rl?.riders as any[]) || []).find((r) => String(r.id) === riderId);
      if (rider?.member_email) {
        // Montant, nom du client et lieu de livraison (sans téléphone, sans nom de boutique)
        const total = Number(cur?.total_amount) || 0;
        const amount = total > 0 ? formatPushAmount(total, cur?.currency) : "À livrer";
        const customer = String(cur?.customer_name || "").trim();
        const place = String(cur?.delivery_address || cur?.city || "").trim();
        const parts = [amount, customer, place].filter(Boolean).join(" · ");
        await sendOrderPush(a.supabase, a.secret, body.store, rider.member_email, {
          title: `Commande #${String(body.orderNumber)}`,
          body: parts.slice(0, 160),
          icon: "/icons/icon-192.png",
          url: `/app/${body.store}/livraisons`,
          tag: `delivery-${String(body.orderNumber)}`,
        }, false);
      }
    } catch { /* jamais bloquant */ }
  }
  return NextResponse.json({ success: true, riderName: data.rider_name, riderFee: data.rider_fee });
}
