"use client";

import React, { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/app/page-header";

interface Promo {
  id: string;
  code: string;
  kind: "percent" | "fixed";
  value: number;
  max_uses: number | null;
  used_count: number;
  ends_at: string | null;
  active: boolean;
  product_id: string | null;
  product_title: string | null;
}
interface ProductOption {
  id: string;
  title: string;
}

const field =
  "h-11 w-full rounded-xl border border-[var(--nv-line)] bg-white px-3 text-[15px] text-[#10261A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3A26]";
const label = "text-sm font-semibold text-[#10261A]";

const describe = (p: Promo) => (p.kind === "percent" ? `${p.value} %` : `${p.value.toLocaleString("fr-FR")} F CFA`);

export function PromosClient({ storeSlug }: { storeSlug: string }) {
  const [promos, setPromos] = useState<Promo[] | null>(null);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [kind, setKind] = useState<"percent" | "fixed">("percent");
  const [value, setValue] = useState("");
  const [productId, setProductId] = useState("");
  const [maxUses, setMaxUses] = useState("");
  const [endsAt, setEndsAt] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/promos?store=${encodeURIComponent(storeSlug)}`);
      const d = await res.json();
      if (!res.ok || !d.success) throw new Error(d.error || "Lecture impossible.");
      setPromos(d.promos);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lecture impossible.");
    }
  }, [storeSlug]);

  useEffect(() => {
    void load();
    fetch(`/api/products?store=${encodeURIComponent(storeSlug)}`)
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.products)) {
          setProducts(d.products.filter((p: any) => p?.id && /^[0-9a-f-]{36}$/i.test(String(p.id))).map((p: any) => ({ id: String(p.id), title: String(p.title || p.name || "Produit") })));
        }
      })
      .catch(() => undefined);
  }, [load, storeSlug]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await fetch("/api/promos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        store: storeSlug,
        promo: { code, kind, value: Number(value), product_id: productId || null, max_uses: maxUses ? Number(maxUses) : null, ends_at: endsAt || null, active: true },
      }),
    });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok || !d.success) return setError(d.error || "Enregistrement impossible.");
    setCode("");
    setValue("");
    setMaxUses("");
    setEndsAt("");
    setError("");
    void load();
  };

  const toggle = async (p: Promo) => {
    await fetch("/api/promos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        store: storeSlug,
        promo: { id: p.id, code: p.code, kind: p.kind, value: p.value, product_id: p.product_id, max_uses: p.max_uses, ends_at: p.ends_at, active: !p.active },
      }),
    });
    void load();
  };

  const remove = async (p: Promo) => {
    await fetch(`/api/promos?store=${encodeURIComponent(storeSlug)}&id=${p.id}`, { method: "DELETE" });
    void load();
  };

  return (
    <div className="mx-auto max-w-4xl space-y-10 pb-24">
      <PageHeader
        title="Codes promo"
        description="Un code donne une remise sur un produit, ou sur toute la boutique. Le client le saisit dans le formulaire de commande ; la remise est calculée par le serveur."
      />

      {error && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-[15px] text-rose-900">
          {error}
        </p>
      )}

      <section aria-labelledby="new-title" className="space-y-3">
        <h2 id="new-title" className="text-lg font-bold tracking-[-0.01em] text-[#10261A]">
          Créer un code
        </h2>
        <form onSubmit={save} className="grid gap-3 rounded-xl border border-[var(--nv-line)] bg-white p-4 sm:grid-cols-2">
          <label className={label}>
            Code
            <input required minLength={3} maxLength={30} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))} className={`${field} mt-1 font-normal`} />
          </label>
          <label className={label}>
            S&apos;applique à
            <select value={productId} onChange={(e) => setProductId(e.target.value)} className={`${field} mt-1 font-normal`}>
              <option value="">Tous les produits</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Type de remise
            <select value={kind} onChange={(e) => setKind(e.target.value as "percent" | "fixed")} className={`${field} mt-1 font-normal`}>
              <option value="percent">Pourcentage</option>
              <option value="fixed">Montant fixe</option>
            </select>
          </label>
          <label className={label}>
            {kind === "percent" ? "Pourcentage (90 maximum)" : "Montant en F CFA"}
            <input required inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))} className={`${field} num mt-1 font-normal`} />
          </label>
          <label className={label}>
            Nombre d&apos;utilisations maximum (facultatif)
            <input inputMode="numeric" value={maxUses} onChange={(e) => setMaxUses(e.target.value.replace(/\D/g, ""))} className={`${field} num mt-1 font-normal`} />
          </label>
          <label className={label}>
            Valable jusqu&apos;au (facultatif)
            <input type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className={`${field} mt-1 font-normal`} />
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={busy || code.length < 3 || !value}
              className="inline-flex h-11 cursor-pointer items-center rounded-xl bg-[#1F3A26] px-6 text-[15px] font-semibold text-[#FAF8F5] transition-colors hover:bg-[#17301F] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3A26]"
            >
              {busy ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </form>
      </section>

      <section aria-labelledby="list-title" className="space-y-3">
        <h2 id="list-title" className="text-lg font-bold tracking-[-0.01em] text-[#10261A]">
          Vos codes
        </h2>
        {!promos && !error && <p className="text-[15px] text-[#4A5A4F]">Chargement…</p>}
        {promos && promos.length === 0 && <p className="text-[15px] text-[#4A5A4F]">Aucun code pour l&apos;instant.</p>}
        {promos && promos.length > 0 && (
          <ul className="divide-y divide-[var(--nv-line)] overflow-hidden rounded-xl border border-[var(--nv-line)] bg-white">
            {promos.map((p) => {
              const expired = p.ends_at ? new Date(p.ends_at) < new Date() : false;
              const exhausted = p.max_uses !== null && p.used_count >= p.max_uses;
              const state = !p.active ? "Désactivé" : expired ? "Expiré" : exhausted ? "Épuisé" : "Actif";
              return (
                <li key={p.id} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#10261A]">
                      <span className="num">{p.code}</span> <span className="font-normal text-[#4A5A4F]">remise de</span> <span className="num">{describe(p)}</span>
                    </p>
                    <p className="num mt-0.5 text-sm text-[#4A5A4F]">
                      {p.product_title || "Tous les produits"} · utilisé {p.used_count}
                      {p.max_uses !== null ? ` sur ${p.max_uses}` : ""} fois
                      {p.ends_at ? ` · jusqu'au ${new Date(p.ends_at).toLocaleDateString("fr-FR")}` : ""} · {state}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggle(p)}
                      className="h-10 cursor-pointer rounded-lg border border-[#1F3A26]/25 bg-white px-3 text-sm font-semibold text-[#10261A] transition-colors hover:border-[#1F3A26]/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3A26]"
                    >
                      {p.active ? "Désactiver" : "Réactiver"}
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(p)}
                      className="h-10 cursor-pointer rounded-lg px-3 text-sm font-semibold text-rose-800 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-800"
                    >
                      Supprimer
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
