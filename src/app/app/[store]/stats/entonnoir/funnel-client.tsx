"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import { Filter, ArrowDown, Calendar, ShieldCheck, ShieldAlert, Sparkles } from "lucide-react";
import { useApp } from "@/components/layout/app-shell";
import { canViewFunnel, canManageFunnel } from "@/config/permissions";
import { cn } from "@/lib/utils";

interface FunnelClientProps {
  storeSlug: string;
}

export function FunnelClient({ storeSlug }: FunnelClientProps) {
  const { activeRole } = useApp();

  const canView = canViewFunnel(activeRole);
  const canManage = canManageFunnel(activeRole);
  const isManager = activeRole === "manager";

  // Filtres
  const [periodFilter, setPeriodFilter] = useState<"7d" | "30d" | "today">("7d");

  // Chiffres réels : visites enregistrées par la vitrine + commandes de la boutique
  const [real, setReal] = useState<{ visitors: number; product: number; checkout: number; orders: number; delivered: number } | null>(null);
  useEffect(() => {
    const days = periodFilter === "today" ? 1 : periodFilter === "30d" ? 30 : 7;
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const to = new Date();
    const from = new Date(to.getTime() - (days - 1) * 86400000);
    let off = false;
    fetch(`/api/dashboard?store=${encodeURIComponent(storeSlug)}&from=${iso(from)}&to=${iso(to)}`)
      .then((r) => r.json())
      .then((d) => {
        if (off || !d?.success || !d.current) return;
        const f = d.current.funnel || {};
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const sum = (k: string) => ((d.current.days as any[]) || []).reduce((t, x) => t + (Number(x[k]) || 0), 0);
        setReal({ visitors: Number(f.visitors) || 0, product: Number(f.product) || 0, checkout: Number(f.checkout) || 0, orders: sum("orders"), delivered: sum("delivered_count") });
      })
      .catch(() => {});
    return () => { off = true; };
  }, [storeSlug, periodFilter]);

  // Les étapes non mesurables (appareil, clic, formulaire commencé) ne sont pas inventées
  const funnelData = useMemo(() => {
    const visitors = real?.visitors ?? 0;
    const productView = real?.product ?? 0;
    const checkout = real?.checkout ?? 0;
    const orderSent = real?.orders ?? 0;
    const delivered = real?.delivered ?? 0;
    const pct = (n: number) => (visitors > 0 ? Math.round((n / visitors) * 100) : 0);
    const drop = (a: number, b: number) => (a > 0 ? Math.max(0, Math.round(((a - b) / a) * 100)) : 0);
    return [
      { id: "step_visitors", label: "1. Visiteurs uniques", count: visitors, percentOfTotal: 100, dropOffCount: Math.max(0, visitors - productView), dropOffPercent: drop(visitors, productView), hint: "Visiteurs distincts enregistrés sur la vitrine (sans cookie, sans adresse IP)." },
      { id: "step_product_view", label: "2. Fiche produit consultée", count: productView, percentOfTotal: pct(productView), dropOffCount: Math.max(0, productView - checkout), dropOffPercent: drop(productView, checkout), hint: "Visiteurs ayant ouvert au moins une fiche produit." },
      { id: "step_checkout", label: "3. Page de commande ouverte", count: checkout, percentOfTotal: pct(checkout), dropOffCount: Math.max(0, checkout - orderSent), dropOffPercent: drop(checkout, orderSent), hint: "Visiteurs arrivés sur le formulaire de commande." },
      { id: "step_order_sent", label: "4. Commande envoyée", count: orderSent, percentOfTotal: pct(orderSent), dropOffCount: Math.max(0, orderSent - delivered), dropOffPercent: drop(orderSent, delivered), hint: "Commandes enregistrées sur la période." },
      { id: "step_delivered", label: "5. Commande livrée", count: delivered, percentOfTotal: pct(delivered), dropOffCount: 0, dropOffPercent: 0, hint: "Commandes livrées sur la période." },
    ];
  }, [real]);

  // RLS : Closeuse, Livreur, Agence n'ont pas accès
  if (!canView) {
    return (
      <div className="space-y-6 max-w-4xl mx-auto py-12">
        <div className="rounded-3xl border border-rose-200 bg-rose-50/60 p-10 text-center shadow-2xs space-y-4">
          <div className="h-14 w-14 rounded-2xl bg-rose-100 border border-rose-200 flex items-center justify-center mx-auto text-rose-600">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-xl font-black text-rose-950">Accès Restreint (Permissions RLS)</h1>
            <p className="text-xs text-rose-800 max-w-md mx-auto mt-1 leading-relaxed">
              L'entonnoir de conversion et le suivi des abandons sont réservés aux administrateurs et managers de la boutique.
            </p>
          </div>
          <Link
            href={`/app/${storeSlug}/commandes`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B0B0F] text-white text-xs font-bold hover:bg-[#162B1C] transition-colors"
          >
            <span>Retour aux Commandes</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-24 max-w-[1200px] mx-auto">
      {/* En-tête avec fil d'Ariane */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-[#666660] mb-1">
            <Link href={`/app/${storeSlug}/stats`} className="hover:text-[#111111]">
              Statistiques
            </Link>
            <span>/</span>
            <span className="text-[#111111]">Entonnoir de Conversion</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-[#111111] flex items-center gap-2.5">
            <Filter className="h-6 w-6 text-[#C2410C]" />
            <span>Entonnoir de Conversion du Parcours Client</span>
          </h1>
          <p className="text-xs text-[#666660] mt-0.5">
            Identifiez précisément où vos visiteurs décrochent : de la première vue produit jusqu'à la confirmation téléphonique.
          </p>
        </div>

        {/* Badge de respect de la confidentialité */}
        <div className="flex items-center gap-2 p-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs">
          <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
          <span className="text-[11px] font-semibold">
            Visiteurs comptés sans cookie ni adresse IP
          </span>
        </div>
      </div>

      {/* Barre de Filtres */}
      <div className="p-3 rounded-2xl border border-black/[0.08] bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Période */}
          <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-xl border border-black/10">
            <Calendar className="h-3.5 w-3.5 text-[#666660]" />
            <select
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value as any)}
              className="bg-transparent font-bold text-[#111111] focus:outline-none cursor-pointer"
            >
              <option value="today">Aujourd'hui</option>
              <option value="7d">7 derniers jours</option>
              <option value="30d">30 derniers jours</option>
            </select>
          </div>
        </div>

        <p className="text-[11px] text-[#666660]">
          Visites sans cookie ni adresse IP, commandes réelles de la boutique.
        </p>
      </div>

      {/* ======================================================== */}
      {/* 1. VISUALISATION EN ENTONNOIR (ÉTAPES & DÉPERDITION)     */}
      {/* ======================================================== */}
      <div className="rounded-3xl border border-black/[0.08] bg-[#FAF8F5] p-5 sm:p-6 shadow-2xs space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-[#111111]">
            Progression des Visiteurs dans l'Entonnoir
          </h2>
          <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded-full">
            Taux de conversion global : {funnelData[0].count > 0 ? ((funnelData[3].count / funnelData[0].count) * 100).toFixed(1) : "0.0"} %
          </span>
        </div>

        {/* Étapes en barres d'entonnoir */}
        <div className="space-y-3.5" id="funnel-steps-container">
          {funnelData.map((step, idx) => (
            <div key={step.id} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#111111]">{step.label}</span>
                  <span className="text-[10px] text-[#888880] hidden sm:inline">
                    — {step.hint}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono">
                  <span className="font-black text-[#111111] text-sm">
                    {step.count.toLocaleString("fr-FR")}
                  </span>
                  <span className="text-[11px] font-bold text-[#666660] w-12 text-right">
                    {step.percentOfTotal} %
                  </span>
                </div>
              </div>

              {/* Barre de progression avec largeur proportionnelle */}
              <div className="w-full h-4 rounded-xl bg-black/[0.04] overflow-hidden flex items-center p-0.5">
                <div
                  className={cn(
                    "h-full rounded-lg transition-all duration-500",
                    idx === 4
                      ? "bg-emerald-600"
                      : idx === 3
                        ? "bg-[#0B0B0F]"
                        : "bg-[#666660]"
                  )}
                  style={{ width: `${Math.max(4, step.percentOfTotal)}%` }}
                />
              </div>

              {/* Déperdition vers l'étape suivante */}
              {step.dropOffCount > 0 && (
                <div className="pl-4 py-0.5 flex items-center gap-2 text-[10px] text-rose-700 font-medium">
                  <ArrowDown className="h-3 w-3 shrink-0" />
                  <span>
                    {idx === 3 ? "Non livrées" : "Perte de"} <strong>{step.dropOffCount.toLocaleString("fr-FR")} {idx >= 3 ? "commandes" : "visiteurs"}</strong> ({step.dropOffPercent} %)
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Phrase d'aide factuelle automatique (Cahier des charges Prompt 05-E) */}
        <div className="p-4 rounded-2xl bg-white border border-black/[0.08] flex items-start gap-3 shadow-2xs">
          <Sparkles className="h-5 w-5 text-[#C2410C] shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold text-[#111111]">
              Constat factuel d'optimisation :
            </p>
            <p className="text-[#666660] leading-relaxed">
              {funnelData[0].count > 0 ? "Des constats d'optimisation apparaîtront ici à partir de vos données réelles de parcours." : "Aucune donnée pour le moment : l'entonnoir se remplira dès que des visiteurs réels passeront par votre vitrine."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
