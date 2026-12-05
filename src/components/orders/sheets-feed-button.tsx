"use client";

import React, { useState } from "react";
import { Table2, X, Copy, Check } from "lucide-react";

/** Lien du flux des commandes à coller dans Google Sheets (=IMPORTDATA). Direction seulement. */
export function SheetsFeedButton({ storeSlug }: { storeSlug: string }) {
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);

  const url = token && typeof window !== "undefined" ? `${window.location.origin}/api/feed/orders?token=${token}` : "";
  const formula = url ? `=IMPORTDATA("${url}")` : "";

  const load = async (rotate: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const res = rotate
        ? await fetch("/api/orders/feed-token", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ store: storeSlug }) })
        : await fetch(`/api/orders/feed-token?store=${encodeURIComponent(storeSlug)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) setError(data?.error || "Le lien n'a pas pu être créé.");
      else setToken(data.token);
    } catch {
      setError("Connexion impossible.");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(formula);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Copie impossible : sélectionnez le texte et copiez-le.");
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          if (!token) load(false);
        }}
        className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-[10px] border border-[color:var(--nv-line)] bg-white px-3.5 text-[14px] font-semibold text-[#0B0B0F] transition-colors hover:border-[#0B0B0F]/40 cursor-pointer"
      >
        <Table2 className="h-4 w-4" />
        <span>Google Sheets</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <div role="dialog" aria-modal="true" aria-label="Flux Google Sheets" className="w-full max-w-lg rounded-3xl border border-[color:var(--nv-line)] bg-[#FAF8F5] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#0B0B0F]">Commandes dans Google Sheets</h3>
                <p className="mt-1 text-sm text-[#55555F]">
                  Collez cette formule dans une cellule A1. La feuille affiche vos commandes et se met à jour toute seule, à peu près toutes les heures.
                </p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fermer" className="p-1.5 text-[#55555F] hover:text-[#0B0B0F] cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <textarea
              readOnly
              rows={4}
              value={busy && !formula ? "Création du lien…" : formula}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full rounded-xl border border-[color:var(--nv-line)] bg-white p-3 font-mono text-xs text-[#0B0B0F] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B0B0F]/40"
            />
            <p className="text-sm text-[#55555F]">
              Ce lien donne accès à toutes vos commandes, noms et téléphones des clients compris. Ne le partagez qu'avec des personnes de confiance. S'il fuite, générez un nouveau lien : l'ancien cesse aussitôt de fonctionner.
            </p>
            {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}

            <div className="flex flex-wrap justify-between gap-2 border-t border-[color:var(--nv-line)] pt-4">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (!confirmNew) return setConfirmNew(true);
                  setConfirmNew(false);
                  load(true);
                }}
                className="h-10 rounded-[10px] border border-[color:var(--nv-line)] bg-white px-3.5 text-sm font-semibold text-[#0B0B0F] hover:border-[#0B0B0F]/40 disabled:opacity-60 cursor-pointer"
              >
                {confirmNew ? "Confirmer : l'ancien lien s'arrête" : "Générer un nouveau lien"}
              </button>
              <button
                type="button"
                disabled={!formula}
                onClick={copy}
                className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-[#0B0B0F] px-4 text-sm font-semibold text-[#FAF8F5] hover:bg-[#1F1F26] disabled:opacity-60 cursor-pointer"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>{copied ? "Copié" : "Copier la formule"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
