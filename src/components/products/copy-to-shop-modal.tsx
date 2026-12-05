"use client";

import React, { useEffect, useState } from "react";
import { X, Store, Check } from "lucide-react";

interface ShopOption {
  slug: string;
  name: string;
}

interface Props {
  storeSlug: string;
  productIds: string[];
  productLabel: string;
  onClose: () => void;
  onDone: (message: string) => void;
}

/** Copie des produits choisis vers une autre boutique du même compte (fiche complète, publiée directement). */
export function CopyToShopModal({ storeSlug, productIds, productLabel, onClose, onDone }: Props) {
  const [shops, setShops] = useState<ShopOption[] | null>(null);
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    fetch("/api/team/stores", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        const list: ShopOption[] = Array.isArray(d?.stores) ? d.stores : [];
        setShops(list.filter((s) => s.slug !== storeSlug));
      })
      .catch(() => alive && setShops([]));
    return () => {
      alive = false;
    };
  }, [storeSlug]);

  const submit = async () => {
    if (!target || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/products/copy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromStore: storeSlug, toStore: target, productIds }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d?.success) {
        setError(d?.error || "La copie a échoué. Réessayez.");
        setBusy(false);
        return;
      }
      const n = Array.isArray(d.copied) ? d.copied.length : productIds.length;
      const name = shops?.find((s) => s.slug === target)?.name || target;
      onDone(`${n} produit(s) copié(s) vers « ${name} » et publié(s) sur sa vitrine.`);
    } catch {
      setError("La copie a échoué. Vérifiez votre connexion.");
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4" onClick={onClose}>
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-black text-[#111111]">Copier vers une autre boutique</h2>
            <p className="mt-0.5 text-xs text-[#666660] truncate">{productLabel}</p>
          </div>
          <button type="button" onClick={onClose} className="p-2 -m-2 rounded-lg text-[#666660] hover:bg-[#F3EFE6]" aria-label="Fermer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-3 text-xs text-[#666660]">
          La fiche est copiée en entier (photos, description, variantes, offres) et publiée directement. Le stock n&apos;est pas copié : chaque boutique garde le sien.
        </p>

        <div className="mt-4 space-y-2 max-h-64 overflow-y-auto">
          {shops === null && <p className="text-xs text-[#888880]">Chargement de vos boutiques…</p>}
          {shops !== null && shops.length === 0 && (
            <p className="text-xs text-[#888880]">Vous n&apos;avez pas d&apos;autre boutique. Créez-en une depuis la liste des boutiques pour y copier vos produits.</p>
          )}
          {shops?.map((s) => (
            <button
              key={s.slug}
              type="button"
              onClick={() => setTarget(s.slug)}
              className={`w-full flex items-center gap-3 rounded-2xl border px-3 py-3 text-left transition-colors ${
                target === s.slug ? "border-[#0B0B0F] bg-[#F3EFE6]" : "border-[#E6E0D4] hover:bg-[#FAF8F5]"
              }`}
            >
              <Store className="w-4 h-4 shrink-0 text-[#666660]" />
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-[#111111] truncate">{s.name}</span>
                <span className="block text-[11px] text-[#888880] truncate">{s.slug}</span>
              </span>
              {target === s.slug && <Check className="w-4 h-4 text-[#0B0B0F]" />}
            </button>
          ))}
        </div>

        {error && <p className="mt-3 text-xs font-semibold text-rose-700">{error}</p>}

        <div className="mt-5 flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl border border-[#E6E0D4] bg-white py-2.5 text-xs font-bold text-[#111111] hover:bg-[#F3EFE6]">
            Annuler
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!target || busy}
            className="flex-1 rounded-xl bg-[#0B0B0F] py-2.5 text-xs font-bold text-white disabled:opacity-40"
          >
            {busy ? "Copie en cours…" : "Copier"}
          </button>
        </div>
      </div>
    </div>
  );
}
