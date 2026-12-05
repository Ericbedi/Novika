"use client";

import React, { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/app/page-header";
import { Money } from "@/components/app/money";
import { brandConfig } from "@/config/brand";

interface BillingClientProps {
  storeSlug: string;
}

interface ApiOrder {
  status?: string;
  totalAmount?: number;
  currency?: string;
  createdAt?: string;
  updatedAt?: string;
}

const MONTHS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];

export function BillingClient({ storeSlug }: BillingClientProps) {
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

  const now = new Date();
  const monthLabel = `${MONTHS[now.getMonth()]} ${now.getFullYear()}`;

  const figures = useMemo(() => {
    if (!orders) return null;
    const inMonth = (iso?: string) => {
      if (!iso) return false;
      const d = new Date(iso);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    };
    const received = orders.filter((o) => inMonth(o.createdAt));
    const delivered = orders.filter((o) => o.status === "delivered" && inMonth(o.updatedAt || o.createdAt));
    const currency = orders.find((o) => o.currency)?.currency || "XOF";
    const deliveredValue = delivered.reduce((s, o) => s + (o.totalAmount || 0), 0);
    return { received: received.length, delivered: delivered.length, deliveredValue, currency };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orders]);

  return (
    <div className="mx-auto max-w-3xl space-y-10 pb-20">
      <PageHeader
        title="Facturation"
        description="Vous êtes facturé sur les commandes livrées. Une commande rejetée, injoignable ou annulée ne coûte rien."
      />

      <section aria-labelledby="usage-title" className="space-y-4">
        <h2 id="usage-title" className="text-lg font-bold tracking-[-0.01em] text-[#0B0B0F]">
          Ce mois-ci, en {monthLabel}
        </h2>

        {failed && (
          <p className="rounded-xl border border-[var(--nv-line)] bg-white p-4 text-[15px] text-[#55555F]">
            Les chiffres n&apos;ont pas pu être chargés. Rechargez la page dans un instant.
          </p>
        )}

        {!failed && !figures && <p className="text-[15px] text-[#55555F]">Chargement…</p>}

        {figures && (
          <dl className="grid gap-px overflow-hidden rounded-xl border border-[var(--nv-line)] bg-[var(--nv-line)] sm:grid-cols-3">
            <div className="bg-white p-5">
              <dt className="text-sm text-[#55555F]">Commandes reçues</dt>
              <dd className="num mt-1 text-3xl font-bold text-[#0B0B0F]">{figures.received}</dd>
            </div>
            <div className="bg-white p-5">
              <dt className="text-sm text-[#55555F]">Commandes livrées</dt>
              <dd className="num mt-1 text-3xl font-bold text-[#0B0B0F]">{figures.delivered}</dd>
            </div>
            <div className="bg-white p-5">
              <dt className="text-sm text-[#55555F]">Valeur livrée</dt>
              <dd className="mt-1 text-3xl font-bold text-[#0B0B0F]">
                <Money value={figures.deliveredValue} currency={figures.currency} />
              </dd>
            </div>
          </dl>
        )}
      </section>

      <section aria-labelledby="plan-title" className="space-y-3 border-t border-[var(--nv-line)] pt-8">
        <h2 id="plan-title" className="text-lg font-bold tracking-[-0.01em] text-[#0B0B0F]">
          Votre formule et vos tarifs
        </h2>
        <p className="max-w-xl text-[15px] leading-relaxed text-[#55555F]">
          Les conditions de votre compte vous sont communiquées directement. Pour connaître le tarif appliqué, régler une facture ou changer de formule, écrivez-nous.
        </p>
        <a
          href={`mailto:${brandConfig.contact.contactEmail}`}
          className="inline-flex h-11 items-center rounded-xl bg-[#0B0B0F] px-5 text-[15px] font-semibold text-[#FAF8F5] transition-colors hover:bg-[#1F1F26] active:translate-y-px"
        >
          Écrire à {brandConfig.name}
        </a>
      </section>
    </div>
  );
}
