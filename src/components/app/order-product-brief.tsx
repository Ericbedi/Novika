"use client";

import React, { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { ProductDescription } from "@/components/products/product-description";
import { formatFcfa } from "@/lib/money";
import type { OrderItem } from "@/server/data/types";

interface Brief {
  title: string;
  price: number;
  image: string | null;
  images: string[];
  description: string;
  variants: { name: string; price?: number }[];
}

type Item = OrderItem & { productSlug?: string };

/** Fiche produit à destination du closer : visuel, prix, variantes, avantages et description du produit commandé. */
export function OrderProductBrief({ storeSlug, items }: { storeSlug: string; items: Item[] }) {
  return (
    <div className="space-y-4">
      {items.map((it, idx) => (
        <BriefCard key={it.id || idx} storeSlug={storeSlug} item={it} defaultOpen={false} />
      ))}
    </div>
  );
}

function BriefCard({ storeSlug, item, defaultOpen }: { storeSlug: string; item: Item; defaultOpen: boolean }) {
  const [brief, setBrief] = useState<Brief | null | undefined>(undefined);
  const [open, setOpen] = useState(defaultOpen);
  const [img, setImg] = useState(0);

  useEffect(() => {
    // Bandeau replié : la fiche n'est chargée qu'à l'ouverture (page de commande plus rapide).
    if (!open) return;
    let alive = true;
    const q = new URLSearchParams({ store: storeSlug, ref: item.productId || "", slug: item.productSlug || "", title: item.productName || "" });
    fetch(`/api/orders/product-info?${q}`)
      .then((r) => r.json())
      .then((d) => alive && setBrief(d?.success ? d.product : null))
      .catch(() => alive && setBrief(null));
    return () => { alive = false; };
  }, [open, storeSlug, item.productId, item.productSlug, item.productName]);

  return (
    <div className="rounded-[20px] border border-black/[0.08] bg-white shadow-2xs overflow-hidden">
      <button type="button" onClick={() => setOpen((v) => !v)} className="w-full flex items-center justify-between gap-3 p-4 text-left cursor-pointer">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Fiche produit</p>
          <p className="text-sm font-black text-[#111111] truncate">{brief?.title || item.productName || "Produit commandé"}</p>
        </div>
        <ChevronDown className={`w-4 h-4 shrink-0 text-[#666660] transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-4 border-t border-black/[0.06] pt-4">
          {brief === undefined && <p className="text-xs text-[#888880]">Chargement de la fiche…</p>}
          {brief === null && <p className="text-xs text-[#888880]">La fiche détaillée de ce produit n&apos;est pas disponible. Produit commandé : {item.productName || "—"}.</p>}
          {brief && (
            <>
              {brief.images.length > 0 && (
                <div className="space-y-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={brief.images[img] || brief.images[0]} alt={brief.title} className="w-full max-h-72 object-contain rounded-xl bg-[#FAF8F5]" />
                  {brief.images.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto">
                      {brief.images.map((u, i) => (
                        <button key={u} type="button" onClick={() => setImg(i)} className={`h-12 w-12 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${i === img ? "border-[#1F3A26]" : "border-transparent"}`}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={u} alt="" className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-base font-black text-[#111111]">{formatFcfa(brief.price)}</span>
              </div>
              {brief.variants.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold text-[#666660] mb-1.5">Variantes disponibles</p>
                  <div className="flex flex-wrap gap-1.5">
                    {brief.variants.map((v) => <span key={v.name} className="px-2.5 py-1 rounded-full border border-black/10 text-[11px] font-semibold">{v.name}</span>)}
                  </div>
                </div>
              )}
              <div>
                <p className="text-[11px] font-bold text-[#666660] mb-1.5">Avantages et description à présenter au client</p>
                <ProductDescription html={brief.description} productTitle={brief.title} isStorefront={false} className="text-sm" />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
