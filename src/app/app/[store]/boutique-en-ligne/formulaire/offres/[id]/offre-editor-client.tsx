"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, Plus, Search, Trash2 } from "lucide-react";
import { Product, QuantityOfferDraft } from "@/server/data/types";

import { cn } from "@/lib/utils";
import { getShopProducts, getShopProductsRaw, saveShopProductsList } from "@/lib/products-store";
import { packTotal, toStorefrontOffers } from "@/lib/quantity-offer-groups";
import { useMoney } from "@/lib/store-currency";

interface OffreEditorClientProps {
  storeSlug: string;
  groupId: string;
}

const TAG_COLOR_DEFAULT = "#3F7D5A";

function newOffer(quantity: number, isFirst: boolean): QuantityOfferDraft {
  return {
    id: `off_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    quantity,
    title: quantity === 1 ? "1 unité" : `${quantity} unités`,
    discountType: "none",
    discountValue: 0,
    tag: "Économisez 0%",
    tagColor: TAG_COLOR_DEFAULT,
    label: "",
    isDefault: isFirst,
  };
}

/** Éditeur d'une offre de quantité : nom, produits, formules (remise, titre, tag, libellé) et aperçu en direct. */
export function OffreEditorClient({ storeSlug, groupId }: OffreEditorClientProps) {
  const money = useMoney();
  const router = useRouter();
  const isNew = groupId === "new";
  const [loaded, setLoaded] = useState(false);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [name, setName] = useState("");
  const [active, setActive] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [offers, setOffers] = useState<QuantityOfferDraft[]>([]);
  const [openOffers, setOpenOffers] = useState<Record<string, boolean>>({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    const list = getShopProducts(storeSlug);
    setAllProducts(list);
    if (!isNew) {
      const members = list.filter((p) => p.quantityOfferGroup?.id === groupId);
      const g = members[0]?.quantityOfferGroup;
      if (g) {
        setName(g.name);
        setActive(g.active);
        setOffers(g.offers);
        setSelectedIds(members.map((p) => p.id));
      }
    } else {
      setOffers([newOffer(1, true), newOffer(2, false), newOffer(3, false)]);
    }
    setLoaded(true);
  }, [storeSlug, groupId, isNew]);

  const selectedProducts = useMemo(
    () => allProducts.filter((p) => selectedIds.includes(p.id)),
    [allProducts, selectedIds]
  );
  const previewProduct = selectedProducts.find((p) => p.id === previewId) || selectedProducts[0] || null;
  const previewPrice = Number(previewProduct?.salePrice) || 0;

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allProducts.filter((p) => !q || p.name.toLowerCase().includes(q));
  }, [allProducts, search]);

  const touch = () => setIsDirty(true);

  const updateOffer = (id: string, patch: Partial<QuantityOfferDraft>) => {
    setOffers((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
    touch();
  };

  const toggleProduct = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    touch();
  };

  const addOffer = () => {
    const nextQty = offers.reduce((m, o) => Math.max(m, o.quantity || 0), 0) + 1;
    const o = newOffer(nextQty, offers.length === 0);
    setOffers((prev) => [...prev, o]);
    setOpenOffers((prev) => ({ ...prev, [o.id]: true }));
    touch();
  };

  const removeOffer = (id: string) => {
    setOffers((prev) => prev.filter((o) => o.id !== id));
    touch();
  };

  const setDefault = (id: string) => {
    setOffers((prev) => prev.map((o) => ({ ...o, isDefault: o.id === id })));
    touch();
  };

  /** Remise appliquée : libellé et tag se règlent automatiquement selon le type de remise. */
  const discountLabel = (o: QuantityOfferDraft) => {
    if (o.discountType === "percent") return `-${o.discountValue}%`;
    if (o.discountType === "fixed") return `-${money(o.discountValue)}`;
    return "Sans remise";
  };

  const save = async () => {
    if (!name.trim()) {
      setMessage({ type: "error", text: "Donnez un nom à l'offre." });
      return;
    }
    if (offers.length === 0) {
      setMessage({ type: "error", text: "Ajoutez au moins une offre." });
      return;
    }
    if (offers.some((o) => !(o.quantity >= 1))) {
      setMessage({ type: "error", text: "Chaque offre doit avoir une quantité d'au moins 1." });
      return;
    }
    const id = isNew ? `qog_${Date.now()}` : groupId;
    const group = {
      id,
      name: name.trim().slice(0, 60),
      active,
      offers: [...offers].sort((a, b) => a.quantity - b.quantity),
    };
    const raw = getShopProductsRaw(storeSlug);
    const chosen = new Set(selectedIds);
    const changed: Product[] = [];
    const next = raw.map((p) => {
      const inGroup = p.quantityOfferGroup?.id === id;
      if (chosen.has(p.id)) {
        const updated: Product = {
          ...p,
          quantityOfferGroup: group,
          showQuantityOffers: group.active,
          quantityOffers: toStorefrontOffers(Number(p.salePrice) || 0, group.offers),
        };
        changed.push(updated);
        return updated;
      }
      if (inGroup) {
        const updated: Product = { ...p, quantityOfferGroup: undefined, showQuantityOffers: false, quantityOffers: [] };
        changed.push(updated);
        return updated;
      }
      return p;
    });
    saveShopProductsList(storeSlug, next);
    setAllProducts(getShopProducts(storeSlug));
    setIsDirty(false);

    const toPublish = changed.filter(
      (p) => p.productStatus === "active" && (p as { published_to_storefront?: boolean }).published_to_storefront !== false
    );
    if (toPublish.length === 0) {
      setMessage({ type: "ok", text: "Offre enregistrée." });
      if (isNew) router.replace(`/app/${storeSlug}/boutique-en-ligne/formulaire/offres/${id}`);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/products/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeSlug, products: toPublish }),
      });
      const data = await res.json().catch(() => ({}));
      setMessage(
        !res.ok || !data.success
          ? { type: "error", text: data.error || "Enregistrée ici, mais la publication sur la vitrine a échoué." }
          : { type: "ok", text: "Offre enregistrée et publiée sur la vitrine." }
      );
    } catch {
      setMessage({ type: "error", text: "Connexion impossible : offre enregistrée ici, publication à refaire." });
    }
    setSaving(false);
    if (isNew) router.replace(`/app/${storeSlug}/boutique-en-ligne/formulaire/offres/${id}`);
  };

  if (!loaded) return <div className="p-8 text-sm text-[#7A7A7A]">Chargement…</div>;

  return (
    <div className="space-y-6 pb-28">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href={`/app/${storeSlug}/boutique-en-ligne/formulaire/offres`} className="text-xs font-bold text-[#7A7A7A] hover:text-[#111111]">
            ← Offres et upsells
          </Link>
          <h1 className="text-xl font-bold text-[#111111]">{name || "Nouvelle offre"}</h1>
        </div>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => {
              setActive(e.target.checked);
              touch();
            }}
            className="h-4 w-4 rounded border-[#E6E0D4]"
          />
          <span className="text-xs font-bold text-[#111111]">Actif</span>
        </label>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)] gap-6">
        <div className="space-y-6">
          {/* 1. Nom interne */}
          <section className="rounded-3xl border border-[#E6E0D4] bg-white p-5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#111111]">Nom</span>
              <span className="text-[10px] text-[#7A7A7A]">{name.length}/60</span>
            </div>
            <input
              type="text"
              maxLength={60}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                touch();
              }}
              placeholder="Ex : Pack 2 et 3 unités"
              className="w-full px-3 py-2 text-sm rounded-xl border border-[#E6E0D4] bg-white"
            />
          </section>

          {/* 2. Produits */}
          <section className="rounded-3xl border border-[#E6E0D4] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-[#111111]">Produits</span>
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="px-3 py-1.5 rounded-xl border border-[#E6E0D4] bg-white text-xs font-bold text-[#111111] hover:bg-[#FAF8F5]"
              >
                Sélectionner des produits
              </button>
            </div>
            {selectedProducts.length === 0 ? (
              <p className="text-xs text-[#B45309]">Sélectionnez au moins un produit pour que cette offre apparaisse sur la vitrine.</p>
            ) : (
              <ul className="space-y-1.5">
                {selectedProducts.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-[#FAF8F5] text-sm">
                    <span className="truncate font-bold text-[#111111]">{p.name}</span>
                    <span className="flex items-center gap-3 shrink-0">
                      <span className="text-xs text-[#7A7A7A]">{money(Number(p.salePrice) || 0)}</span>
                      <button type="button" onClick={() => toggleProduct(p.id)} className="text-xs font-bold text-rose-600">
                        Retirer
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 3. Offres */}
          <section className="rounded-3xl border border-[#E6E0D4] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#111111]">Offres</span>
              <button
                type="button"
                onClick={addOffer}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E6E0D4] bg-white text-xs font-bold text-[#111111] hover:bg-[#FAF8F5]"
              >
                <Plus className="w-3.5 h-3.5" /> Ajouter une offre
              </button>
            </div>

            {offers.map((o) => {
              const open = Boolean(openOffers[o.id]);
              return (
                <div
                  key={o.id}
                  className={cn(
                    "rounded-2xl border bg-[#FAF8F5]",
                    o.isDefault ? "border-[#0B0B0F] ring-1 ring-[#0B0B0F]/30" : "border-[#E6E0D4]"
                  )}
                >
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setOpenOffers((prev) => ({ ...prev, [o.id]: !open }))}
                      className="flex items-center gap-2 min-w-0 text-left"
                    >
                      {open ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
                      <span className="text-sm font-bold text-[#111111] truncate">{o.title || `${o.quantity} unités`}</span>
                      <span className="text-xs text-[#7A7A7A] shrink-0">Quantité : {o.quantity}</span>
                      <span className="text-xs font-bold text-emerald-700 shrink-0">{discountLabel(o)}</span>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      {o.isDefault && (
                        <span className="px-2 py-0.5 rounded-full bg-[#0B0B0F] text-white text-[10px] font-bold">Présélectionnée</span>
                      )}
                      <button type="button" onClick={() => removeOffer(o.id)} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50" title="Supprimer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {open && (
                    <div className="px-4 pb-4 space-y-4 border-t border-[#E6E0D4] pt-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="space-y-1">
                          <span className="text-[10px] font-bold text-[#7A7A7A] block">Quantité</span>
                          <input
                            type="number"
                            min={1}
                            value={o.quantity}
                            onChange={(e) => updateOffer(o.id, { quantity: Math.max(1, Math.round(Number(e.target.value) || 1)) })}
                            className="w-full px-3 py-2 text-sm rounded-xl border border-[#E6E0D4] bg-white"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[10px] font-bold text-[#7A7A7A] block">Type de remise</span>
                          <select
                            value={o.discountType}
                            onChange={(e) => updateOffer(o.id, { discountType: e.target.value as QuantityOfferDraft["discountType"] })}
                            className="w-full px-3 py-2 text-sm rounded-xl border border-[#E6E0D4] bg-white"
                          >
                            <option value="none">Aucune remise</option>
                            <option value="fixed">Montant fixe</option>
                            <option value="percent">Pourcentage</option>
                          </select>
                        </label>
                        <label className="space-y-1">
                          <span className="text-[10px] font-bold text-[#7A7A7A] block">
                            Valeur de la remise {o.discountType === "percent" ? "(%)" : o.discountType === "fixed" ? "(FCFA)" : ""}
                          </span>
                          <input
                            type="number"
                            min={0}
                            value={o.discountValue}
                            disabled={o.discountType === "none"}
                            onChange={(e) => updateOffer(o.id, { discountValue: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-full px-3 py-2 text-sm rounded-xl border border-[#E6E0D4] bg-white disabled:opacity-50"
                          />
                        </label>
                        <label className="flex items-center gap-2 self-end pb-2 text-xs font-bold text-[#111111] cursor-pointer">
                          <input
                            type="radio"
                            name="preselected-offer"
                            checked={Boolean(o.isDefault)}
                            onChange={() => setDefault(o.id)}
                            className="h-4 w-4 accent-[#0B0B0F]"
                          />
                          Présélectionner cette offre
                        </label>
                      </div>

                      <label className="block space-y-1">
                        <span className="text-[10px] font-bold text-[#7A7A7A] block">Titre (vu par les clients)</span>
                        <input
                          type="text"
                          value={o.title}
                          onChange={(e) => updateOffer(o.id, { title: e.target.value })}
                          className="w-full px-3 py-2 text-sm rounded-xl border border-[#E6E0D4] bg-white"
                        />
                      </label>

                      <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-3 items-end">
                        <label className="space-y-1">
                          <span className="text-[10px] font-bold text-[#7A7A7A] block">Tag (courte mise en avant)</span>
                          <input
                            type="text"
                            value={o.tag}
                            onChange={(e) => updateOffer(o.id, { tag: e.target.value })}
                            placeholder="Ex : Économisez 20 %"
                            className="w-full px-3 py-2 text-sm rounded-xl border border-[#E6E0D4] bg-white"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[10px] font-bold text-[#7A7A7A] block">Fond du tag</span>
                          <input
                            type="color"
                            value={o.tagColor || TAG_COLOR_DEFAULT}
                            onChange={(e) => updateOffer(o.id, { tagColor: e.target.value })}
                            className="h-10 w-12 rounded-lg border border-[#E6E0D4] bg-white p-1 cursor-pointer"
                          />
                        </label>
                      </div>

                      <label className="block space-y-1">
                        <span className="text-[10px] font-bold text-[#7A7A7A] block">Libellé au-dessus de l'offre</span>
                        <input
                          type="text"
                          value={o.label || ""}
                          onChange={(e) => updateOffer(o.id, { label: e.target.value })}
                          placeholder="Ex : Le plus populaire"
                          className="w-full px-3 py-2 text-sm rounded-xl border border-[#E6E0D4] bg-white"
                        />
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        </div>

        {/* Aperçu en direct */}
        <aside className="space-y-3 lg:sticky lg:top-6 h-fit">
          <span className="text-xs font-bold text-[#7A7A7A]">Aperçu en direct</span>
          {selectedProducts.length > 1 && (
            <select
              value={previewProduct?.id || ""}
              onChange={(e) => setPreviewId(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#E6E0D4] bg-white"
            >
              {selectedProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
          {!previewProduct ? (
            <div className="rounded-3xl border border-dashed border-[#E6E0D4] bg-white p-6 text-xs text-[#7A7A7A]">
              Sélectionnez un produit pour voir les prix.
            </div>
          ) : (
            <div className="rounded-3xl border border-[#E6E0D4] bg-white p-4 space-y-3">
              <p className="text-xs font-bold text-[#111111] text-center">Veuillez choisir votre formule</p>
              {[...offers]
                .sort((a, b) => a.quantity - b.quantity)
                .map((o) => {
                  const regular = previewPrice * o.quantity;
                  const total = packTotal(previewPrice, o);
                  return (
                    <div
                      key={o.id}
                      className={cn(
                        "relative rounded-2xl border p-3",
                        o.isDefault ? "border-[#0B0B0F] bg-[#FAF8F5]" : "border-[#E6E0D4]"
                      )}
                    >
                      {o.label && (
                        <span className="absolute -top-2 right-3 px-2 py-0.5 rounded-full bg-[#C2410C] text-white text-[10px] font-bold">
                          {o.label}
                        </span>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-sm font-bold text-[#111111]">
                          <input type="radio" readOnly checked={Boolean(o.isDefault)} className="accent-[#0B0B0F]" />
                          {o.title || `${o.quantity} unités`}
                        </span>
                        {o.tag && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white" style={{ background: o.tagColor || TAG_COLOR_DEFAULT }}>
                            {o.tag}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-right">
                        <span className="block text-sm font-bold text-emerald-700">{money(total)}</span>
                        {regular > total && <span className="block text-[11px] text-[#7A7A7A] line-through">{money(regular)}</span>}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </aside>
      </div>

      {/* Barre d'enregistrement */}
      <div className="fixed bottom-0 inset-x-0 z-30 border-t border-[#E6E0D4] bg-white/95 backdrop-blur">
        <div className="max-w-[1200px] mx-auto px-5 py-3 flex items-center justify-between gap-3">
          <span className="text-xs text-[#7A7A7A]">{isDirty ? "Modifications non enregistrées" : ""}</span>
          <div className="flex items-center gap-3">
            {message && (
              <span className={cn("text-xs font-bold", message.type === "ok" ? "text-emerald-700" : "text-rose-600")}>{message.text}</span>
            )}
            <button
              type="button"
              onClick={() => {
                if (isDirty && !window.confirm("Annuler les modifications non enregistrées ?")) return;
                router.push(`/app/${storeSlug}/boutique-en-ligne/formulaire/offres`);
              }}
              className="px-4 py-2 rounded-xl border border-[#E6E0D4] text-xs font-bold text-[#111111]"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={save}
              disabled={saving || (!isDirty && !isNew)}
              className="px-4 py-2 rounded-xl bg-[#0B0B0F] text-white text-xs font-bold disabled:opacity-40"
            >
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </div>
      </div>

      {/* Sélecteur de produits */}
      {pickerOpen && (
        <div className="fixed inset-0 z-40 bg-black/40 flex items-center justify-center p-4" onClick={() => setPickerOpen(false)}>
          <div className="w-full max-w-lg rounded-3xl bg-white p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#111111]">Sélectionner des produits</h2>
              <button type="button" onClick={() => setPickerOpen(false)} className="text-xs font-bold text-[#7A7A7A]">
                Fermer
              </button>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#7A7A7A]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher produits"
                className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-[#E6E0D4] bg-white"
              />
            </div>
            <ul className="max-h-80 overflow-y-auto space-y-1">
              {filteredProducts.map((p) => (
                <li key={p.id}>
                  <label className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-[#FAF8F5] cursor-pointer">
                    <input type="checkbox" checked={selectedIds.includes(p.id)} onChange={() => toggleProduct(p.id)} className="h-4 w-4" />
                    <span className="flex-1 text-sm text-[#111111] truncate">{p.name}</span>
                    <span className="text-xs text-[#7A7A7A]">{money(Number(p.salePrice) || 0)}</span>
                  </label>
                </li>
              ))}
              {filteredProducts.length === 0 && <li className="text-xs text-[#7A7A7A] px-2 py-3">Aucun produit trouvé.</li>}
            </ul>
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#7A7A7A]">{selectedIds.length} produit(s) sélectionné(s)</span>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#0B0B0F] text-white text-xs font-bold"
              >
                Terminé
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
