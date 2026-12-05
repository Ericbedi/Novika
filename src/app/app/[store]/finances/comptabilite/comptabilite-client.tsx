"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { useMoney } from "@/lib/store-currency";
import { cn } from "@/lib/utils";

interface Month {
  month: string;
  revenue: number;
  cogs: number;
  rider_fees: number;
  expenses: number;
  net_before_salary: number;
  salary: number;
  profit_in_pocket: number;
}
interface Allocation {
  order_number: string;
  product: string;
  delivered_on: string;
  quantity: number;
  unit_cost: number;
  cost: number;
  lot_date: string | null;
  source: string;
}

const monthLabel = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(y, mo - 1, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
};

/** Comptabilité : du coût d'achat à la livraison, bénéfice réel par mois, salaire de 10 % et trace par commande. */
export function ComptabiliteClient({ storeSlug }: { storeSlug: string }) {
  const money = useMoney();
  const [months, setMonths] = useState<Month[]>([]);
  const [allocations, setAllocations] = useState<Allocation[]>([]);
  const [stockValue, setStockValue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/finance/accounting?store=${encodeURIComponent(storeSlug)}`);
      const d = await res.json();
      if (!res.ok || !d.success) throw new Error(d.error || "Lecture impossible.");
      setMonths(d.months || []);
      setAllocations(d.allocations || []);
      setStockValue(Number(d.stock_value) || 0);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lecture impossible.");
    }
    setLoading(false);
  }, [storeSlug]);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? allocations.filter((a) => a.order_number.toLowerCase().includes(q) || a.product.toLowerCase().includes(q)) : allocations;
  }, [allocations, query]);

  return (
    <div className="space-y-6 pb-24">
      <div>
        <h1 className="text-2xl font-bold text-[#111111]">Comptabilité</h1>
        <p className="text-sm text-[#7A7A7A] mt-1">
          Tout se calcule à partir des achats, des commandes livrées et des dépenses. Le salaire est de 10 % du bénéfice net du mois.
        </p>
      </div>

      {error && <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{error}</div>}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[#7A7A7A] p-6"><Loader2 className="w-4 h-4 animate-spin" /> Calcul en cours…</div>
      ) : (
        <>
          <div className="rounded-3xl border border-[#E6E0D4] bg-white overflow-x-auto">
            {months.length === 0 ? (
              <p className="p-6 text-sm text-[#7A7A7A]">Aucune commande livrée pour l&apos;instant.</p>
            ) : (
              <table className="w-full text-sm min-w-[820px]">
                <thead>
                  <tr className="text-xs font-bold text-[#7A7A7A] border-b border-[#E6E0D4] text-right">
                    <th className="px-4 py-3 text-left">Mois</th>
                    <th className="px-4 py-3">Ventes livrées</th>
                    <th className="px-4 py-3">Coût des ventes</th>
                    <th className="px-4 py-3">Frais livreurs</th>
                    <th className="px-4 py-3">Dépenses</th>
                    <th className="px-4 py-3">Bénéfice net</th>
                    <th className="px-4 py-3">Salaire (10 %)</th>
                    <th className="px-4 py-3">En poche</th>
                  </tr>
                </thead>
                <tbody>
                  {months.map((m) => (
                    <tr key={m.month} className="border-b border-[#E6E0D4] last:border-b-0 text-right text-[#111111]">
                      <td className="px-4 py-3 text-left font-semibold capitalize">{monthLabel(m.month)}</td>
                      <td className="px-4 py-3">{money(m.revenue)}</td>
                      <td className="px-4 py-3">{money(m.cogs)}</td>
                      <td className="px-4 py-3">{money(m.rider_fees)}</td>
                      <td className="px-4 py-3">{money(m.expenses)}</td>
                      <td className={cn("px-4 py-3 font-bold", m.net_before_salary < 0 && "text-rose-700")}>{money(m.net_before_salary)}</td>
                      <td className="px-4 py-3">{money(m.salary)}</td>
                      <td className={cn("px-4 py-3 font-extrabold", m.profit_in_pocket < 0 ? "text-rose-700" : "text-emerald-700")}>{money(m.profit_in_pocket)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="rounded-2xl border border-[#E6E0D4] bg-white p-4 flex items-center justify-between text-sm">
            <span className="text-[#7A7A7A] font-semibold">Valeur du stock restant (lots non vendus)</span>
            <span className="font-bold text-[#111111]">{money(stockValue)}</span>
          </div>

          <div className="rounded-3xl border border-[#E6E0D4] bg-white p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-[#111111]">Trace des coûts par commande</h2>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher une commande ou un produit…"
                className="w-full sm:w-80 rounded-xl border border-[#E6E0D4] bg-white px-3 py-2 text-sm"
              />
            </div>
            {shown.length === 0 ? (
              <p className="text-sm text-[#7A7A7A]">Aucune vente à afficher.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[720px]">
                  <thead>
                    <tr className="text-xs font-bold text-[#7A7A7A] border-b border-[#E6E0D4] text-right">
                      <th className="px-3 py-2 text-left">Commande</th>
                      <th className="px-3 py-2 text-left">Produit</th>
                      <th className="px-3 py-2 text-left">Livrée le</th>
                      <th className="px-3 py-2">Quantité</th>
                      <th className="px-3 py-2">Coût unitaire</th>
                      <th className="px-3 py-2">Coût</th>
                      <th className="px-3 py-2 text-left">Origine du coût</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((a, i) => (
                      <tr key={`${a.order_number}-${i}`} className="border-b border-[#E6E0D4] last:border-b-0 text-right text-[#111111]">
                        <td className="px-3 py-2 text-left font-mono text-xs">{a.order_number}</td>
                        <td className="px-3 py-2 text-left max-w-[260px] truncate">{a.product}</td>
                        <td className="px-3 py-2 text-left">{a.delivered_on}</td>
                        <td className="px-3 py-2">{a.quantity}</td>
                        <td className="px-3 py-2">{money(a.unit_cost)}</td>
                        <td className="px-3 py-2 font-bold">{money(a.cost)}</td>
                        <td className="px-3 py-2 text-left text-xs text-[#7A7A7A]">
                          {a.source === "lot FIFO" ? `Lot du ${a.lot_date}` : "Coût de la ligne de commande"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
