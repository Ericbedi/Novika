"use client";

import React, { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/app/page-header";
import { Money } from "@/components/app/money";
import { AFRICAN_COUNTRIES } from "@/lib/countries";

interface ApiOrder {
  country?: string;
  status?: string;
  totalAmount?: number;
  currency?: string;
}

interface Market {
  code: string;
  name: string;
  currency: string;
  received: number;
  delivered: number;
  lost: number;
  deliveredValue: number;
}

const LOST = new Set(["failed", "returned", "rejected", "cancelled", "duplicate"]);

export function MarketStatsClient({ storeSlug }: { storeSlug: string }) {
  const [orders, setOrders] = useState<ApiOrder[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch(`/api/orders?store=${encodeURIComponent(storeSlug)}`)
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        if (d?.success && Array.isArray(d.orders)) setOrders(d.orders);
        else setFailed(true);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [storeSlug]);

  const markets = useMemo<Market[]>(() => {
    const by = new Map<string, Market>();
    for (const o of orders || []) {
      const code = (o.country || "").toUpperCase() || "??";
      const c = AFRICAN_COUNTRIES[code];
      const m =
        by.get(code) ||
        ({ code, name: c?.name || "Pays non renseigné", currency: o.currency || c?.currencyCode || "XOF", received: 0, delivered: 0, lost: 0, deliveredValue: 0 } as Market);
      m.received += 1;
      if (o.status === "delivered") {
        m.delivered += 1;
        m.deliveredValue += o.totalAmount || 0;
      } else if (o.status && LOST.has(o.status)) {
        m.lost += 1;
      }
      by.set(code, m);
    }
    return [...by.values()].sort((a, b) => b.received - a.received);
  }, [orders]);

  return (
    <div className="mx-auto max-w-4xl space-y-8 pb-24">
      <PageHeader
        title="Marchés"
        description="Vos commandes réparties par pays : reçues, livrées, perdues, et l'argent réellement livré."
      />

      {failed && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-[15px] text-rose-900">
          Les chiffres n&apos;ont pas pu être chargés. Rechargez la page dans un instant.
        </p>
      )}
      {!failed && !orders && <p className="text-[15px] text-[#4A5A4F]">Chargement…</p>}

      {orders && markets.length === 0 && (
        <p className="rounded-xl border border-[var(--nv-line)] bg-white p-5 text-[15px] text-[#4A5A4F]">
          Aucune commande pour l&apos;instant. Les pays apparaissent dès la première commande.
        </p>
      )}

      {markets.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-[var(--nv-line)] bg-white">
          <table className="w-full min-w-[640px] text-left text-[15px]">
            <thead>
              <tr className="border-b border-[var(--nv-line)] text-sm text-[#4A5A4F]">
                <th scope="col" className="px-4 py-3 font-semibold">Pays</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">Reçues</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">Livrées</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">Perdues</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">Taux de livraison</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">Argent livré</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--nv-line)]">
              {markets.map((m) => (
                <tr key={m.code}>
                  <th scope="row" className="px-4 py-3 font-semibold text-[#10261A]">{m.name}</th>
                  <td className="num px-4 py-3 text-right">{m.received}</td>
                  <td className="num px-4 py-3 text-right">{m.delivered}</td>
                  <td className="num px-4 py-3 text-right">{m.lost}</td>
                  <td className="num px-4 py-3 text-right">{m.received ? Math.round((m.delivered / m.received) * 100) : 0} %</td>
                  <td className="px-4 py-3 text-right">
                    <Money value={m.deliveredValue} currency={m.currency} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="max-w-xl text-sm text-[#4A5A4F]">
        Les « perdues » sont les commandes échouées, retournées, rejetées, annulées ou en double. Les commandes encore en cours ne sont comptées que dans « Reçues ».
      </p>
    </div>
  );
}
