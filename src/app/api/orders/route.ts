import { NextRequest, NextResponse } from "next/server";
import { getShopOwnerRow } from "@/server/auth/shop-owner";
import { createAdminClient as createClient } from "@/lib/supabase/admin";
import { getAuthFromRequest } from "@/server/auth/request-auth";
import { closerIdsForMember, riderIdsForMember } from "@/server/auth/rider-scope";
import { isStaffRole, isStatusAllowedForRole, isStatusLockedForRole } from "@/config/order-status-rights";
import { assessOrderIp } from "@/server/robtex/client";
import { formatPushAmount, sendOrderPush } from "@/server/notify/web-push";
import { getCountryByCode } from "@/config/countries";
import { fixDoubledDial } from "@/lib/phone-dial";
import { normalizeWhatsAppNumber } from "@/lib/whatsapp-number";
import { notifyNewOrder } from "@/server/notify/new-order";
import { isEmail, orderConfirmationEmail, sendShopEmail } from "@/server/email/shop-mail";
import { allowRequest, clientIp, TOO_MANY } from "@/server/rate-limit";
import { sendCapiEvent } from "@/server/meta/capi";
import { getEnabledShippingCountries } from "@/server/shop/shipping-countries";

export const dynamic = "force-dynamic";

/**
 * GET : liste des commandes de la boutique (réservée aux membres connectés).
 * POST : création d'une commande depuis la vitrine publique.
 *   Les prix sont recalculés côté base à partir du produit publié (le client ne fixe pas le montant).
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthFromRequest(req);
    if (!auth) {
      return NextResponse.json({ success: false, error: "Session absente ou expirée." }, { status: 401 });
    }
    const storeSlug = req.nextUrl.searchParams.get("store") || "";
    const secret = process.env.PRODUCT_SYNC_SECRET;
    if (!storeSlug || !secret) return NextResponse.json({ success: true, orders: [] });

    const supabase = await createClient();
    if (auth.role === "owner") {
      const shop = await getShopOwnerRow(supabase, storeSlug);
      if (shop?.owner_email && shop.owner_email.toLowerCase() !== auth.email) {
        return NextResponse.json({ success: false, error: "Cette boutique ne vous appartient pas." }, { status: 403 });
      }
    }
    let riderMember: { email?: string; name?: string; phone?: string } | null = null;
    let closerMember: { email?: string; name?: string; phone?: string } | null = null;
    if (auth.role !== "owner") {
      const { teamRpc } = await import("@/server/auth/team-store");
      const m = await teamRpc("team_login_get_server", { p_email: auth.email });
      if (!m?.success || !m.active || !Array.isArray(m.store_slugs) || !m.store_slugs.includes(storeSlug)) {
        return NextResponse.json({ success: false, error: "Vous n'avez pas accès à cette boutique." }, { status: 403 });
      }
      if (auth.role === "closer") closerMember = { email: auth.email, name: m.name, phone: m.phone };
      if (auth.role === "rider" || auth.role === "courier") riderMember = { email: auth.email, name: m.name, phone: m.phone };
    }
    const { data, error } = await (supabase as any).rpc("orders_list_server", { p_secret: secret, p_shop_slug: storeSlug });
    if (error || !data?.success) {
      return NextResponse.json({ success: false, error: "Lecture des commandes impossible." }, { status: 500 });
    }
    let orders: any[] = data.orders || [];
    if (riderMember) {
      // Un livreur ne voit que les commandes qui lui sont assignées.
      const ids = await riderIdsForMember(supabase as any, secret, storeSlug, riderMember);
      orders = orders.filter((o) => o.rider_id && ids.has(String(o.rider_id)));
    }
    if (closerMember) {
      // Une closeuse ne voit que les commandes qui lui sont confiées.
      const ids = await closerIdsForMember(supabase as any, secret, storeSlug, closerMember);
      orders = orders.filter((o) => o.closer_id && ids.has(String(o.closer_id)));
    }
    return NextResponse.json({ success: true, orders });
  } catch {
    return NextResponse.json({ success: false, error: "Erreur interne" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      orderNumber,
      customerName,
      customerPhone: rawCustomerPhone,
      city,
      deliveryAddress,
      subtotal,
      productId,
      quantity = 1,
      storeSlug,
      items,
      customerEmail,
      country,
      variantLabel,
      meta: rawMeta,
    } = body;
    const orderCountry = /^[A-Za-z]{2}$/.test(String(country ?? "")) ? String(country).toUpperCase() : undefined;

    // Anti-robot : champ piège rempli = on fait semblant d'accepter, sans rien enregistrer
    if (body.hp) {
      return NextResponse.json({ success: true, order: { order_number: String(orderNumber || ""), total_amount: 0, status: "pending" }, closerWhatsapp: null });
    }
    // Tailles maximales : aucune donnée démesurée dans la base ni dans les alertes
    if (
      [orderNumber, customerName, rawCustomerPhone, city, storeSlug].some((v) => v != null && typeof v !== "string" && typeof v !== "number") ||
      String(customerName ?? "").length > 80 ||
      String(rawCustomerPhone ?? "").length > 25 ||
      String(city ?? "").length > 80 ||
      String(deliveryAddress ?? "").length > 500 ||
      String(customerEmail ?? "").length > 120 ||
      String(storeSlug ?? "").length > 60
    ) {
      return NextResponse.json({ success: false, error: "Données invalides." }, { status: 400 });
    }
    if (!orderNumber || !customerName || !rawCustomerPhone || !city || !storeSlug) {
      return NextResponse.json(
        { success: false, error: "Champs obligatoires manquants (nom, téléphone, ville)." },
        { status: 400 }
      );
    }

    const targetProductId = productId || (Array.isArray(items) && items[0]?.id) || null;
    // Un seul indicatif pays dans le numéro (le client le retapait parfois après le préfixe affiché)
    const customerPhone = fixDoubledDial(String(rawCustomerPhone), getCountryByCode(orderCountry)?.dialCode);

    if (!targetProductId) {
      return NextResponse.json({ success: false, error: "Produit manquant." }, { status: 400 });
    }
    const orderQty = Math.min(Math.max(Number(quantity) || 1, 1), 50);

    // Les commandes restent toujours possibles, même sans stock.

    const secret = process.env.PRODUCT_SYNC_SECRET;
    if (!secret) {
      return NextResponse.json({ success: false, error: "Commande non configurée sur le serveur." }, { status: 500 });
    }

    // Données Meta (API Conversions) : seulement si le visiteur a accepté les cookies marketing
    const s = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : undefined);
    const orderMeta =
      rawMeta && typeof rawMeta === "object" && (rawMeta as any).consent === true
        ? {
            consent: true,
            fbp: s((rawMeta as any).fbp, 120),
            fbc: s((rawMeta as any).fbc, 300),
            url: s((rawMeta as any).url, 500),
            ua: s(req.headers.get("user-agent"), 400),
            ip: clientIp(req),
            // Achat direct (payé avant l'envoi) ou paiement à la livraison : décide des événements envoyés à Meta
            paymentMode: (rawMeta as any).paymentMode === "prepaid" ? "prepaid" : "cod",
          }
        : { consent: false };

    const supabase = await createClient();
    // Anti-spam : limites par adresse IP et par numéro de téléphone
    const ip = clientIp(req);
    const phoneKey = String(customerPhone).replace(/\D/g, "").slice(-9);
    if (
      !(await allowRequest(supabase, `order:ip:${ip}`, 12, 600)) ||
      !(await allowRequest(supabase, `order:phone:${storeSlug}:${phoneKey}`, 4, 3600))
    ) {
      return NextResponse.json(TOO_MANY, { status: 429 });
    }
    // Contrôle IP (Robtex) : informatif, jamais bloquant, 1,5 s maximum
    const { data: shopRow } = await supabase.from("shops").select("country_code").eq("slug", storeSlug).maybeSingle();
    // Pays : une commande ne se passe que dans un pays où la boutique livre, et depuis ce pays
    // (pays détecté par l'hébergeur : x-vercel-ip-country). Sans détection, seule la liste de livraison compte.
    const enabledCountries = await getEnabledShippingCountries(supabase, storeSlug);
    const orderTargetCountry = orderCountry || String(shopRow?.country_code || "").toUpperCase() || undefined;
    if (orderTargetCountry && enabledCountries.length && !enabledCountries.includes(orderTargetCountry)) {
      return NextResponse.json(
        { success: false, error: "Cette boutique ne livre pas dans ce pays.", code: "COUNTRY_NOT_SERVED" },
        { status: 422 }
      );
    }
    const visitorCountry = String(req.headers.get("x-vercel-ip-country") || "").toUpperCase();
    if (/^[A-Z]{2}$/.test(visitorCountry) && orderTargetCountry && visitorCountry !== orderTargetCountry) {
      return NextResponse.json(
        { success: false, error: "Vous ne pouvez commander que dans le pays où vous vous trouvez.", code: "COUNTRY_MISMATCH" },
        { status: 422 }
      );
    }
    const ipInfo = await assessOrderIp(
      req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip"),
      shopRow?.country_code ?? undefined
    );
    const { data, error } = await (supabase as any).rpc("create_order_server", {
      p_secret: secret,
      p_shop_slug: storeSlug,
      p_order: {
        orderNumber,
        customerName,
        customerPhone,
        city,
        deliveryAddress,
        variantLabel: typeof variantLabel === "string" ? variantLabel.slice(0, 80) : undefined,
        meta: orderMeta,
        subtotal,
        productId: targetProductId,
        quantity: orderQty,
        country: orderCountry,
        promoCode: typeof body.promoCode === "string" ? body.promoCode.slice(0, 40) : undefined,
        ipInfo,
      },
    });

    if (error || !data?.success) {
      console.error("[Orders API] création refusée:", error?.message || data?.error);
      return NextResponse.json(
        { success: false, error: data?.error || "Votre commande n'a pas pu être enregistrée. Réessayez." },
        { status: error ? 500 : 422 }
      );
    }

    // Attribution de la closeuse puis notification push, dès que la commande est enregistrée (avant les appels externes) — jamais bloquant
    let closerWhatsapp: string | null = null;
    let closerEmail: string | null = null;
    try {
      const { data: assigned } = await (supabase as any).rpc("order_auto_assign_closer_server", {
        p_secret: secret,
        p_slug: storeSlug,
        p_order_number: data.order_number || orderNumber,
      });
      closerEmail = assigned?.closerEmail || null;
      if (assigned?.success && assigned.closerPhone) {
        const dial = getCountryByCode(String(assigned.closerCountry || orderCountry || shopRow?.country_code || ""))?.dialCode;
        closerWhatsapp = normalizeWhatsAppNumber(assigned.closerPhone, dial);
      }
    } catch {
      /* ignoré */
    }

    // Notification push (téléphone) : la direction (propriétaire, admins, gérants) et la closeuse assignée — jamais bloquante
    {
      const total = Number(data.total_amount) || Number(subtotal) || 0;
      const currency = getCountryByCode(String(orderCountry || shopRow?.country_code || ""))?.currency;
      const { data: shopNameRow } = await supabase.from("shops").select("name").eq("slug", storeSlug).maybeSingle();
      // Présentation type Shopify : « Commande #1470 » en titre, puis « montant · nom de la boutique »,
      // avec le logo de la boutique comme icône (icône de repli : initiale sur sa couleur)
      const shopName = shopNameRow?.name || storeSlug;
      await sendOrderPush(supabase as any, secret, storeSlug, closerEmail, {
        title: `Commande #${data.order_number || orderNumber}`,
        body: `${total > 0 ? formatPushAmount(total, currency) : "Nouvelle commande"} · ${shopName.slice(0, 60)}`,
        url: `/app/${storeSlug}/commandes`,
        tag: `order-${data.order_number || orderNumber}`,
        icon: "/icons/icon-192.png",
      });
    }

    // Doublon automatique (même client, mêmes produits, 24 h) — jamais bloquant
    try {
      await (supabase as any).rpc("order_flag_duplicate_server", {
        p_secret: secret,
        p_slug: storeSlug,
        p_order_number: data.order_number || orderNumber,
      });
    } catch {
      // ignoré : la commande reste enregistrée
    }

    // API Conversions de Meta (pixels réglés « à la commande ») — jamais bloquant
    if (orderMeta.consent) {
      await sendCapiEvent(storeSlug, "on_order", {
        orderNumber: data.order_number || orderNumber,
        total: Number(data.total_amount) || Number(subtotal) || 0,
        phone: String(customerPhone),
        name: String(customerName),
        city: String(city),
        country: orderCountry || shopRow?.country_code || undefined,
        currency: getCountryByCode(String(orderCountry || shopRow?.country_code || ""))?.currency,
        productIds: [String(targetProductId)],
        quantity: orderQty,
        paymentMode: (orderMeta as any).paymentMode,
        meta: orderMeta as any,
      }).catch(() => 0);
    }

    // Alerte au propriétaire (Telegram / e-mail si configurés) — jamais bloquante
    try {
      const shopInfo = await getShopOwnerRow(supabase, storeSlug);
      const { data: brandInfo } = await (supabase as any).rpc("shop_brand_public", { p_slug: storeSlug });
      // Confirmation au client (si une adresse e-mail a été saisie), depuis le domaine de la boutique si validé
      if (isEmail(customerEmail)) {
        const mail = orderConfirmationEmail({
          shopName: shopInfo?.name || storeSlug,
          orderNumber: data.order_number || orderNumber,
          customerName: String(customerName).slice(0, 80),
          total: Number(data.total_amount) || Number(subtotal) || 0,
          quantity: orderQty,
        });
        await sendShopEmail({ shopName: shopInfo?.name || storeSlug, sender: brandInfo?.brand?.emailSender, to: customerEmail, ...mail });
      }
      await notifyNewOrder({
        shopName: shopInfo?.name || storeSlug,
        ownerEmail: shopInfo?.owner_email,
        orderNumber: data.order_number || orderNumber,
        customerName,
        customerPhone,
        city,
        total: Number(data.total_amount) || Number(subtotal) || 0,
        quantity: orderQty,
      });
    } catch {
      /* ignoré */
    }

    return NextResponse.json({
      success: true,
      order: { order_number: data.order_number, total_amount: data.total_amount, discount: data.discount ?? 0, status: "pending" },
      closerWhatsapp,
    });
  } catch (err: unknown) {
    console.error("[Orders API] erreur:", err instanceof Error ? err.message : err);
    return NextResponse.json({ success: false, error: "Erreur serveur, réessayez." }, { status: 500 });
  }
}

const DB_STATUSES = [
  "pending", "confirmed", "prepared", "unreachable", "scheduled", "postponed", "shipped", "delivered",
  "failed", "cancelled", "returned", "rejected", "rejected_invalid_number", "lost_unreachable", "pending_stock",
  "no_answer", "duplicate", "variant_unavailable",
];

/** PATCH : changement de statut d'une commande (membres connectés uniquement). */
export async function PATCH(req: NextRequest) {
  try {
    const auth = await getAuthFromRequest(req);
    if (!auth) return NextResponse.json({ success: false, error: "Session absente ou expirée." }, { status: 401 });

    const { store, orderNumber, status, note, scheduledAt } = await req.json();
    if (!store || !orderNumber || !DB_STATUSES.includes(status)) {
      return NextResponse.json({ success: false, error: "Paramètres invalides." }, { status: 400 });
    }
    if (!isStatusAllowedForRole(auth.role, status)) {
      return NextResponse.json(
        { success: false, error: auth.role === "closer" || auth.role === "agency" ? "Une closeuse ne peut pas marquer une commande Livrée." : "Statut non autorisé pour votre rôle." },
        { status: 403 }
      );
    }
    const secret = process.env.PRODUCT_SYNC_SECRET;
    if (!secret) return NextResponse.json({ success: false, error: "Non configuré sur le serveur." }, { status: 500 });

    const supabase = await createClient();
    if (auth.role === "owner") {
      const shop = await getShopOwnerRow(supabase, store);
      if (shop?.owner_email && shop.owner_email.toLowerCase() !== auth.email) {
        return NextResponse.json({ success: false, error: "Cette boutique ne vous appartient pas." }, { status: 403 });
      }
    }
    if (auth.role !== "owner") {
      // Membre d'équipe : accès à cette boutique obligatoire
      const { teamRpc } = await import("@/server/auth/team-store");
      const m = await teamRpc("team_login_get_server", { p_email: auth.email });
      if (!m?.success || !m.active || !Array.isArray(m.store_slugs) || !m.store_slugs.includes(store)) {
        return NextResponse.json({ success: false, error: "Vous n'avez pas accès à cette boutique." }, { status: 403 });
      }
      if (isStaffRole(auth.role)) {
        const { data: ol } = await (supabase as any).rpc("orders_list_server", { p_secret: secret, p_shop_slug: store });
        const target = ((ol?.orders as any[]) || []).find((o) => o.order_number === orderNumber);
        if (!target) {
          return NextResponse.json({ success: false, error: "Commande introuvable." }, { status: 404 });
        }
        // Une commande livrée est définitive (pas de passage en rejet, annulation, etc.)
        if (isStatusLockedForRole(auth.role, target.status)) {
          return NextResponse.json({ success: false, error: "Commande livrée : le statut est définitif et ne peut plus être modifié." }, { status: 409 });
        }
        // « Ne répond plus » : réservé à l'administration, les livreurs ne peuvent plus la contacter ni la modifier
        if ((auth.role === "rider" || auth.role === "courier") && target.status === "no_answer") {
          return NextResponse.json({ success: false, error: "Commande « Ne répond plus » : réservée à l'administration." }, { status: 403 });
        }
        if (auth.role === "closer") {
          // Une closeuse ne change que les commandes qui lui sont confiées.
          const ids = await closerIdsForMember(supabase as any, secret, store, { email: auth.email, name: m.name, phone: m.phone });
          if (!target.closer_id || !ids.has(String(target.closer_id))) {
            return NextResponse.json({ success: false, error: "Cette commande ne vous est pas confiée." }, { status: 403 });
          }
        }
        if (auth.role === "rider" || auth.role === "courier") {
          // Un livreur ne change que ses propres commandes.
          const ids = await riderIdsForMember(supabase as any, secret, store, { email: auth.email, name: m.name, phone: m.phone });
          if (!target.rider_id || !ids.has(String(target.rider_id))) {
            return NextResponse.json({ success: false, error: "Cette commande ne vous est pas assignée." }, { status: 403 });
          }
        }
      }
    }
    // Client injoignable : à la 3e tentative en 2 jours, la commande passe automatiquement dans « Ne répond plus »
    let finalStatus: string = status;
    let finalNote: string | null = typeof note === "string" ? note.slice(0, 300) : null;
    let finalScheduled: string | null = typeof scheduledAt === "string" && !Number.isNaN(Date.parse(scheduledAt)) ? new Date(scheduledAt).toISOString() : null;
    if (status === "unreachable") {
      const { data: ev } = await (supabase as any).rpc("order_events_server", { p_secret: secret, p_slug: store, p_order_number: orderNumber });
      const since = Date.now() - 2 * 24 * 60 * 60 * 1000;
      const previous = (((ev?.events as any[]) || []) as { status?: string; at?: string }[]).filter(
        (e) => e.status === "unreachable" && Date.parse(e.at || "") >= since
      ).length;
      if (previous >= 2) {
        finalStatus = "no_answer";
        finalNote = "3 tentatives sans réponse en 2 jours";
        finalScheduled = null;
      }
    }
    const { data, error } = await (supabase as any).rpc("order_set_status_server", {
      p_secret: secret,
      p_shop_slug: store,
      p_order_number: orderNumber,
      p_status: finalStatus,
      p_note: finalNote,
      p_actor: auth.email || auth.role,
      p_scheduled_at: finalScheduled,
    });
    if (error || !data?.success) {
      return NextResponse.json({ success: false, error: data?.error || "Mise à jour impossible." }, { status: error ? 500 : 422 });
    }
    // Commande livrée : achat réel envoyé à Meta (pixels réglés « à la livraison »), si le client avait accepté les cookies
    if (status === "delivered") {
      try {
        const { data: om } = await (supabase as any).rpc("order_meta_server", { p_secret: secret, p_slug: store, p_order_number: orderNumber });
        const meta = om?.source?.meta;
        if (om && meta?.consent === true) {
          await sendCapiEvent(store, "on_delivery", {
            orderNumber: om.order_number,
            total: Number(om.total) || 0,
            currency: om.currency,
            phone: om.phone,
            name: om.name,
            city: om.city,
            country: om.country,
            productIds: Array.isArray(om.product_ids) ? om.product_ids.map(String) : [],
            quantity: Number(om.quantity) || 1,
            paymentMode: meta?.paymentMode === "prepaid" ? "prepaid" : "cod",
            meta,
          });
        }
      } catch {
        /* jamais bloquant */
      }
    }
    return NextResponse.json({ success: true, status: data.status });
  } catch {
    return NextResponse.json({ success: false, error: "Erreur interne" }, { status: 500 });
  }
}
