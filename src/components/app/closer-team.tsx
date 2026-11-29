"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, MessageCircle, Phone } from "lucide-react";
import { mapApiOrder } from "@/lib/orders-api";
import { telLink, whatsappLink } from "@/lib/phone";
import type { Order } from "@/server/data/types";

interface Rider { id: string; name: string; phone: string; city: string | null; active: boolean }

const DONE = ["delivered", "failed", "returned", "rejected", "rejected_invalid_number", "cancelled", "lost_unreachable"];

/** Équipe vue par un closer : les livreurs actifs de la boutique, ceux qui travaillent déjà avec lui en premier. */
export function CloserTeamClient({ storeSlug }: { storeSlug: string }) {
  const base = `/app/${storeSlug}`;
  const [riders, setRiders] = useState<Rider[] | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch(`/api/riders?store=${encodeURIComponent(storeSlug)}`).then((r) => r.json()),
      fetch(`/api/orders?store=${encodeURIComponent(storeSlug)}`).then((r) => r.json()),
    ])
      .then(([r, o]) => {
        if (!alive) return;
        if (!r?.success) { setError(r?.error || "Impossible de charger les livreurs."); return; }
        setRiders(r.riders || []);
        if (o?.success && Array.isArray(o.orders)) setOrders(o.orders.map(mapApiOrder));
      })
      .catch(() => alive && setError("Connexion impossible."));
    return () => { alive = false; };
  }, [storeSlug]);

  const rows = useMemo(() => {
    const list = (riders || []).filter((r) => r.active).map((r) => {
      const mine = orders.filter((o) => o.assignedRider?.id === r.id);
      return {
        rider: r,
        total: mine.length,
        inProgress: mine.filter((o) => !DONE.includes(String(o.status))).length,
        delivered: mine.filter((o) => String(o.status) === "delivered").length,
      };
    });
    return {
      withMe: list.filter((x) => x.total > 0).sort((a, b) => b.total - a.total),
      others: list.filter((x) => x.total === 0),
    };
  }, [riders, orders]);

  const Card = ({ x }: { x: (typeof rows.withMe)[number] }) => (
    <li className="rounded-2xl border border-black/[0.08] bg-white p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-black text-[#111111] truncate">{x.rider.name}</p>
          <p className="text-xs text-[#666660] truncate">{x.rider.city || "Ville non précisée"}</p>
        </div>
        <span className="shrink-0 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">Disponible</span>
      </div>
      {x.total > 0 && (
        <p className="text-xs text-[#666660]">Avec vous : <b className="text-[#111111]">{x.total}</b> commande(s) · <b className="text-[#111111]">{x.inProgress}</b> en cours · <b className="text-[#111111]">{x.delivered}</b> livrée(s)</p>
      )}
      {/^[+\d\s().-]{6,}$/.test(x.rider.phone || "") && (
        <div className="flex gap-2">
          <a href={telLink(x.rider.phone)} className="h-10 px-3 rounded-xl border border-black/10 text-xs font-bold flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" /> Appeler</a>
          <a href={whatsappLink(x.rider.phone, `Bonjour ${x.rider.name}, c'est à propos d'une livraison.`)} target="_blank" rel="noopener noreferrer" className="h-10 px-3 rounded-xl border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center gap-1.5"><MessageCircle className="w-3.5 h-3.5" /> WhatsApp</a>
        </div>
      )}
    </li>
  );

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-16">
      <div className="flex items-center gap-3">
        <Link href={`${base}/commandes`} aria-label="Retour" className="h-10 w-10 rounded-xl border border-black/10 bg-white flex items-center justify-center shrink-0"><ArrowLeft className="w-4 h-4" /></Link>
        <div>
          <h1 className="text-lg font-black text-[#111111] leading-tight">Mon équipe</h1>
          <p className="text-xs text-[#666660]">Les livreurs disponibles pour vos commandes</p>
        </div>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs p-3">{error}</div>}
      {riders === null && !error && <p className="text-xs text-[#888880]">Chargement…</p>}

      {riders !== null && (
        <>
          <section className="space-y-2">
            <h2 className="text-sm font-black text-[#111111]">Livreurs qui travaillent avec vous ({rows.withMe.length})</h2>
            {rows.withMe.length === 0 ? <p className="text-xs text-[#888880] rounded-xl border border-dashed border-black/10 p-4 text-center">Aucun livreur ne vous a encore été affecté sur une commande.</p> : <ul className="space-y-2">{rows.withMe.map((x) => <Card key={x.rider.id} x={x} />)}</ul>}
          </section>
          <section className="space-y-2">
            <h2 className="text-sm font-black text-[#111111]">Autres livreurs disponibles ({rows.others.length})</h2>
            {rows.others.length === 0 ? <p className="text-xs text-[#888880] rounded-xl border border-dashed border-black/10 p-4 text-center">Aucun autre livreur actif.</p> : <ul className="space-y-2">{rows.others.map((x) => <Card key={x.rider.id} x={x} />)}</ul>}
          </section>
        </>
      )}
    </div>
  );
}
