"use client";

import React, { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/app/page-header";
import { Money } from "@/components/app/money";
import { useApp } from "@/components/layout/app-shell";

interface RiderRow {
  id: string;
  name: string;
  phone: string;
  delivered_count: number;
  collected: number;
  fees: number;
  remitted: number;
  balance: number;
}
interface HistoryRow {
  id: string;
  rider_id: string;
  rider_name: string;
  amount: number;
  paid_on: string;
  note: string | null;
}

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const field =
  "h-11 w-full rounded-xl border border-[var(--nv-line)] bg-white px-3 text-[15px] text-[#10261A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3A26]";

export function RemittancesClient({ storeSlug }: { storeSlug: string }) {
  const { activeRole } = useApp();
  // L'agence consulte seulement les remises de ses livreurs
  const readOnly = activeRole === "agency";
  const [riders, setRiders] = useState<RiderRow[] | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [error, setError] = useState("");
  const [riderId, setRiderId] = useState("");
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(today());
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/finance/remittances?store=${encodeURIComponent(storeSlug)}`);
      const d = await res.json();
      if (!res.ok || !d.success) throw new Error(d.error || "Lecture impossible.");
      setRiders(d.riders);
      setHistory(d.history);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lecture impossible.");
    }
  }, [storeSlug]);

  useEffect(() => {
    void load();
  }, [load]);

  const pick = (r: RiderRow) => {
    setRiderId(r.id);
    setAmount(r.balance > 0 ? String(r.balance) : "");
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const res = await fetch("/api/finance/remittances", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ store: storeSlug, remittance: { rider_id: riderId, amount: Number(amount), paid_on: paidOn, note } }),
    });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok || !d.success) return setError(d.error || "Enregistrement impossible.");
    setAmount("");
    setNote("");
    setError("");
    void load();
  };

  const remove = async (h: HistoryRow) => {
    await fetch(`/api/finance/remittances?store=${encodeURIComponent(storeSlug)}&id=${h.id}`, { method: "DELETE" });
    void load();
  };

  return (
    <div className="mx-auto max-w-4xl space-y-10 pb-24">
      <PageHeader
        title="Reversements des livreurs"
        description="Pour chaque livreur : l'argent encaissé sur ses commandes livrées, moins ses frais, moins ce qu'il a déjà remis."
      />

      {error && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-[15px] text-rose-900">
          {error}
        </p>
      )}

      {!riders && !error && <p className="text-[15px] text-[#4A5A4F]">Chargement…</p>}

      {riders && riders.length === 0 && (
        <p className="rounded-xl border border-[var(--nv-line)] bg-white p-5 text-[15px] text-[#4A5A4F]">
          {readOnly ? "Aucun livreur ne vous est encore rattaché. La direction de la boutique les associe à votre agence." : "Aucun livreur pour cette boutique. Ajoutez vos livreurs dans l&apos;équipe, puis assignez-leur des commandes."}
        </p>
      )}

      {riders && riders.length > 0 && (
        <>
          <section aria-labelledby="due-title" className="space-y-3">
            <h2 id="due-title" className="text-lg font-bold tracking-[-0.01em] text-[#10261A]">
              Ce que chacun doit remettre
            </h2>
            <ul className="divide-y divide-[var(--nv-line)] overflow-hidden rounded-xl border border-[var(--nv-line)] bg-white">
              {riders.map((r) => (
                <li key={r.id} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#10261A]">{r.name}</p>
                    <p className="num mt-0.5 text-sm text-[#4A5A4F]">
                      {r.delivered_count} livraison{r.delivered_count > 1 ? "s" : ""} · encaissé <Money value={r.collected} /> · frais{" "}
                      <Money value={r.fees} /> · déjà remis <Money value={r.remitted} />
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <p className={`text-lg font-bold ${r.balance > 0 ? "text-[#10261A]" : "text-[#4A5A4F]"}`}>
                      <Money value={r.balance} />
                    </p>
                    {!readOnly && (
                    <button
                        type="button"
                        onClick={() => pick(r)}
                        className="h-10 cursor-pointer rounded-lg border border-[#1F3A26]/25 bg-white px-3 text-sm font-semibold text-[#10261A] transition-colors hover:border-[#1F3A26]/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3A26]"
                      >
                        Enregistrer une remise
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {!readOnly && (
          <section aria-labelledby="add-title" className="space-y-3">
            <h2 id="add-title" className="text-lg font-bold tracking-[-0.01em] text-[#10261A]">
              Enregistrer une remise
            </h2>
            <form onSubmit={save} className="grid gap-3 rounded-xl border border-[var(--nv-line)] bg-white p-4 sm:grid-cols-2">
              <label className="text-sm font-semibold text-[#10261A]">
                Livreur
                <select required value={riderId} onChange={(e) => setRiderId(e.target.value)} className={`${field} mt-1 font-normal`}>
                  <option value="">Choisir…</option>
                  {riders.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold text-[#10261A]">
                Montant remis
                <input required inputMode="numeric" pattern="[0-9]*" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} className={`${field} num mt-1 font-normal`} />
              </label>
              <label className="text-sm font-semibold text-[#10261A]">
                Date
                <input type="date" required value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className={`${field} mt-1 font-normal`} />
              </label>
              <label className="text-sm font-semibold text-[#10261A]">
                Note (facultatif)
                <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} className={`${field} mt-1 font-normal`} />
              </label>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={busy || !riderId || !amount}
                  className="inline-flex h-11 cursor-pointer items-center rounded-xl bg-[#1F3A26] px-6 text-[15px] font-semibold text-[#FAF8F5] transition-colors hover:bg-[#17301F] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F3A26]"
                >
                  {busy ? "Enregistrement…" : "Enregistrer"}
                </button>
              </div>
            </form>
          </section>
          )}

          <section aria-labelledby="hist-title" className="space-y-3">
            <h2 id="hist-title" className="text-lg font-bold tracking-[-0.01em] text-[#10261A]">
              Historique des remises
            </h2>
            {history.length === 0 ? (
              <p className="text-[15px] text-[#4A5A4F]">Aucune remise enregistrée pour l&apos;instant.</p>
            ) : (
              <ul className="divide-y divide-[var(--nv-line)] overflow-hidden rounded-xl border border-[var(--nv-line)] bg-white">
                {history.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#10261A]">
                        {h.rider_name} <span className="font-normal text-[#4A5A4F]">a remis</span> <Money value={h.amount} />
                      </p>
                      <p className="num text-sm text-[#4A5A4F]">
                        {new Date(h.paid_on).toLocaleDateString("fr-FR")}
                        {h.note ? `, ${h.note}` : ""}
                      </p>
                    </div>
                    {!readOnly && (
                    <button
                      type="button"
                      onClick={() => remove(h)}
                      className="h-10 shrink-0 cursor-pointer rounded-lg px-3 text-sm font-semibold text-rose-800 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-800"
                    >
                      Supprimer
                    </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
