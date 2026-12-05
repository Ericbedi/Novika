"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useApp } from "@/components/layout/app-shell";
import { mapApiOrder } from "@/lib/orders-api";

import type { Order } from "@/server/data/types";
import { useMoney } from "@/lib/store-currency";

type Mode = "closer" | "rider";
type Period = 7 | 30 | 90 | 0;

const DELIVERED = ["delivered"];
const FAILED = ["failed", "returned", "rejected", "rejected_invalid_number", "cancelled", "lost_unreachable"];
const CONFIRMED = ["confirmed", "prepared", "shipped", "handed_over", "in_transit", "delivered"];
const REJECTED = ["rejected", "rejected_invalid_number", "cancelled", "lost_unreachable"];

const PERIODS: { v: Period; label: string }[] = [
  { v: 7, label: "7 jours" },
  { v: 30, label: "30 jours" },
  { v: 90, label: "90 jours" },
  { v: 0, label: "Tout" },
];

function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

function Stat({ title, value, tone = "" }: { title: string; value: string | number; tone?: string }) {
  return (
    <div className="rounded-2xl border border-black/[0.08] bg-white p-3.5">
      <p className="text-[11px] text-[#666660] leading-tight">{title}</p>
      <p className={`mt-1 text-xl font-black tabular-nums ${tone || "text-[#111111]"}`}>{value}</p>
    </div>
  );
}

/** Statistiques de performance personnelles : closer (confirmation, livraison) ou livreur (réussite, encaissé, frais). */
export function PerformanceStatsClient({ storeSlug, mode }: { storeSlug: string; mode: Mode }) {
  const money = useMoney();
  const { currentUser } = useApp();
  const base = `/app/${storeSlug}`;
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");
  const [period, setPeriod] = useState<Period>(30);

  useEffect(() => {
    let alive = true;
    fetch(`/api/orders?store=${encodeURIComponent(storeSlug)}`)
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        if (!d?.success || !Array.isArray(d.orders)) { setError(d?.error || "Impossible de charger les commandes."); return; }
        setOrders(d.orders.map(mapApiOrder));
      })
      .catch(() => alive && setError("Connexion impossible."));
    return () => { alive = false; };
  }, [storeSlug]);

  const data = useMemo(() => {
    const all = orders || [];
    const since = period ? new Date(Date.now() - period * 86400000) : null;
    const inRange = (iso: string) => !since || new Date(iso) >= since;
    const st = (o: Order) => String(o.status);
    const fee = (o: Order) => Number((o as unknown as { riderFee?: number }).riderFee) || 0;

    // Série par jour (7 jours max affichés pour rester lisible sur téléphone)
    const days = Math.min(period || 14, 14);
    const series: { key: string; label: string; value: number }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      series.push({ key: dayKey(d), label: `${d.getDate()}/${d.getMonth() + 1}`, value: 0 });
    }
    const bump = (iso: string) => { const s = series.find((x) => x.key === dayKey(new Date(iso))); if (s) s.value += 1; };

    if (mode === "rider") {
      const mine = all.filter((o) => inRange(o.updatedAt));
      const delivered = mine.filter((o) => DELIVERED.includes(st(o)));
      const failed = mine.filter((o) => FAILED.includes(st(o)));
      delivered.forEach((o) => bump(o.updatedAt));
      const collected = delivered.reduce((s, o) => s + o.totalAmount, 0);
      const fees = delivered.reduce((s, o) => s + fee(o), 0);
      return { series, seriesLabel: "Livraisons par jour", delivered, failed, collected, fees, net: collected - fees, rate: pct(delivered.length, delivered.length + failed.length), toDeliver: all.filter((o) => !DELIVERED.includes(st(o)) && !FAILED.includes(st(o))).length };
    }
    const received = all.filter((o) => inRange(o.createdAt));
    const handled = received.filter((o) => st(o) !== "pending");
    const confirmed = received.filter((o) => CONFIRMED.includes(st(o)));
    const delivered = received.filter((o) => DELIVERED.includes(st(o)));
    const rejected = received.filter((o) => REJECTED.includes(st(o)));
    received.forEach((o) => bump(o.createdAt));
    return {
      series, seriesLabel: "Commandes reçues par jour", received, handled, confirmed, delivered, rejected,
      confirmRate: pct(confirmed.length, received.length), deliveryRate: pct(delivered.length, confirmed.length),
      revenue: delivered.reduce((s, o) => s + o.totalAmount, 0), pending: all.filter((o) => st(o) === "pending").length,
    };
  }, [orders, period, mode]);

  const max = Math.max(1, ...data.series.map((s) => s.value));
  const who = currentUser?.name || "";
  const d = data as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-16">
      <div className="flex items-center gap-3">
        <Link href={mode === "rider" ? `${base}/livraisons` : `${base}/commandes`} aria-label="Retour" className="h-10 w-10 rounded-xl border border-black/10 bg-white flex items-center justify-center shrink-0"><ArrowLeft className="w-4 h-4" /></Link>
        <div className="min-w-0">
          <h1 className="text-lg font-black text-[#111111] leading-tight">Mes statistiques</h1>
          <p className="text-xs text-[#666660] truncate">{mode === "rider" ? "Livreur" : "Closer"}{who ? ` · ${who}` : ""}</p>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto">
        {PERIODS.map((p) => (
          <button key={p.v} type="button" onClick={() => setPeriod(p.v)} className={`h-10 px-4 rounded-xl border text-xs font-bold whitespace-nowrap cursor-pointer ${period === p.v ? "bg-[#0B0B0F] text-white border-[#0B0B0F]" : "bg-white border-black/10 text-[#111111]"}`}>{p.label}</button>
        ))}
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs p-3">{error}</div>}
      {orders === null && !error && <p className="text-xs text-[#888880]">Chargement…</p>}

      {orders !== null && mode === "closer" && (
        <div className="grid grid-cols-2 gap-3">
          <Stat title="Commandes reçues" value={d.received.length} />
          <Stat title="Confirmées" value={d.confirmed.length} tone="text-emerald-700" />
          <Stat title="Taux de confirmation" value={`${d.confirmRate} %`} />
          <Stat title="Taux de livraison (sur confirmées)" value={`${d.deliveryRate} %`} />
          <Stat title="Livrées" value={d.delivered.length} />
          <Stat title="Rejetées / annulées / perdues" value={d.rejected.length} tone={d.rejected.length ? "text-rose-700" : ""} />
          <div className="col-span-2 rounded-2xl bg-[#0B0B0F] text-[#FAF8F5] p-4">
            <p className="text-[11px] opacity-80">Chiffre d&apos;affaires livré</p>
            <p className="text-2xl font-black tabular-nums mt-0.5">{money(d.revenue)}</p>
          </div>
          <Stat title="Encore à traiter (toutes dates)" value={d.pending} />
        </div>
      )}

      {orders !== null && mode === "rider" && (
        <div className="grid grid-cols-2 gap-3">
          <Stat title="Livraisons réussies" value={d.delivered.length} tone="text-emerald-700" />
          <Stat title="Échecs / retours" value={d.failed.length} tone={d.failed.length ? "text-rose-700" : ""} />
          <Stat title="Taux de réussite" value={`${d.rate} %`} />
          <Stat title="Reste à livrer (toutes dates)" value={d.toDeliver} />
          <Stat title="Encaissé chez les clients" value={money(d.collected)} />
          <Stat title="Vos frais de livraison" value={money(d.fees)} />
          <div className="col-span-2 rounded-2xl bg-[#0B0B0F] text-[#FAF8F5] p-4">
            <p className="text-[11px] opacity-80">Net à reverser (encaissé − frais)</p>
            <p className="text-2xl font-black tabular-nums mt-0.5">{money(d.net)}</p>
          </div>
        </div>
      )}

      {orders !== null && (
        <div className="rounded-2xl border border-black/[0.08] bg-white p-4 space-y-3">
          <h2 className="text-sm font-black text-[#111111]">{data.seriesLabel}</h2>
          <div className="flex items-end gap-1.5 h-32">
            {data.series.map((s) => (
              <div key={s.key} className="flex-1 min-w-0 flex flex-col items-center justify-end h-full gap-1">
                <span className="text-[10px] font-bold tabular-nums text-[#666660]">{s.value || ""}</span>
                <div className="w-full rounded-t-md bg-[#0B0B0F]" style={{ height: `${Math.max(s.value ? 6 : 2, (s.value / max) * 100)}%`, opacity: s.value ? 1 : 0.15 }} />
              </div>
            ))}
          </div>
          <div className="flex gap-1.5">
            {data.series.map((s) => <span key={s.key} className="flex-1 min-w-0 text-center text-[9px] text-[#888880] truncate">{s.label}</span>)}
          </div>
        </div>
      )}
    </div>
  );
}
