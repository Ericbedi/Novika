"use client";

import React from "react";
import type { OrderItem } from "@/server/data/types";

type Item = OrderItem & { productSlug?: string };

/** Bandeau « Fiche produit » pour le closer : uniquement le nom du produit commandé, un bandeau par article. */
export function OrderProductBrief({ items }: { storeSlug?: string; items: Item[] }) {
  return (
    <div className="space-y-3">
      {items.map((it, idx) => (
        <div key={it.id || idx} className="rounded-[20px] border border-black/[0.08] bg-white shadow-2xs px-4 py-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Fiche produit</p>
          <p className="text-sm font-black text-[#111111] break-words">{it.productName || "Produit commandé"}</p>
        </div>
      ))}
    </div>
  );
}
