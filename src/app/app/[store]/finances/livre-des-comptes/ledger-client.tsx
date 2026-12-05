"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { useMoney } from "@/lib/store-currency";
import { cn } from "@/lib/utils";

interface LedgerDay {
  day: string;
  sales: number;
  product_cost: number;
  rider_fees: number;
  expenses: number;
  result: number;
  delivered_count: number;
}
interface Remittance {
  paid_on: string;
  amount: number;
  rider_name: string | null;
  note: string | null;
}

const PERIODS = [
  { id: "7", label: "7 jours" },
  { id: "30", label: "30 jours" },
  { id: "month", label: "Ce mois" },
] as const;

const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
function range(p: string): { from: string; to: string } {
  const now = new Date();
  const to = iso(now);
  if (p === "month") return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to };
  const n = Number(p) - 1;
  return { from: iso(new Date(now.getTime() - n * 86400000)), to };
}

/** Livre des comptes : chaque jour de la période, avec le résultat et le solde cumulé. Données réelles de la boutique. */
export function LedgerClient({ storeSlug }: { storeSlug: string }) {
  const money = useMoney();
  const [period, setPeriod] = useState<string>("30");
  const [days, setDays] = useState<LedgerDay[]>([]);
  const [remittances, setRemittances] = useState<Remittance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const r = useMemo(() => range(period), [period]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/finance/ledger?store=${encodeURIComponent(storeSlug)}&from=${r.from}&to=${r.to}`);
      const d = await res.json();
      if (!res.ok || !d.success) throw new Error(d.error || "Lecture impossible.");
      setDays(d.days || []);
      setRemittances(d.remittances || []);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lecture impossible.");
    }
    setLoading(false);
  }, [storeSlug, r]);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo(
    () =>
      days.reduce<(LedgerDay & { running: number })[]>((acc, d) => {
        const prev = acc.length ? acc[acc.length - 1].running : 0;
        return [...acc, { ...d, running: prev + d.result }];
      }, []),
    [days]
  );

  const totals = useMemo(
    () =>
      days.reduce(
        (t, d) => ({
          sales: t.sales + d.sales,
          product_cost: t.product_cost + d.product_cost,
          rider_fees: t.rider_fees + d.rider_fees,
          expenses: t.expenses + d.expenses,
          result: t.result + d.result,
          delivered: t.delivered + d.delivered_count,
        }),
        { sales: 0, product_cost: 0, rider_fees: 0, expenses: 0, result: 0, delivered: 0 }
      ),
    [days]
  );

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#111111]">Livre des comptes</h1>
          <p className="text-sm text-[#7A7A7A] mt-1">Jour par jour : ventes livrées, coûts, dépenses et solde cumulé.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={cn(
                "px-3 py-1.5 rounded-full border text-xs font-bold",
                period === p.id ? "border-[#0B0B0F] bg-[#0B0B0F] text-white" : "border-[#E6E0D4] bg-white text-[#111111]"
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {error && <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{error}</div>}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[#7A7A7A] p-6">
          <Loader2 className="w-4 h-4 animate-spin" /> Chargement…
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-3xl border border-[#E6E0D4] bg-white p-8 text-sm text-[#7A7A7A]">
          Aucune commande livrée sur cette période.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Stat label="Ventes livrées" value={money(totals.sales)} sub={`${totals.delivered} commande(s)`} />
            <Stat label="Coût des produits + livreurs" value={money(totals.product_cost + totals.rider_fees)} />
            <Stat label="Dépenses" value={money(totals.expenses)} />
            <Stat label="Résultat de la période" value={money(totals.result)} tone={totals.result >= 0 ? "good" : "bad"} />
          </div>

          <div className="rounded-3xl border border-[#E6E0D4] bg-white overflow-x-auto">
            <table className="w-full text-sm min-w-[720px]">
              <thead>
                <tr className="text-xs font-bold text-[#7A7A7A] border-b border-[#E6E0D4] text-right">
                  <th className="px-4 py-3 text-left">Date</th>
                  <th className="px-4 py-3">Ventes livrées</th>
                  <th className="px-4 py-3">Coût produits</th>
                  <th className="px-4 py-3">Frais livreurs</th>
                  <th className="px-4 py-3">Dépenses</th>
                  <th className="px-4 py-3">Résultat</th>
                  <th className="px-4 py-3">Solde cumulé</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => (
                  <tr key={d.day} className="border-b border-[#E6E0D4] last:border-b-0 text-right text-[#111111]">
                    <td className="px-4 py-3 text-left font-semibold">{new Date(d.day + "T00:00:00").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })}</td>
                    <td className="px-4 py-3">{money(d.sales)}</td>
                    <td className="px-4 py-3">{money(d.product_cost)}</td>
                    <td className="px-4 py-3">{money(d.rider_fees)}</td>
                    <td className="px-4 py-3">{money(d.expenses)}</td>
                    <td className={cn("px-4 py-3 font-bold", d.result < 0 && "text-rose-700")}>{money(d.result)}</td>
                    <td className={cn("px-4 py-3 font-bold", d.running < 0 && "text-rose-700")}>{money(d.running)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-3xl border border-[#E6E0D4] bg-white p-5">
            <h2 className="text-sm font-bold text-[#111111] mb-3">Reversements des livreurs sur la période</h2>
            {remittances.length === 0 ? (
              <p className="text-sm text-[#7A7A7A]">Aucun reversement sur cette période.</p>
            ) : (
              <ul className="divide-y divide-[#E6E0D4]">
                {remittances.map((x, i) => (
                  <li key={`${x.paid_on}-${i}`} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <span className="text-[#111111]">
                      {x.rider_name || "Livreur"} <span className="text-[#7A7A7A]">· {x.paid_on}</span>
                      {x.note ? <span className="text-[#7A7A7A]"> · {x.note}</span> : null}
                    </span>
                    <span className="font-bold text-[#111111]">{money(x.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "good" | "bad" }) {
  return (
    <div className="rounded-2xl border border-[#E6E0D4] bg-white p-4">
      <p className="text-xs font-bold text-[#7A7A7A]">{label}</p>
      <p className={cn("text-lg font-extrabold mt-1", tone === "good" && "text-emerald-700", tone === "bad" && "text-rose-700", !tone && "text-[#111111]")}>{value}</p>
      {sub && <p className="text-xs text-[#7A7A7A] mt-0.5">{sub}</p>}
    </div>
  );
}
