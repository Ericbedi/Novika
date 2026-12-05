"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Product } from "@/server/data/types";
import { getShopProducts } from "@/lib/products-store";
import { groupsFromProducts } from "@/lib/quantity-offer-groups";
import { cn } from "@/lib/utils";

interface OffresListClientProps {
  storeSlug: string;
}

type Filter = "tous" | "quantite";

/** Écran « Offres et upsells » : la liste des offres de quantité de la boutique, et le bouton de création. */
export function OffresListClient({ storeSlug }: OffresListClientProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [filter, setFilter] = useState<Filter>("tous");

  useEffect(() => {
    setProducts(getShopProducts(storeSlug));
  }, [storeSlug]);

  const groups = useMemo(() => groupsFromProducts(products), [products]);
  const rows = filter === "quantite" ? groups : groups;

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#111111]">Offres et upsells</h1>
          <p className="text-sm text-[#7A7A7A] mt-1">Formules de quantité proposées aux clients sur la vitrine.</p>
        </div>
        <Link
          href={`/app/${storeSlug}/boutique-en-ligne/formulaire/offres/new`}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1F3A26] text-white text-xs font-bold"
        >
          <Plus className="w-3.5 h-3.5" /> Créer une offre
        </Link>
      </div>

      <div className="flex flex-wrap gap-2">
        {([
          ["tous", `Tous (${groups.length})`],
          ["quantite", `Offres de quantité (${groups.length})`],
        ] as [Filter, string][]).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={cn(
              "px-3 py-1.5 rounded-full border text-xs font-bold",
              filter === key ? "border-[#1F3A26] bg-[#1F3A26] text-white" : "border-[#E6E0D4] bg-white text-[#111111]"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="rounded-3xl border border-[#E6E0D4] bg-white p-8 text-sm text-[#7A7A7A]">
          Aucune offre pour le moment. Cliquez sur « Créer une offre » pour en ajouter une.
        </div>
      ) : (
        <div className="rounded-3xl border border-[#E6E0D4] bg-white overflow-hidden">
          <div className="hidden sm:grid grid-cols-[minmax(0,2fr)_120px_120px_120px] gap-3 px-5 py-3 text-xs font-bold text-[#7A7A7A] border-b border-[#E6E0D4]">
            <span>Nom</span>
            <span>Produits</span>
            <span>Formules</span>
            <span>Statut</span>
          </div>
          {rows.map(({ group, productIds }) => (
            <Link
              key={group.id}
              href={`/app/${storeSlug}/boutique-en-ligne/formulaire/offres/${group.id}`}
              className="grid grid-cols-1 sm:grid-cols-[minmax(0,2fr)_120px_120px_120px] gap-2 sm:gap-3 px-5 py-4 border-b border-[#E6E0D4] last:border-b-0 hover:bg-[#FAF8F5]"
            >
              <span className="text-sm font-bold text-[#111111] truncate">{group.name || "Sans nom"}</span>
              <span className="text-sm text-[#111111]">{productIds.length}</span>
              <span className="text-sm text-[#111111]">{group.offers.length}</span>
              <span>
                <span
                  className={cn(
                    "inline-block px-2 py-0.5 rounded-full text-xs font-bold",
                    group.active ? "bg-emerald-100 text-emerald-800" : "bg-[#F1EEE8] text-[#7A7A7A]"
                  )}
                >
                  {group.active ? "Actif" : "Inactif"}
                </span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
