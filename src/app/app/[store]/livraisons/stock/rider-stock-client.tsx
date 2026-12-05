"use client";

import { useCallback, useEffect, useState } from "react";

interface StockRow {
  rider_id: string;
  product_id: string;
  title: string;
  qty: number;
}

/** Stock détenu par le livreur connecté (lecture seule). L'API ne renvoie que son propre stock. */
export function RiderStockClient({ storeSlug }: { storeSlug: string }) {
  const [rows, setRows] = useState<StockRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(`/api/riders/stock?store=${encodeURIComponent(storeSlug)}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Lecture impossible.");
      setRows((data.stock || []).filter((r: StockRow) => r.qty > 0));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [storeSlug]);

  useEffect(() => { load(); }, [load]);

  const totalUnits = rows.reduce((n, r) => n + r.qty, 0);

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#111]">Mon stock</h1>
          <p className="mt-1 text-sm text-[#666]">Produits qui vous ont été confiés et disponibles chez vous.</p>
        </div>
        <button type="button" onClick={() => { setLoading(true); load(); }}
          className="rounded-lg border border-black/15 px-3 py-2 text-sm font-semibold text-[#111]">
          Actualiser
        </button>
      </div>

      {error && <p className="text-sm text-red-700">{error}</p>}

      {!loading && !error && (
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-sm text-[#666]">Total en stock chez vous</p>
          <p className="text-3xl font-black text-[#111]">{totalUnits} <span className="text-base font-semibold">unité{totalUnits > 1 ? "s" : ""}</span></p>
        </div>
      )}

      {loading && <p className="text-sm text-[#666]">Chargement…</p>}

      {!loading && !error && rows.length === 0 && (
        <p className="text-sm text-[#666]">Aucun stock attribué pour le moment.</p>
      )}

      {rows.length > 0 && (
        <ul className="divide-y divide-black/[0.06] overflow-hidden rounded-2xl bg-white shadow-sm">
          {rows.map((r) => (
            <li key={`${r.rider_id}-${r.product_id}`} className="flex items-center justify-between gap-4 px-4 py-3">
              <span className="min-w-0 truncate text-sm font-medium text-[#111]">{r.title}</span>
              <span className="shrink-0 text-sm font-black text-[#111] tabular-nums">{r.qty}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
