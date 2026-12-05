"use client";

import { useCallback, useEffect, useState } from "react";

type Status = "pending" | "approved" | "rejected";
interface Review {
  id: string;
  rating: number;
  comment: string | null;
  photos: string[];
  audio: string | null;
  customer: string | null;
  status: Status;
  promo_code: string | null;
  product: string | null;
  created_at: string;
}

const TABS: { key: Status; label: string }[] = [
  { key: "pending", label: "En attente" },
  { key: "approved", label: "Approuvés" },
  { key: "rejected", label: "Refusés" },
];

/** Validation des avis clients : approuver publie l'avis et crée un code promo de 15 % (usage unique). */
export function ReviewsAdminClient({ storeSlug }: { storeSlug: string }) {
  const [tab, setTab] = useState<Status>("pending");
  const [reviews, setReviews] = useState<Review[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const r = await fetch(`/api/reviews/admin?store=${encodeURIComponent(storeSlug)}&status=${tab}`);
    const d = await r.json();
    if (!r.ok || !d.success) setError(d.error || "Chargement impossible.");
    else setReviews(d.reviews || []);
  }, [storeSlug, tab]);

  useEffect(() => { load(); }, [load]);

  const decide = async (id: string, action: "approve" | "reject") => {
    setBusyId(id);
    setError(null);
    try {
      const r = await fetch("/api/reviews/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ store: storeSlug, id, action }),
      });
      const d = await r.json();
      if (!r.ok || !d.success) setError(d.error || "Action impossible.");
      await load();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="text-xl font-semibold text-[#111]">Avis clients</h1>
        <p className="mt-1 text-sm text-[#666]">Vérifiez chaque avis avant publication. Approuver crée un code promo de 15 % à usage unique pour le client.</p>
      </div>

      <div className="flex gap-2">
        {TABS.map((t) => (
          <button key={t.key} type="button" onClick={() => setTab(t.key)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold ${tab === t.key ? "bg-[#111] text-white" : "border border-black/15 text-[#111]"}`}>
            {t.label}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-red-700">{error}</p>}
      {!error && reviews.length === 0 && <p className="text-sm text-[#666]">Aucun avis dans cette liste.</p>}

      <ul className="space-y-3">
        {reviews.map((r) => (
          <li key={r.id} className="rounded-2xl border border-black/10 bg-white p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#111]">{r.customer || "Client"} · {"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>
              <span className="text-xs text-[#666]">{r.product || "Produit"}</span>
            </div>
            {r.comment && <p className="text-sm text-[#111]">{r.comment}</p>}
            {r.photos.length > 0 && (
              <div className="flex gap-2">
                {r.photos.map((u) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={u} src={u} alt="Photo de l'avis" className="h-20 w-20 rounded-lg object-cover" />
                ))}
              </div>
            )}
            {r.audio && <audio controls src={r.audio} className="w-full" />}
            {r.status === "approved" && r.promo_code && (
              <p className="text-sm text-[#111]">Code offert au client : <span className="font-mono font-bold">{r.promo_code}</span></p>
            )}
            {r.status === "pending" && (
              <div className="flex gap-2 pt-1">
                <button type="button" disabled={busyId === r.id} onClick={() => decide(r.id, "approve")}
                  className="rounded-lg bg-[#111] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">Approuver</button>
                <button type="button" disabled={busyId === r.id} onClick={() => decide(r.id, "reject")}
                  className="rounded-lg border border-black/15 px-4 py-2 text-sm font-semibold text-[#111] disabled:opacity-40">Refuser</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
