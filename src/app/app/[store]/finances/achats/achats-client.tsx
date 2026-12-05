"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Product } from "@/server/data/types";
import { getShopProducts } from "@/lib/products-store";
import { useMoney } from "@/lib/store-currency";

interface Lot {
  id: string;
  product_id: string;
  product_title: string | null;
  purchased_on: string;
  quantity: number;
  unit_cost: number;
  shipping_cost: number;
  note: string | null;
}

const today = () => new Date().toISOString().slice(0, 10);

/** Achats de stock : chaque achat est un lot (quantité, prix unitaire, transport). Il sert au coût réel des ventes. */
export function AchatsClient({ storeSlug }: { storeSlug: string }) {
  const money = useMoney();
  const [lots, setLots] = useState<Lot[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ product_id: "", quantity: "", unit_cost: "", shipping_cost: "", purchased_on: today(), note: "" });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/finance/purchases?store=${encodeURIComponent(storeSlug)}`);
      const d = await res.json();
      if (!res.ok || !d.success) throw new Error(d.error || "Lecture impossible.");
      setLots(d.lots || []);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lecture impossible.");
    }
    setLoading(false);
  }, [storeSlug]);

  useEffect(() => {
    setProducts(getShopProducts(storeSlug));
    void load();
  }, [storeSlug, load]);

  const titleById = useMemo(() => new Map(products.map((p) => [p.id, p.title])), [products]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.product_id) return setError("Choisissez un produit.");
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/finance/purchases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store: storeSlug,
          lot: {
            product_id: form.product_id,
            quantity: Number(form.quantity),
            unit_cost: Number(form.unit_cost),
            shipping_cost: Number(form.shipping_cost) || 0,
            purchased_on: form.purchased_on,
            note: form.note,
          },
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.success) throw new Error(d.error || "Enregistrement impossible.");
      setForm({ product_id: "", quantity: "", unit_cost: "", shipping_cost: "", purchased_on: today(), note: "" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    }
    setSaving(false);
  };

  const remove = async (id: string) => {
    if (!window.confirm("Supprimer définitivement cet achat ? Le coût des ventes sera recalculé sans lui.")) return;
    try {
      const res = await fetch(`/api/finance/purchases?store=${encodeURIComponent(storeSlug)}&id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.success) throw new Error(d.error || "Suppression impossible.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Suppression impossible.");
    }
  };

  const inputCls = "w-full rounded-xl border border-[#E6E0D4] bg-white px-3 py-2 text-sm text-[#111111]";

  return (
    <div className="space-y-6 pb-24">
      <div>
        <h1 className="text-2xl font-bold text-[#111111]">Achats de stock</h1>
        <p className="text-sm text-[#7A7A7A] mt-1">Chaque achat devient un lot. Les ventes prennent le coût du lot le plus ancien (FIFO), transport compris.</p>
      </div>

      <form onSubmit={add} className="rounded-3xl border border-[#E6E0D4] bg-white p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        <label className="lg:col-span-2 text-xs font-bold text-[#7A7A7A] space-y-1">
          Produit
          <select className={inputCls} value={form.product_id} onChange={(e) => setForm({ ...form, product_id: e.target.value })}>
            <option value="">Choisir…</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold text-[#7A7A7A] space-y-1">
          Quantité
          <input className={inputCls} type="number" min={1} required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
        </label>
        <label className="text-xs font-bold text-[#7A7A7A] space-y-1">
          Prix unitaire
          <input className={inputCls} type="number" min={0} required value={form.unit_cost} onChange={(e) => setForm({ ...form, unit_cost: e.target.value })} />
        </label>
        <label className="text-xs font-bold text-[#7A7A7A] space-y-1">
          Transport (total)
          <input className={inputCls} type="number" min={0} value={form.shipping_cost} onChange={(e) => setForm({ ...form, shipping_cost: e.target.value })} />
        </label>
        <label className="text-xs font-bold text-[#7A7A7A] space-y-1">
          Date d&apos;achat
          <input className={inputCls} type="date" value={form.purchased_on} onChange={(e) => setForm({ ...form, purchased_on: e.target.value })} />
        </label>
        <div className="sm:col-span-2 lg:col-span-5 text-xs font-bold text-[#7A7A7A] space-y-1">
          Note (facultatif)
          <input className={inputCls} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
        </div>
        <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B0B0F] text-white text-xs font-bold disabled:opacity-50">
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />} Ajouter l&apos;achat
        </button>
      </form>

      {error && <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{error}</div>}

      <div className="rounded-3xl border border-[#E6E0D4] bg-white overflow-x-auto">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-[#7A7A7A] p-6"><Loader2 className="w-4 h-4 animate-spin" /> Chargement…</div>
        ) : lots.length === 0 ? (
          <p className="p-6 text-sm text-[#7A7A7A]">Aucun achat enregistré. Tant qu&apos;il n&apos;y a pas de lot, le coût enregistré sur la fiche produit est utilisé.</p>
        ) : (
          <table className="w-full text-sm min-w-[680px]">
            <thead>
              <tr className="text-xs font-bold text-[#7A7A7A] border-b border-[#E6E0D4] text-right">
                <th className="px-4 py-3 text-left">Date</th>
                <th className="px-4 py-3 text-left">Produit</th>
                <th className="px-4 py-3">Quantité</th>
                <th className="px-4 py-3">Prix unitaire</th>
                <th className="px-4 py-3">Transport</th>
                <th className="px-4 py-3">Coût total</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {lots.map((l) => (
                <tr key={l.id} className="border-b border-[#E6E0D4] last:border-b-0 text-right text-[#111111]">
                  <td className="px-4 py-3 text-left">{l.purchased_on}</td>
                  <td className="px-4 py-3 text-left font-semibold">{l.product_title || titleById.get(l.product_id) || "Produit"}</td>
                  <td className="px-4 py-3">{l.quantity}</td>
                  <td className="px-4 py-3">{money(l.unit_cost)}</td>
                  <td className="px-4 py-3">{money(l.shipping_cost)}</td>
                  <td className="px-4 py-3 font-bold">{money(l.quantity * l.unit_cost + l.shipping_cost)}</td>
                  <td className="px-4 py-3">
                    <button type="button" onClick={() => remove(l.id)} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50" title="Supprimer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
