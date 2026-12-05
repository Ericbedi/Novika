"use client";

import { useState } from "react";
import { Check, Copy, Loader2, Layers } from "lucide-react";

/** Jeton unique pour TOUTES les boutiques du compte, en lecture seule (créé ici, affiché une seule fois). */
export function AccountConnectorCard() {
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const create = async () => {
    if (url && !window.confirm("Créer un nouveau lien révoquera l'ancien. Continuer ?")) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/account/mcp-key", { method: "POST" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.success) throw new Error(d.error || "Création impossible.");
      setUrl(d.url);
      setCopied(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Création impossible.");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!url) return;
    await navigator.clipboard.writeText(url);
    setCopied(true);
  };

  return (
    <section className="rounded-2xl border border-[#E6E0D4] bg-white p-5 space-y-3">
      <div>
        <h2 className="text-base font-bold text-[#0B0B0F] flex items-center gap-2"><Layers className="h-4 w-4" /> Connecter toutes mes boutiques</h2>
        <p className="text-sm text-[#666660] mt-1">Un seul lien pour Claude : il voit toutes vos boutiques en lecture seule, y compris celles créées plus tard. Utilisez-le pour les analyses de ventes sur plusieurs boutiques.</p>
      </div>
      {url ? (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#B45309]">Copiez ce lien maintenant : il ne sera plus affiché.</p>
          <div className="flex gap-2">
            <code className="flex-1 break-all rounded-lg bg-[#FAF8F5] border border-[#E6E0D4] p-2 text-xs">{url}</code>
            <button type="button" onClick={copy} className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#0B0B0F] px-3 text-xs font-bold text-white">
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "Copié" : "Copier"}
            </button>
          </div>
        </div>
      ) : null}
      {error ? <p className="text-xs text-red-700">{error}</p> : null}
      <button type="button" onClick={create} disabled={busy} className="inline-flex items-center gap-2 rounded-full bg-[#0B0B0F] px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        {url ? "Créer un nouveau lien" : "Créer le lien du compte"}
      </button>
    </section>
  );
}
