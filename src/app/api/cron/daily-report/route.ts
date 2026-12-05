import { NextRequest, NextResponse } from "next/server";
import { createAdminClient as createClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Envoi automatique du point du jour par WhatsApp (API WhatsApp Business / Cloud API de Meta).
 * Appelée chaque soir par la tâche planifiée Vercel (vercel.json). Inactive tant que ces variables
 * ne sont pas définies sur Vercel : CRON_SECRET, WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID.
 * Optionnelles : WHATSAPP_TEMPLATE (défaut « point_du_jour », modèle à 1 variable), WHATSAPP_DEFAULT_DIAL (défaut 228).
 */
const DELIVERED = ["delivered", "livree", "livrée"];
const FAILED = ["failed", "returned", "refused", "rejected_delivery", "echec"];
const CONFIRMED = ["confirmed", "dispatched", "shipped", "out_for_delivery", "delivered", "prepared", "ready"];
const fcfa = (n: number) => `${Math.round(n).toLocaleString("fr-FR")} F CFA`;

function normalizePhone(raw: unknown): string | null {
  let d = String(raw || "").replace(/[^\d+]/g, "");
  if (!d || d.includes("@")) return null;
  if (d.startsWith("+")) return d.slice(1);
  if (d.startsWith("00")) return d.slice(2);
  const dial = process.env.WHATSAPP_DEFAULT_DIAL || "228";
  return d.length <= 9 ? dial + d.replace(/^0+/, "") : d;
}

async function sendWhatsApp(to: string, text: string): Promise<boolean> {
  const res = await fetch(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: process.env.WHATSAPP_TEMPLATE || "point_du_jour",
        language: { code: "fr" },
        // Un paramètre de modèle ne peut pas contenir de saut de ligne : on sépare par « | ».
        components: [{ type: "body", parameters: [{ type: "text", text: text.replace(/\s*\n+\s*/g, " | ") }] }],
      },
    }),
  });
  return res.ok;
}

export async function GET(req: NextRequest) {
  const cron = process.env.CRON_SECRET;
  if (!cron || req.headers.get("authorization") !== `Bearer ${cron}`) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  if (!process.env.WHATSAPP_TOKEN || !process.env.WHATSAPP_PHONE_NUMBER_ID) {
    return NextResponse.json({ skipped: true, reason: "WhatsApp Business non configuré" });
  }
  const secret = process.env.PRODUCT_SYNC_SECRET;
  if (!secret) return NextResponse.json({ error: "Serveur non configuré" }, { status: 500 });

  const supabase = (await createClient()) as any;
  const day = new Date().toISOString().slice(0, 10);
  const today = (iso?: string) => (iso || "").slice(0, 10) === day;

  const { data: shops } = await supabase.from("shops").select("slug, name, brand");
  let sent = 0;
  let failed = 0;

  for (const shop of shops || []) {
    const { data } = await supabase.rpc("orders_list_server", { p_secret: secret, p_shop_slug: shop.slug });
    const orders: any[] = data?.success ? data.orders || [] : [];
    if (!orders.length) continue;
    const label = new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
    const total = (o: any) => Number(o.total_amount) || 0;
    const fee = (o: any) => Number(o.rider_fee) || 0;
    const jobs: { to: string | null; text: string }[] = [];

    // Admin : bilan de la boutique (numéro WhatsApp de la boutique)
    const done = orders.filter((o) => today(o.updated_at) && DELIVERED.includes(String(o.status)));
    const conf = orders.filter((o) => today(o.updated_at) && CONFIRMED.includes(String(o.status)));
    jobs.push({
      to: normalizePhone(shop.brand?.whatsapp),
      text: `Point du ${label} — ${shop.name || shop.slug}\nReçues : ${orders.filter((o) => today(o.created_at)).length}\nConfirmées : ${conf.length}\nLivrées : ${done.length}\nEncaissé : ${fcfa(done.reduce((s, o) => s + total(o), 0))}`,
    });

    // Livreurs : leur propre point (numéro porté par la commande)
    const byRider = new Map<string, any[]>();
    for (const o of orders) if (o.rider_id) byRider.set(o.rider_id, [...(byRider.get(o.rider_id) || []), o]);
    for (const list of byRider.values()) {
      const t = list.filter((o) => today(o.updated_at));
      const del = t.filter((o) => DELIVERED.includes(String(o.status)));
      const fail = t.filter((o) => FAILED.includes(String(o.status)));
      const coll = del.reduce((s, o) => s + total(o), 0);
      const fees = del.reduce((s, o) => s + fee(o), 0);
      if (!t.length) continue;
      jobs.push({
        to: normalizePhone(list[0].rider_phone),
        text: `Point du ${label} — ${list[0].rider_name || "Livreur"}\nLivrées : ${del.length}\nÉchecs : ${fail.length}\nEncaissé : ${fcfa(coll)}\nFrais : ${fcfa(fees)}\nNet à reverser : ${fcfa(coll - fees)}`,
      });
    }

    // Closers : leur propre point
    const { data: cl } = await supabase.rpc("closers_list_server", { p_secret: secret, p_slug: shop.slug, p_from: "2000-01-01", p_to: day });
    const closers: any[] = Array.isArray(cl?.closers) ? cl.closers : Array.isArray(cl) ? cl : [];
    for (const c of closers) {
      const mine = orders.filter((o) => String(o.closer_id) === String(c.id));
      const t = mine.filter((o) => today(o.updated_at) && o.status !== "pending");
      if (!t.length) continue;
      const ok = t.filter((o) => CONFIRMED.includes(String(o.status)));
      jobs.push({
        to: normalizePhone(c.phone),
        text: `Point du ${label} — ${c.name || "Closer"}\nTraitées : ${t.length}\nConfirmées : ${ok.length} (${Math.round((ok.length / t.length) * 100)} %)\nMontant confirmé : ${fcfa(ok.reduce((s, o) => s + total(o), 0))}\nÀ traiter : ${mine.filter((o) => o.status === "pending").length}`,
      });
    }

    for (const j of jobs) {
      if (!j.to) continue;
      (await sendWhatsApp(j.to, j.text)) ? sent++ : failed++;
    }
  }
  return NextResponse.json({ ok: true, sent, failed });
}
