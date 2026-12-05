"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Product, QuantityOffer } from "@/server/data/types";
import { formatFcfa } from "@/lib/money";
import { cn } from "@/lib/utils";
import { getShopProducts, getShopProductsRaw, saveShopProductsList } from "@/lib/products-store";

interface OffresGroupeesClientProps {
  storeSlug: string;
}

function sortOffers(list: QuantityOffer[]): QuantityOffer[] {
  return [...list].sort((a, b) => (a.quantity || 0) - (b.quantity || 0));
}

/** Page dédiée aux formules de quantité (packs COD) : un produit à la fois, comme dans l'écran de référence. */
export function OffresGroupeesClient({ storeSlug }: OffresGroupeesClientProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftShow, setDraftShow] = useState(false);
  const [draftOffers, setDraftOffers] = useState<QuantityOffer[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    const list = getShopProducts(storeSlug);
    setProducts(list);
    if (list.length > 0) {
      const first = list[0];
      setSelectedId(first.id);
      setDraftShow(Boolean(first.showQuantityOffers));
      setDraftOffers(sortOffers(first.quantityOffers || []));
    }
  }, [storeSlug]);

  const selected = useMemo(() => products.find((p) => p.id === selectedId) || null, [products, selectedId]);
  const salePrice = Number(selected?.salePrice) || 0;

  const pickProduct = (p: Product) => {
    if (isDirty && !window.confirm("Des modifications ne sont pas enregistrées. Changer de produit ?")) return;
    setSelectedId(p.id);
    setDraftShow(Boolean(p.showQuantityOffers));
    setDraftOffers(sortOffers(p.quantityOffers || []));
    setIsDirty(false);
    setMessage(null);
  };

  const updateOffer = (idx: number, patch: Partial<QuantityOffer>) => {
    setDraftOffers((prev) => prev.map((o, i) => (i === idx ? { ...o, ...patch } : o)));
    setIsDirty(true);
  };

  const addOffer = () => {
    const nextQty = (draftOffers.reduce((max, o) => Math.max(max, o.quantity || 0), 0) || 1) + 1;
    const unit = salePrice;
    setDraftOffers((prev) =>
      sortOffers([
        ...prev,
        {
          id: `offer_${Date.now()}`,
          quantity: nextQty,
          unitPrice: unit,
          totalPrice: unit * nextQty,
          isDefault: prev.length === 0,
        },
      ])
    );
    setIsDirty(true);
  };

  const save = async () => {
    if (!selected) return;
    const sorted = sortOffers(draftOffers);
    if (draftShow && sorted.some((o) => !(o.quantity >= 1))) {
      setMessage({ type: "error", text: "Chaque formule doit avoir une quantité d'au moins 1." });
      return;
    }
    const updated: Product = { ...selected, showQuantityOffers: draftShow, quantityOffers: sorted };
    const all = getShopProductsRaw(storeSlug);
    saveShopProductsList(
      storeSlug,
      all.map((p) => (p.id === updated.id ? updated : p))
    );
    setProducts(getShopProducts(storeSlug));
    setIsDirty(false);
    setSaving(true);
    setMessage(null);

    if (updated.productStatus === "active" && (updated as { published_to_storefront?: boolean }).published_to_storefront !== false) {
      try {
        const res = await fetch("/api/products/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ storeSlug, products: [updated] }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          setMessage({ type: "error", text: data.error || "Enregistré ici, mais la publication sur la vitrine a échoué." });
        } else {
          setMessage({ type: "ok", text: "Offres enregistrées et publiées sur la vitrine." });
        }
      } catch {
        setMessage({ type: "error", text: "Connexion impossible : offres enregistrées ici, publication à refaire." });
      }
    } else {
      setMessage({ type: "ok", text: "Offres enregistrées." });
    }
    setSaving(false);
  };

  return (
    <div className="space-y-6 pb-24">
      <div>
        <h1 className="text-2xl font-bold text-[#111111]">Offres groupées</h1>
        <p className="text-sm text-[#7A7A7A] mt-1">
          Packs de quantité proposés aux clients sur la vitrine. Choisissez un produit, puis gérez ses formules.
        </p>
      </div>

      {products.length === 0 ? (
        <div className="rounded-3xl border border-[#E6E0D4] bg-white p-8 text-sm text-[#7A7A7A]">
          Aucun produit pour le moment. Ajoutez un produit pour lui créer des offres groupées.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] gap-6">
          <aside className="rounded-3xl border border-[#E6E0D4] bg-white p-3 space-y-1 h-fit">
            {products.map((p) => {
              const count = (p.quantityOffers || []).length;
              const active = p.id === selectedId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => pickProduct(p)}
                  className={cn(
                    "w-full text-left px-3 py-2.5 rounded-2xl border transition-colors",
                    active ? "border-[#1F3A26] bg-[#FAF8F5]" : "border-transparent hover:bg-[#FAF8F5]"
                  )}
                >
                  <span className="block text-sm font-bold text-[#111111] truncate">{p.name}</span>
                  <span className="block text-xs text-[#7A7A7A]">
                    {formatFcfa(Number(p.salePrice) || 0)} · {count} formule{count > 1 ? "s" : ""}
                    {p.showQuantityOffers ? " · affiché" : " · masqué"}
                  </span>
                </button>
              );
            })}
          </aside>

          {selected && (
            <section className="rounded-3xl border border-[#E6E0D4] bg-white p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#111111]">{selected.name}</h2>
                  <p className="text-xs text-[#7A7A7A]">Prix unitaire : {formatFcfa(salePrice)}</p>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draftShow}
                    onChange={(e) => {
                      setDraftShow(e.target.checked);
                      setIsDirty(true);
                    }}
                    className="rounded border-[#E6E0D4] h-4 w-4"
                  />
                  <span className="text-xs font-bold text-[#111111]">Afficher sur la vitrine</span>
                </label>
              </div>

              {!draftShow && (
                <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200/60 text-xs text-amber-900">
                  Formules masquées : la vitrine affiche le sélecteur simple de quantité. Cochez « Afficher sur la vitrine » pour activer ces offres.
                </div>
              )}

              <div className="space-y-3">
                {draftOffers.map((offer, idx) => {
                  const regularTotal = salePrice * (offer.quantity || 0);
                  const savings = regularTotal > offer.totalPrice ? regularTotal - offer.totalPrice : 0;
                  return (
                    <div
                      key={offer.id}
                      className={cn(
                        "p-3.5 rounded-2xl border bg-[#FAF8F5] space-y-3",
                        offer.isDefault ? "border-[#1F3A26] ring-1 ring-[#1F3A26]/30" : "border-[#E6E0D4]"
                      )}
                    >
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                        <div>
                          <span className="text-[10px] text-[#7A7A7A] block font-bold">Quantité</span>
                          <input
                            type="number"
                            min="1"
                            value={offer.quantity}
                            onChange={(e) => updateOffer(idx, { quantity: Number(e.target.value) })}
                            className="w-full px-2 py-1.5 text-xs font-bold rounded-lg border border-[#E6E0D4] bg-white"
                          />
                        </div>
                        <div>
                          <span className="text-[10px] text-[#7A7A7A] block font-bold">Prix total du pack</span>
                          <input
                            type="number"
                            step="1"
                            value={offer.totalPrice}
                            onChange={(e) => updateOffer(idx, { totalPrice: Number(e.target.value) })}
                            className="w-full px-2 py-1.5 text-xs font-bold rounded-lg border border-[#E6E0D4] bg-white text-emerald-700"
                          />
                        </div>
                        <div className="col-span-2">
                          <span className="text-[10px] text-[#7A7A7A] block font-bold">Badge promotionnel</span>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={offer.badgeText || ""}
                              onChange={(e) => updateOffer(idx, { badgeText: e.target.value })}
                              placeholder="Ex : Le plus populaire"
                              className="flex-1 min-w-0 px-2 py-1.5 text-xs rounded-lg border border-[#E6E0D4] bg-white"
                            />
                            <input
                              type="color"
                              value={offer.badgeColor || "#C2410C"}
                              onChange={(e) => updateOffer(idx, { badgeColor: e.target.value })}
                              className="h-7 w-8 rounded-md border border-[#E6E0D4] bg-white p-0.5 cursor-pointer"
                              title="Couleur du badge"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                        <div className="sm:col-span-2">
                          <span className="text-[10px] text-[#7A7A7A] block font-bold">Texte sous la formule</span>
                          <input
                            type="text"
                            value={offer.savingsText || ""}
                            onChange={(e) => updateOffer(idx, { savingsText: e.target.value })}
                            placeholder={savings > 0 ? `Économisez ${formatFcfa(savings)}` : "Ex : Livraison offerte"}
                            className="w-full px-2 py-1.5 text-xs rounded-lg border border-[#E6E0D4] bg-white"
                          />
                        </div>
                        <label className="flex items-center gap-2 text-xs font-bold text-[#111111] cursor-pointer select-none">
                          <input
                            type="radio"
                            name="preselected-offer"
                            checked={Boolean(offer.isDefault)}
                            onChange={() => {
                              setDraftOffers((prev) => prev.map((o, i) => ({ ...o, isDefault: i === idx })));
                              setIsDirty(true);
                            }}
                            className="h-4 w-4 accent-[#1F3A26] cursor-pointer"
                          />
                          Présélectionnée
                        </label>
                        <div className="flex items-center justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              setDraftOffers((prev) => prev.filter((_, i) => i !== idx));
                              setIsDirty(true);
                            }}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                            title="Supprimer cette offre"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
                {draftOffers.length === 0 && (
                  <p className="text-sm text-[#7A7A7A]">Aucune formule. Ajoutez-en une pour ce produit.</p>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={addOffer}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[#E6E0D4] bg-white text-xs font-bold text-[#111111] hover:bg-[#FAF8F5]"
                >
                  <Plus className="w-3.5 h-3.5" /> Ajouter une offre
                </button>
                <div className="flex items-center gap-3">
                  {message && (
                    <span className={cn("text-xs font-bold", message.type === "ok" ? "text-emerald-700" : "text-rose-600")}>
                      {message.text}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={save}
                    disabled={saving || !isDirty}
                    className="px-4 py-2 rounded-xl bg-[#1F3A26] text-white text-xs font-bold disabled:opacity-40"
                  >
                    {saving ? "Enregistrement…" : "Enregistrer"}
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
