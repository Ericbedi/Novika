"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CalendarDays, Copy, Check, MessageCircle, Printer } from "lucide-react";
import { useApp } from "@/components/layout/app-shell";
import { mapApiOrder } from "@/lib/orders-api";
import { formatFcfa } from "@/lib/money";
import { ORDER_STATUS_LABELS, type Order } from "@/server/data/types";

type Mode = "closer" | "rider";

const DELIVERED = ["delivered"];
const FAILED = ["failed", "returned", "rejected", "rejected_invalid_number", "cancelled", "lost_unreachable"];
const CONFIRMED = ["confirmed", "prepared", "shipped", "handed_over", "in_transit", "delivered"];
const UNREACHABLE = ["unreachable", "no_answer", "lost_unreachable"];
const POSTPONED = ["postponed", "scheduled"];
const REJECTED = ["rejected", "rejected_invalid_number", "cancelled"];

const EXTRA_LABELS: Record<string, string> = {
  failed: "Livraison échouée",
  returned: "Retournée",
  shipped: "Expédiée",
  handed_over: "Remise au livreur",
  in_transit: "En route",
};
const label = (s: string) => (ORDER_STATUS_LABELS as Record<string, string>)[s] || EXTRA_LABELS[s] || s;

/** Jour local au format AAAA-MM-JJ (le téléphone et le PC affichent le même jour) */
function dayKey(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function prettyDay(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

const ROW = "flex items-center justify-between gap-3 rounded-xl border border-black/[0.08] bg-white p-3";
/** Le livreur n'a pas accès à la fiche détaillée d'une commande : ligne non cliquable pour lui. */
function Wrap({ href, children }: { href?: string; children: React.ReactNode }) {
  return href ? <Link href={href} className={ROW}>{children}</Link> : <div className={ROW}>{children}</div>;
}

function Stat({ title, value, tone = "" }: { title: string; value: string | number; tone?: string }) {
  return (
    <div className="rounded-2xl border border-black/[0.08] bg-white p-3.5">
      <p className="text-[11px] text-[#666660] leading-tight">{title}</p>
      <p className={`mt-1 text-xl font-black tabular-nums ${tone || "text-[#111111]"}`}>{value}</p>
    </div>
  );
}

export function DailyReportClient({ storeSlug, mode }: { storeSlug: string; mode: Mode }) {
  const { currentUser, activeRole } = useApp();
  const isAdmin = activeRole === "owner" || activeRole === "admin" || activeRole === "manager";
  const base = `/app/${storeSlug}`;
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");
  const [day, setDay] = useState(() => dayKey(new Date()));
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch(`/api/orders?store=${encodeURIComponent(storeSlug)}`)
        .then((r) => r.json())
        .then((d) => {
          if (!alive) return;
          if (!d?.success || !Array.isArray(d.orders)) { setError(d?.error || "Impossible de charger les commandes."); return; }
          setError("");
          setOrders(d.orders.map(mapApiOrder));
        })
        .catch(() => alive && setError("Connexion impossible."));
    load();
    const t = setInterval(load, 60000);
    return () => { alive = false; clearInterval(t); };
  }, [storeSlug]);

  const r = useMemo(() => {
    const all = orders || [];
    const st = (o: Order) => String(o.status);
    const changedToday = all.filter((o) => dayKey(o.updatedAt) === day);
    const fee = (o: Order) => Number((o as unknown as { riderFee?: number }).riderFee) || 0;

    if (mode === "rider") {
      const delivered = changedToday.filter((o) => DELIVERED.includes(st(o)));
      const failed = changedToday.filter((o) => FAILED.includes(st(o)));
      const toDeliver = all.filter((o) => !DELIVERED.includes(st(o)) && !FAILED.includes(st(o)));
      const collected = delivered.reduce((s, o) => s + o.totalAmount, 0);
      const fees = delivered.reduce((s, o) => s + fee(o), 0);
      return { delivered, failed, toDeliver, collected, fees, net: collected - fees, rows: [...delivered, ...failed] };
    }
    const received = all.filter((o) => dayKey(o.createdAt) === day);
    const handled = changedToday.filter((o) => st(o) !== "pending");
    const confirmed = handled.filter((o) => CONFIRMED.includes(st(o)));
    const unreachable = handled.filter((o) => UNREACHABLE.includes(st(o)));
    const postponed = handled.filter((o) => POSTPONED.includes(st(o)));
    const rejected = handled.filter((o) => REJECTED.includes(st(o)));
    const delivered = handled.filter((o) => DELIVERED.includes(st(o)));
    const pending = all.filter((o) => st(o) === "pending");
    const amount = confirmed.reduce((s, o) => s + o.totalAmount, 0);
    const rate = handled.length ? Math.round((confirmed.length / handled.length) * 100) : 0;
    return { received, handled, confirmed, unreachable, postponed, rejected, delivered, pending, amount, rate, rows: handled };
  }, [orders, day, mode]);

  // Détail par personne (admin uniquement) : un closer par ligne, ou un livreur par ligne
  const breakdown = useMemo(() => {
    if (!isAdmin || orders === null) return [] as { name: string; cells: (string | number)[] }[];
    const st = (o: Order) => String(o.status);
    const fee = (o: Order) => Number((o as unknown as { riderFee?: number }).riderFee) || 0;
    const key = (n?: string) => n || "Non assigné";
    const groups = new Map<string, Order[]>();
    for (const o of orders) {
      const k = key(mode === "rider" ? o.assignedRider?.name : o.assignedCloser?.name);
      groups.set(k, [...(groups.get(k) || []), o]);
    }
    return [...groups.entries()].map(([name, list]) => {
      const today = list.filter((o) => dayKey(o.updatedAt) === day);
      if (mode === "rider") {
        const del = today.filter((o) => DELIVERED.includes(st(o)));
        const fail = today.filter((o) => FAILED.includes(st(o)));
        const coll = del.reduce((s, o) => s + o.totalAmount, 0);
        const fees = del.reduce((s, o) => s + fee(o), 0);
        const left = list.filter((o) => !DELIVERED.includes(st(o)) && !FAILED.includes(st(o))).length;
        return { name, cells: [del.length, fail.length, formatFcfa(coll), formatFcfa(fees), formatFcfa(coll - fees), left] };
      }
      const rec = list.filter((o) => dayKey(o.createdAt) === day).length;
      const handled = today.filter((o) => st(o) !== "pending");
      const conf = handled.filter((o) => CONFIRMED.includes(st(o)));
      const amt = conf.reduce((s, o) => s + o.totalAmount, 0);
      const rate = handled.length ? Math.round((conf.length / handled.length) * 100) : 0;
      return { name, cells: [rec, handled.length, conf.length, `${rate} %`, formatFcfa(amt), list.filter((o) => st(o) === "pending").length] };
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [orders, day, mode, isAdmin]);
  const breakdownHead = mode === "rider"
    ? ["Livreur", "Livrées", "Échecs", "Encaissé", "Frais", "Net", "Reste"]
    : ["Closer", "Reçues", "Traitées", "Confirmées", "Taux", "Montant", "À traiter"];

  const who = currentUser?.name || "";
  const summary = useMemo(() => {
    const head = `Point du ${prettyDay(day)}${who ? ` — ${who}` : ""}`;
    if (mode === "rider") {
      const x = r as Extract<typeof r, { toDeliver: Order[] }>;
      return [head, `Livrées : ${x.delivered.length}`, `Échecs / retours : ${x.failed.length}`, `Encaissé : ${formatFcfa(x.collected)}`, `Frais livreur : ${formatFcfa(x.fees)}`, `Net à reverser : ${formatFcfa(x.net)}`, `Reste à livrer : ${x.toDeliver.length}`].join("\n");
    }
    const x = r as Extract<typeof r, { received: Order[] }>;
    return [head, `Reçues : ${x.received.length}`, `Traitées : ${x.handled.length}`, `Confirmées : ${x.confirmed.length} (${x.rate} %)`, `Injoignables : ${x.unreachable.length}`, `Reportées : ${x.postponed.length}`, `Rejetées / annulées : ${x.rejected.length}`, `Montant confirmé : ${formatFcfa(x.amount)}`, `Encore à traiter : ${x.pending.length}`].join("\n");
  }, [r, day, who, mode]);

  const copy = async () => {
    try { await navigator.clipboard.writeText(summary); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignoré */ }
  };

  const backHref = mode === "rider" ? `${base}/livraisons` : `${base}/commandes`;
  const isToday = day === dayKey(new Date());

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-16">
      <div className="flex items-center gap-3">
        <Link href={backHref} aria-label="Retour" className="print:hidden h-10 w-10 rounded-xl border border-black/10 bg-white flex items-center justify-center shrink-0"><ArrowLeft className="w-4 h-4" /></Link>
        <div className="min-w-0">
          <h1 className="text-lg font-black text-[#111111] leading-tight">Point du jour</h1>
          <p className="text-xs text-[#666660] capitalize truncate">{prettyDay(day)}{who ? ` · ${who}` : ""}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <label className="h-10 px-3 rounded-xl border border-black/10 bg-white flex items-center gap-2 text-xs font-semibold">
          <CalendarDays className="w-4 h-4 text-[#666660]" />
          <input type="date" value={day} max={dayKey(new Date())} onChange={(e) => e.target.value && setDay(e.target.value)} className="bg-transparent outline-none text-sm" />
        </label>
        {!isToday && <button type="button" onClick={() => setDay(dayKey(new Date()))} className="h-10 px-3 rounded-xl border border-black/10 bg-white text-xs font-bold cursor-pointer">Aujourd&apos;hui</button>}
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs p-3">{error}</div>}
      {orders === null && !error && <p className="text-xs text-[#888880]">Chargement…</p>}

      {orders !== null && mode === "rider" && (() => {
        const x = r as Extract<typeof r, { toDeliver: Order[] }>;
        return (
          <div className="grid grid-cols-2 gap-3">
            <Stat title="Livrées" value={x.delivered.length} tone="text-emerald-700" />
            <Stat title="Échecs / retours" value={x.failed.length} tone={x.failed.length ? "text-rose-700" : ""} />
            <Stat title="Encaissé chez les clients" value={formatFcfa(x.collected)} />
            <Stat title="Vos frais de livraison" value={formatFcfa(x.fees)} />
            <div className="col-span-2 rounded-2xl bg-[#0B0B0F] text-[#FAF8F5] p-4">
              <p className="text-[11px] opacity-80">Net à reverser (encaissé − frais)</p>
              <p className="text-2xl font-black tabular-nums mt-0.5">{formatFcfa(x.net)}</p>
            </div>
            <Stat title="Reste à livrer (toutes dates)" value={x.toDeliver.length} />
          </div>
        );
      })()}

      {orders !== null && mode === "closer" && (() => {
        const x = r as Extract<typeof r, { received: Order[] }>;
        return (
          <div className="grid grid-cols-2 gap-3">
            <Stat title="Commandes reçues" value={x.received.length} />
            <Stat title="Commandes traitées" value={x.handled.length} />
            <Stat title="Confirmées" value={x.confirmed.length} tone="text-emerald-700" />
            <Stat title="Taux de confirmation" value={`${x.rate} %`} />
            <Stat title="Injoignables" value={x.unreachable.length} tone={x.unreachable.length ? "text-amber-700" : ""} />
            <Stat title="Reportées / programmées" value={x.postponed.length} />
            <Stat title="Rejetées / annulées" value={x.rejected.length} tone={x.rejected.length ? "text-rose-700" : ""} />
            <Stat title="Livrées" value={x.delivered.length} />
            <div className="col-span-2 rounded-2xl bg-[#0B0B0F] text-[#FAF8F5] p-4">
              <p className="text-[11px] opacity-80">Montant des commandes confirmées</p>
              <p className="text-2xl font-black tabular-nums mt-0.5">{formatFcfa(x.amount)}</p>
            </div>
            <Stat title="Encore à traiter (toutes dates)" value={x.pending.length} />
          </div>
        );
      })()}

      {orders !== null && (
        <div className="space-y-2">
          <h2 className="text-sm font-black text-[#111111]">{mode === "rider" ? "Livraisons du jour" : "Commandes traitées ce jour"}</h2>
          {r.rows.length === 0 ? (
            <p className="text-xs text-[#888880] rounded-xl border border-dashed border-black/10 p-4 text-center">Rien à afficher pour ce jour.</p>
          ) : (
            <ul className="space-y-2">
              {r.rows.map((o) => (
                <li key={o.id}>
                  <Wrap href={mode === "closer" ? `${base}/commandes/${o.orderNumber}` : undefined}>
                    <div className="min-w-0">
                      <p className="text-xs font-mono font-bold text-[#111111] truncate">{o.orderNumber}</p>
                      <p className="text-xs text-[#666660] truncate">{o.customerName} · {o.city}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-black tabular-nums">{formatFcfa(o.totalAmount)}</p>
                      <p className="text-[11px] text-[#666660]">{label(String(o.status))}</p>
                    </div>
                  </Wrap>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {orders !== null && isAdmin && breakdown.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-black text-[#111111]">{mode === "rider" ? "Détail par livreur" : "Détail par closer"}</h2>
          <div className="overflow-x-auto rounded-xl border border-black/[0.08] bg-white">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[#666660] border-b border-black/[0.06]">
                  {breakdownHead.map((h) => <th key={h} className="px-3 py-2 font-bold whitespace-nowrap">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {breakdown.map((b) => (
                  <tr key={b.name} className="border-b border-black/[0.04] last:border-0">
                    <td className="px-3 py-2 font-bold text-[#111111] whitespace-nowrap">{b.name}</td>
                    {b.cells.map((c, i) => <td key={i} className="px-3 py-2 tabular-nums whitespace-nowrap">{c}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {orders !== null && (
        <div className="flex flex-wrap gap-2 pt-1 print:hidden">
          <button type="button" onClick={copy} className="h-11 px-4 rounded-xl bg-[#0B0B0F] text-white text-xs font-bold flex items-center gap-2 cursor-pointer">
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}{copied ? "Résumé copié" : "Copier le résumé"}
          </button>
          <button type="button" onClick={() => window.print()} className="h-11 px-4 rounded-xl border border-black/10 bg-white text-xs font-bold flex items-center gap-2 cursor-pointer">
            <Printer className="w-4 h-4" /> Télécharger en PDF
          </button>
          <a href={`https://wa.me/?text=${encodeURIComponent(summary)}`} target="_blank" rel="noopener noreferrer" className="h-11 px-4 rounded-xl border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center gap-2">
            <MessageCircle className="w-4 h-4" /> Envoyer sur WhatsApp
          </a>
        </div>
      )}
    </div>
  );
}
