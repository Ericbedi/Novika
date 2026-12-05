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
  phone: string | null;
  status: Status;
  promo_code: string | null;
  product: string | null;
  created_at: string;
}

const COLUMNS: { key: Status; label: string; empty: string }[] = [
  { key: "pending", label: "En attente", empty: "Aucun avis à valider." },
  { key: "approved", label: "Approuvés", empty: "Aucun avis approuvé." },
  { key: "rejected", label: "Refusés", empty: "Aucun avis refusé." },
];

/** Avis clients en trois colonnes : en attente, approuvés, refusés. Approuver crée un code promo de 15 % (usage unique). */
export function ReviewsAdminClient({ storeSlug }: { storeSlug: string }) {
  const [byStatus, setByStatus] = useState<Record<Status, Review[]>>({ pending: [], approved: [], rejected: [] });
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const results = await Promise.all(
        COLUMNS.map(async (c) => {
          const r = await fetch(`/api/reviews/admin?store=${encodeURIComponent(storeSlug)}&status=${c.key}`);
          const d = await r.json();
          if (!r.ok || !d.success) throw new Error(d.error || "Chargement impossible.");
          return [c.key, d.reviews || []] as const;
        })
      );
      setByStatus(Object.fromEntries(results) as Record<Status, Review[]>);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [storeSlug]);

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
    <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="text-xl font-semibold text-[#111]">Avis clients</h1>
        <p className="mt-1 text-sm text-[#666]">Vérifiez chaque avis avant publication. Approuver publie l'avis et crée un code promo de 15 % à usage unique pour le client.</p>
      </div>

      {error && <p className="text-sm text-red-700">{error}</p>}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {COLUMNS.map((col) => (
          <section key={col.key} aria-label={col.label} className="flex min-h-[200px] flex-col rounded-2xl bg-[#F4F3EF] p-3">
            <header className="mb-3 flex items-center justify-between px-1">
              <h2 className="text-sm font-semibold text-[#111]">{col.label}</h2>
              <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-[#111]">{byStatus[col.key].length}</span>
            </header>

            {byStatus[col.key].length === 0 && <p className="px-1 text-sm text-[#777]">{col.empty}</p>}

            <ul className="space-y-3">
              {byStatus[col.key].map((r) => (
                <li key={r.id} className="space-y-2 rounded-xl bg-white p-3 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#111]">{r.customer || "Client"}</span>
                    <span className="text-sm text-[#111]" aria-label={`${r.rating} sur 5`}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>
                  </div>
                  <p className="text-xs text-[#666]">{r.product || "Produit"}</p>
                  {r.comment && <p className="text-sm text-[#111]">{r.comment}</p>}
                  {r.photos.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {r.photos.map((u) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={u} src={u} alt="Photo de l'avis" className="h-16 w-16 rounded-lg object-cover" />
                      ))}
                    </div>
                  )}
                  {r.audio && <audio controls src={r.audio} className="w-full" />}
                  {r.status === "approved" && r.promo_code && (
                    <p className="text-xs text-[#111]">Code offert : <span className="font-mono font-bold">{r.promo_code}</span></p>
                  )}
                  {r.status === "approved" && r.promo_code && r.phone && (
                    <a
                      href={`https://wa.me/${r.phone.replace(/\D/g, "")}?text=${encodeURIComponent(
                        `Bonjour${r.customer ? " " + r.customer : ""}, merci pour votre avis ! Voici votre code promo : ${r.promo_code}. Il vous donne 15 % de réduction sur votre prochaine commande. Il est valable 60 jours et utilisable une seule fois. Merci de votre confiance !`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block rounded-lg bg-[#25D366] px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Envoyer le code par WhatsApp
                    </a>
                  )}
                  {r.status === "pending" && (
                    <div className="flex gap-2 pt-1">
                      <button type="button" disabled={busyId === r.id} onClick={() => decide(r.id, "approve")}
                        className="rounded-lg bg-[#111] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40">Approuver</button>
                      <button type="button" disabled={busyId === r.id} onClick={() => decide(r.id, "reject")}
                        className="rounded-lg border border-black/15 px-3 py-1.5 text-xs font-semibold text-[#111] disabled:opacity-40">Refuser</button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
