"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, MapPin, MessageCircle, Phone, Search, Truck, UserCheck, XCircle } from "lucide-react";

import { telLink, whatsappLink } from "@/lib/phone";
import { assignOrderRider, mapApiOrder, persistOrderStatus, type RiderRow } from "@/lib/orders-api";
import type { Order } from "@/server/data/types";
import { useApp } from "@/components/layout/app-shell";
import { useShopBrand } from "@/lib/use-shop-brand";
import { orderWaVars, renderWaTemplate, resolveWaTemplates, templateKeyForStatus } from "@/lib/wa-templates";
import { useMoney } from "@/lib/store-currency";

type Tab = "assign" | "active" | "done" | "reminders" | "noanswer" | "failed";

const TABS: { id: Tab; label: string; statuses: string[] }[] = [
  { id: "assign", label: "À assigner", statuses: ["confirmed", "prepared", "postponed"] },
  { id: "active", label: "En cours", statuses: ["shipped"] },
  { id: "reminders", label: "Rappels", statuses: ["scheduled", "unreachable"] },
  { id: "noanswer", label: "Ne répond plus", statuses: ["no_answer"] },
  { id: "done", label: "Livrées", statuses: ["delivered"] },
  { id: "failed", label: "Échecs", statuses: ["failed", "returned", "rejected", "lost_unreachable", "rejected_invalid_number"] },
];

const FAIL_REASONS = ["Client injoignable", "Client absent", "Adresse introuvable", "Client a refusé le colis", "Reporté par le client", "Autre"];

export function DeliveriesClient({ storeSlug }: { storeSlug: string }) {
  const money = useMoney();
  const { activeRole } = useApp();
  const waTemplates = resolveWaTemplates(useShopBrand(storeSlug).waTemplates);
  // Colis qui vient de partir : on propose d'envoyer le suivi au client
  const [shippedNotice, setShippedNotice] = useState<Order | null>(null);
  // Le livreur ne voit que ses livraisons : pas d'affectation, pas de liens Livreurs / Tarifs
  const isRider = activeRole === "rider" || activeRole === "courier";
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [riders, setRiders] = useState<RiderRow[]>([]);
  const [tab, setTab] = useState<Tab>("assign");
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failing, setFailing] = useState<Order | null>(null);
  const [reason, setReason] = useState(FAIL_REASONS[0]);
  const [scheduling, setScheduling] = useState<{ order: Order; status: "scheduled" | "unreachable" } | null>(null);
  const [schedDate, setSchedDate] = useState("");
  const [schedTime, setSchedTime] = useState("10:00");

  const load = useCallback(async () => {
    try {
      const [o, r] = await Promise.all([
        fetch(`/api/orders?store=${encodeURIComponent(storeSlug)}`).then((x) => x.json()),
        fetch(`/api/riders?store=${encodeURIComponent(storeSlug)}`).then((x) => x.json()),
      ]);
      if (!o?.success) throw new Error(o?.error || "Commandes illisibles.");
      setOrders((o.orders as unknown[]).map(mapApiOrder));
      if (r?.success) setRiders(r.riders);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chargement impossible.");
      setOrders([]);
    }
  }, [storeSlug]);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 30000);
    return () => clearInterval(t);
  }, [load]);

  // Le livreur voit aussi une commande qu'on lui a confiée avant confirmation (statut « nouvelle »)
  const tabStatuses = useCallback(
    (id: Tab) => {
      const st = TABS.find((t) => t.id === id)!.statuses;
      return isRider && id === "assign" ? [...st, "pending"] : st;
    },
    [isRider]
  );

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { assign: 0, active: 0, done: 0, reminders: 0, noanswer: 0, failed: 0 };
    (orders || []).forEach((o) => {
      const t = TABS.find((x) => tabStatuses(x.id).includes(o.status));
      if (t) c[t.id]++;
    });
    return c;
  }, [orders, tabStatuses]);

  const list = useMemo(() => {
    const statuses = tabStatuses(tab);
    const q = query.trim().toLowerCase();
    return (orders || [])
      .filter((o) => statuses.includes(o.status))
      .filter((o) => !q || `${o.orderNumber} ${o.customerName} ${o.customerPhone} ${o.city}`.toLowerCase().includes(q))
      .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt));
  }, [orders, tab, query, tabStatuses]);

  const run = async (o: Order, fn: () => Promise<string | null>) => {
    setBusyId(o.orderNumber);
    setError("");
    const err = await fn();
    setBusyId(null);
    if (err) setError(err);
    await load();
  };

  const assign = (o: Order, riderId: string) => run(o, () => assignOrderRider(storeSlug, o.orderNumber, riderId || null));
  const setStatus = (o: Order, status: string, note?: string) =>
    run(o, async () => {
      const err = await persistOrderStatus(storeSlug, o.orderNumber, status, note);
      if (!err && status === "shipped" && o.customerPhone) setShippedNotice(o);
      return err;
    });

  const clientMessage = (o: Order, status: string = o.status) =>
    renderWaTemplate(
      waTemplates[templateKeyForStatus(status)],
      orderWaVars({ ...o, trackingToken: (o as { trackingToken?: string }).trackingToken }, typeof window !== "undefined" ? window.location.origin : "")
    );

  const riderMessage = (o: Order) => {
    const product = o.items?.[0]?.productName;
    const address = [o.deliveryAddress, o.district, o.city].filter(Boolean).join(", ");
    return [
      `Bonjour, une livraison vous est confiée${product ? ` : ${product}` : ""}.`,
      `Client : ${o.customerName}${o.customerPhone ? ` (${o.customerPhone})` : ""}`,
      address ? `Adresse : ${address}` : null,
      `Montant à encaisser : ${money(o.totalAmount)}`,
      "Merci et bonne livraison !",
    ]
      .filter(Boolean)
      .join("\n");
  };

  const activeRiders = riders.filter((r) => r.active);
  const base = `/app/${storeSlug}`;

  return (
    <div className="max-w-3xl mx-auto space-y-4 pb-24">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-extrabold text-[#111111] flex items-center gap-2">
          <Truck className="w-5 h-5" /> Livraisons
        </h1>
        <div className="flex gap-2 text-xs font-bold">
          <Link href={`${base}/livraisons/point-du-jour`} className="px-3 h-9 rounded-xl border border-black/10 bg-white flex items-center">Point du jour</Link>
          <Link href={`${base}/livraisons/statistiques`} className="px-3 h-9 rounded-xl border border-black/10 bg-white flex items-center">Statistiques</Link>
        {!isRider && <>
          <Link href={`${base}/livraisons/livreurs`} className="px-3 h-9 rounded-xl border border-black/10 bg-white flex items-center">Livreurs</Link>
          <Link href={`${base}/livraisons/tarifs`} className="px-3 h-9 rounded-xl border border-black/10 bg-white flex items-center">Tarifs</Link>
        </>}
        </div>
      </div>

      <div className="flex gap-1.5 overflow-x-auto -mx-1 px-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`shrink-0 h-10 px-4 rounded-xl text-xs font-bold cursor-pointer border ${tab === t.id ? "bg-[#0B0B0F] text-white border-[#111111]" : "bg-white border-black/10 text-[#333330]"}`}
          >
            {isRider && t.id === "assign" ? "À livrer" : t.label} <span className="opacity-70">({counts[t.id]})</span>
          </button>
        ))}
      </div>

      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#999990]" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher (n°, client, téléphone, ville)" className="w-full h-11 pl-9 pr-3 rounded-xl border border-black/10 bg-white text-sm" />
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">{error}</div>}

      {!isRider && tab === "assign" && activeRiders.length === 0 && orders !== null && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          Aucun livreur actif. <Link className="underline font-bold" href={`${base}/livraisons/livreurs`}>Ajoutez-en un</Link> pour affecter les commandes.
        </div>
      )}

      {orders === null ? (
        <div className="py-12 text-center text-sm text-[#7A7A7A] flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Chargement…
        </div>
      ) : list.length === 0 ? (
        <div className="rounded-[20px] border border-dashed border-black/15 p-8 text-center text-sm text-[#666660]">
          {tab === "assign" ? "Aucune commande à assigner. Confirmez des commandes pour les voir ici." : "Rien dans cet onglet."}
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((o) => {
            const busy = busyId === o.orderNumber;
            return (
              <div key={o.orderNumber} className="rounded-[20px] border border-black/[0.08] bg-white p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`${base}/commandes/${o.orderNumber}`} className="font-bold text-sm text-[#111111] hover:underline">{o.orderNumber}</Link>
                    <div className="text-sm text-[#333330] truncate">{o.customerName}</div>
                    <div className="text-xs text-[#666660] flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span className="truncate">{[o.deliveryAddress, o.district, o.city].filter(Boolean).join(", ")}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-bold text-sm">{money(o.totalAmount)}</div>
                    <div className="text-[10px] text-[#7A7A7A]">à encaisser</div>
                  </div>
                </div>

                {tab === "reminders" && o.scheduledAt && (
                  <div className={`text-xs rounded-lg px-3 py-2 font-semibold ${o.status === "unreachable" ? "text-orange-800 bg-orange-50" : "text-violet-800 bg-violet-50"}`}>
                    {o.status === "unreachable"
                      ? `📵 Injoignable · à rappeler le ${new Date(o.scheduledAt).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })} à ${new Date(o.scheduledAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`
                      : `📅 Programmée · livraison le ${new Date(o.scheduledAt).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })} à ${new Date(o.scheduledAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`}
                  </div>
                )}
                {o.statusReason && tab === "failed" && (
                  <div className="text-xs text-rose-700 bg-rose-50 rounded-lg px-3 py-2">Motif : {o.statusReason}</div>
                )}

                {!(isRider && tab === "noanswer") && <div className="flex flex-wrap items-center gap-2">
                  <a href={telLink(o.customerPhone)} className="h-9 px-3 rounded-lg border border-black/10 text-xs font-semibold flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" /> Appeler</a>
                  <a href={whatsappLink(o.customerPhone, clientMessage(o))} target="_blank" rel="noopener noreferrer" className="h-9 px-3 rounded-lg border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center gap-1.5"><MessageCircle className="w-3.5 h-3.5" /> Client</a>
                  {!isRider && o.assignedRider?.phone && (
                    <a href={whatsappLink(o.assignedRider.phone, riderMessage(o))} target="_blank" rel="noopener noreferrer" className="h-9 px-3 rounded-lg border border-emerald-200 text-emerald-700 text-xs font-semibold flex items-center gap-1.5"><Truck className="w-3.5 h-3.5" /> Envoyer au livreur</a>
                  )}
                </div>}

                {!isRider && (tab === "assign" || tab === "active") && (
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-[#666660] shrink-0" />
                    <select
                      disabled={busy}
                      value={o.assignedRider?.id || ""}
                      onChange={(e) => assign(o, e.target.value)}
                      className="flex-1 h-10 px-2 rounded-lg border border-black/10 bg-white text-sm"
                    >
                      <option value="">Aucun livreur</option>
                      {activeRiders.map((r) => (
                        <option key={r.id} value={r.id}>{r.name} · {money(r.default_fee)}</option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {tab === "assign" && (
                    <button type="button" disabled={busy || (!isRider && !o.assignedRider)} onClick={() => setStatus(o, "shipped")} className="h-10 px-4 rounded-xl bg-[#0B0B0F] text-white text-xs font-bold cursor-pointer disabled:opacity-40">
                      {busy ? "…" : isRider ? "Je pars livrer" : o.assignedRider ? "Expédier" : "Choisir un livreur d'abord"}
                    </button>
                  )}
                  {tab === "active" && (
                    <>
                      <button type="button" disabled={busy} onClick={() => setStatus(o, "delivered")} className="h-10 px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5 disabled:opacity-50">
                        <CheckCircle2 className="w-4 h-4" /> Livrée, argent encaissé
                      </button>
                      <button type="button" disabled={busy} onClick={() => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); void run(o, async () => persistOrderStatus(storeSlug, o.orderNumber, "unreachable", undefined, d.toISOString())); }} className="h-10 px-4 rounded-xl border border-orange-200 text-orange-700 text-xs font-bold cursor-pointer flex items-center gap-1.5 disabled:opacity-50">
                        Injoignable
                      </button>
                      <button type="button" disabled={busy} onClick={() => { setScheduling({ order: o, status: "scheduled" }); setSchedDate(new Date(Date.now() + 86400000).toISOString().slice(0, 10)); }} className="h-10 px-4 rounded-xl border border-violet-200 text-violet-700 text-xs font-bold cursor-pointer flex items-center gap-1.5 disabled:opacity-50">
                        Programmée
                      </button>
                      <button type="button" disabled={busy} onClick={() => { setFailing(o); setReason(FAIL_REASONS[0]); }} className="h-10 px-4 rounded-xl border border-rose-200 text-rose-700 text-xs font-bold cursor-pointer flex items-center gap-1.5 disabled:opacity-50">
                        <XCircle className="w-4 h-4" /> Échec
                      </button>
                    </>
                  )}
                  {tab === "reminders" && (
                    <button type="button" disabled={busy} onClick={() => setStatus(o, "delivered")} className="h-10 px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5 disabled:opacity-50">
                      <CheckCircle2 className="w-4 h-4" /> Livrée, argent encaissé
                    </button>
                  )}
                  {tab === "failed" && !isRider && (
                    <button type="button" disabled={busy} onClick={() => setStatus(o, "confirmed", "Relancée après échec")} className="h-10 px-4 rounded-xl border border-black/10 text-xs font-bold cursor-pointer disabled:opacity-50">
                      Relancer la livraison
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {scheduling && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-3" onClick={() => setScheduling(null)}>
          <div className="w-full max-w-sm bg-white rounded-[24px] p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-bold">{scheduling.status === "scheduled" ? "Programmer la livraison" : "Je vous reviens"} · {scheduling.order.orderNumber}</h2>
            <p className="text-sm text-[#333330]">
              Vous recevrez un rappel sur votre téléphone à l'heure choisie.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs font-semibold space-y-1">
                Date
                <input type="date" value={schedDate} onChange={(e) => setSchedDate(e.target.value)} className="w-full h-10 px-2 rounded-lg border border-black/10 bg-white text-sm" />
              </label>
              <label className="text-xs font-semibold space-y-1">
                Heure
                <input type="time" value={schedTime} onChange={(e) => setSchedTime(e.target.value)} className="w-full h-10 px-2 rounded-lg border border-black/10 bg-white text-sm" />
              </label>
            </div>
            <div className="flex gap-2 justify-end pt-1">
              <button type="button" onClick={() => setScheduling(null)} className="h-10 px-4 rounded-xl border border-black/10 text-xs font-bold cursor-pointer">Annuler</button>
              <button
                type="button"
                disabled={!schedDate || !schedTime}
                onClick={() => {
                  const sc = scheduling;
                  const when = new Date(`${schedDate}T${schedTime}:00`);
                  setScheduling(null);
                  if (!sc) return;
                  void run(sc.order, async () => persistOrderStatus(storeSlug, sc.order.orderNumber, sc.status, undefined, when.toISOString()));
                }}
                className="h-10 px-4 rounded-xl bg-[#0B0B0F] text-white text-xs font-bold cursor-pointer disabled:opacity-40"
              >
                Enregistrer le rappel
              </button>
            </div>
          </div>
        </div>
      )}

      {shippedNotice && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-3" onClick={() => setShippedNotice(null)}>
          <div className="w-full max-w-sm bg-white rounded-[24px] p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-bold">Colis en route · {shippedNotice.orderNumber}</h2>
            <p className="text-sm text-[#333330]">Prévenez {shippedNotice.customerName.split(" ")[0] || "le client"} : le message contient son lien de suivi.</p>
            <p className="text-xs whitespace-pre-wrap rounded-xl bg-[#FAF8F5] border border-black/10 p-3">{clientMessage(shippedNotice, "shipped")}</p>
            <div className="flex gap-2 justify-end pt-1">
              <button type="button" onClick={() => setShippedNotice(null)} className="h-10 px-4 rounded-xl border border-black/10 text-xs font-bold cursor-pointer">Plus tard</button>
              <a
                href={whatsappLink(shippedNotice.customerPhone, clientMessage(shippedNotice, "shipped"))}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setShippedNotice(null)}
                className="h-10 px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer flex items-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" /> Envoyer sur WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}

      {failing && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-3" onClick={() => setFailing(null)}>
          <div className="w-full max-w-sm bg-white rounded-[24px] p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-bold">Motif de l'échec · {failing.orderNumber}</h2>
            <div className="space-y-1.5">
              {FAIL_REASONS.map((r) => (
                <label key={r} className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="radio" checked={reason === r} onChange={() => setReason(r)} /> {r}
                </label>
              ))}
            </div>
            <div className="flex gap-2 justify-end pt-1">
              <button type="button" onClick={() => setFailing(null)} className="h-10 px-4 rounded-xl border border-black/10 text-xs font-bold cursor-pointer">Annuler</button>
              <button
                type="button"
                onClick={() => { const o = failing; setFailing(null); void setStatus(o, "failed", reason); }}
                className="h-10 px-4 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                Confirmer l'échec
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
