"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Copy, KeyRound, Loader2, PlugZap, Power, RefreshCw, ShieldCheck, Pencil } from "lucide-react";
import { AccountConnectorCard } from "./account-connector-card";

type Tool = { name: string; title: string; description: string; area: string; write: boolean };
type Status = {
  enabled?: boolean;
  mode?: "read" | "write";
  created_at?: string;
  last_used_at?: string | null;
  log?: { tool: string; args: Record<string, unknown> | null; ok: boolean; at: string }[];
};

const MODES = [
  { id: "read" as const, label: "Lecture seule", icon: ShieldCheck, text: "Claude consulte commandes, stock, ventes, clients et livraisons. Il ne peut rien modifier." },
  { id: "write" as const, label: "Lecture et modifications", icon: Pencil, text: "Claude peut aussi changer un statut de commande, ajuster le stock, ajouter une dépense ou un tarif. Claude vous demande de valider chaque modification. Aucune suppression n'est possible." },
];

const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "—");

export function ClaudeConnectorClient({ storeSlug }: { storeSlug: string }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [tools, setTools] = useState<Tool[]>([]);
  const [mode, setMode] = useState<"read" | "write">("read");
  const [freshUrl, setFreshUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<"regenerate" | "disable" | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/stores/mcp?store=${encodeURIComponent(storeSlug)}`, { cache: "no-store" });
      const j = await r.json();
      if (!j.success) { setError(j.error || "Chargement impossible."); return; }
      setStatus(j.status || {});
      setTools(j.tools || []);
      if (j.status?.mode) setMode(j.status.mode);
    } catch {
      setError("Chargement impossible.");
    }
  }, [storeSlug]);
  useEffect(() => { load(); }, [load]);

  const act = async (action: "enable" | "regenerate" | "mode" | "disable") => {
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/stores/mcp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ store: storeSlug, action, mode }) });
      const j = await r.json();
      if (!j.success) { setError(j.error || "Action impossible."); return; }
      if (j.url) setFreshUrl(j.url);
      if (action === "disable") setFreshUrl(null);
      setConfirm(null);
      await load();
    } catch {
      setError("Action impossible.");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!freshUrl) return;
    try { await navigator.clipboard.writeText(freshUrl); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setError("Copie impossible : sélectionnez l'adresse à la main."); }
  };

  const groups = useMemo(() => {
    const m = new Map<string, Tool[]>();
    tools.filter((t) => mode === "write" || !t.write).forEach((t) => m.set(t.area, [...(m.get(t.area) || []), t]));
    return [...m.entries()];
  }, [tools, mode]);

  const enabled = !!status?.enabled;
  const modeChanged = enabled && status?.mode !== mode;

  return (
    <div className="max-w-3xl mx-auto py-6 px-4 sm:px-6 space-y-6 pb-28">
      <div>
        <Link href={`/app/${storeSlug}/reglages`} className="inline-flex items-center gap-1 text-xs font-semibold text-[#666660] hover:text-[#0B0B0F]">
          <ArrowLeft className="h-3.5 w-3.5" /> Réglages
        </Link>
        <h1 className="mt-2 text-xl font-bold text-[#0B0B0F] flex items-center gap-2"><PlugZap className="h-5 w-5" /> Connecter à Claude</h1>
        <p className="text-sm text-[#666660] mt-1">Reliez cette boutique à Claude pour lui demander vos commandes du jour, votre stock bas ou vos ventes, directement dans une conversation.</p>
      </div>
      <AccountConnectorCard />

      {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {/* Niveau d'accès */}
      <section className="rounded-2xl border border-[#E8E4DC] bg-white p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#0B0B0F]">Ce que Claude peut faire</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {MODES.map((m) => (
            <button key={m.id} type="button" onClick={() => setMode(m.id)}
              className={`text-left rounded-xl border p-3 transition ${mode === m.id ? "border-[#0B0B0F] bg-[#F3F7F4] ring-1 ring-[#0B0B0F]" : "border-[#E8E4DC] hover:border-[#BDB8AC]"}`}>
              <span className="flex items-center gap-2 text-sm font-semibold text-[#0B0B0F]"><m.icon className="h-4 w-4" /> {m.label}</span>
              <span className="block mt-1 text-xs text-[#666660]">{m.text}</span>
            </button>
          ))}
        </div>
        {!enabled && (
          <button type="button" disabled={busy} onClick={() => act("enable")}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B0B0F] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Power className="h-4 w-4" />} Activer le connecteur
          </button>
        )}
      </section>

      {/* Adresse */}
      {enabled && (
        <section className="rounded-2xl border border-[#E8E4DC] bg-white p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#0B0B0F] flex items-center gap-2"><KeyRound className="h-4 w-4" /> Adresse du connecteur</h2>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">Actif · {status?.mode === "write" ? "modifications" : "lecture seule"}</span>
          </div>
          {freshUrl ? (
            <>
              <div className="flex items-stretch gap-2">
                <input readOnly value={freshUrl} onFocus={(e) => e.currentTarget.select()} className="min-w-0 flex-1 rounded-xl border border-[#E8E4DC] bg-[#FAF8F5] px-3 py-2 text-xs font-mono text-[#0B0B0F]" />
                <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B0B0F] px-3 text-xs font-semibold text-white">
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? "Copiée" : "Copier"}
                </button>
              </div>
              <p className="text-xs text-amber-700">Gardez cette adresse pour vous : elle donne accès à la boutique. Pour votre sécurité, elle ne s'affichera plus après avoir quitté cette page.</p>
            </>
          ) : (
            <p className="text-sm text-[#666660]">L'adresse complète n'est affichée qu'à sa création. Si vous ne l'avez plus, générez-en une nouvelle (l'ancienne cesse alors de fonctionner).</p>
          )}
          <div className="text-xs text-[#888880]">Créée le {fmt(status?.created_at)} · Dernière utilisation : {fmt(status?.last_used_at)}</div>
          <div className="flex flex-wrap gap-2">
            {confirm === "regenerate" ? (
              <>
                <button type="button" disabled={busy} onClick={() => act("regenerate")} className="rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white">Oui, générer une nouvelle adresse</button>
                <button type="button" onClick={() => setConfirm(null)} className="rounded-xl border border-[#E8E4DC] px-3 py-2 text-xs font-semibold text-[#666660]">Annuler</button>
              </>
            ) : confirm === "disable" ? (
              <>
                <button type="button" disabled={busy} onClick={() => act("disable")} className="rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white">Oui, désactiver le connecteur</button>
                <button type="button" onClick={() => setConfirm(null)} className="rounded-xl border border-[#E8E4DC] px-3 py-2 text-xs font-semibold text-[#666660]">Annuler</button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => setConfirm("regenerate")} className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E4DC] px-3 py-2 text-xs font-semibold text-[#0B0B0F]"><RefreshCw className="h-3.5 w-3.5" /> Générer une nouvelle adresse</button>
                <button type="button" onClick={() => setConfirm("disable")} className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-2 text-xs font-semibold text-red-700"><Power className="h-3.5 w-3.5" /> Désactiver</button>
              </>
            )}
          </div>
        </section>
      )}

      {/* Comment connecter */}
      <section className="rounded-2xl border border-[#E8E4DC] bg-white p-4 sm:p-5">
        <h2 className="text-sm font-bold text-[#0B0B0F] mb-2">Connecter à Claude en 3 étapes</h2>
        <ol className="list-decimal pl-5 space-y-1.5 text-sm text-[#444440]">
          <li>Activez le connecteur ci-dessus puis copiez l'adresse.</li>
          <li>Dans Claude : Réglages → Connecteurs → « Ajouter un connecteur personnalisé ».</li>
          <li>Collez l'adresse, donnez-lui le nom de votre boutique, puis ajoutez-le. Demandez par exemple : « Quelles sont mes commandes à confirmer aujourd'hui ? »</li>
        </ol>
      </section>

      {/* Outils (liste générée automatiquement depuis le registre : les nouveautés apparaissent seules) */}
      <section className="rounded-2xl border border-[#E8E4DC] bg-white p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-bold text-[#0B0B0F]">Actions disponibles pour Claude</h2>
        <p className="text-xs text-[#888880]">Cette liste suit automatiquement les nouvelles fonctions de Novika.</p>
        {groups.map(([area, list]) => (
          <div key={area}>
            <h3 className="text-xs font-bold text-[#666660] mb-1">{area}</h3>
            <ul className="space-y-1">
              {list.map((t) => (
                <li key={t.name} className="text-sm text-[#444440] flex gap-2">
                  <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${t.write ? "bg-amber-500" : "bg-emerald-500"}`} />
                  <span><span className="font-semibold">{t.title}</span> <span className="text-[#888880]">— {t.description.replace(/\s*\(Modifie.*$/, "")}</span></span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      {/* Journal */}
      {enabled && (
        <section className="rounded-2xl border border-[#E8E4DC] bg-white p-4 sm:p-5">
          <h2 className="text-sm font-bold text-[#0B0B0F] mb-2">Dernières actions de Claude</h2>
          {status?.log && status.log.length > 0 ? (
            <ul className="divide-y divide-[#F0EDE6]">
              {status.log.map((l, i) => (
                <li key={i} className="py-2 text-xs flex justify-between gap-3">
                  <span className="text-[#444440]"><span className="font-semibold">{tools.find((t) => t.name === l.tool)?.title || l.tool}</span>{l.ok ? "" : " (échec)"} <span className="text-[#888880] break-all">{l.args ? JSON.stringify(l.args).slice(0, 120) : ""}</span></span>
                  <span className="shrink-0 text-[#888880]">{fmt(l.at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[#888880]">Aucune modification pour le moment. Les consultations ne sont pas enregistrées.</p>
          )}
        </section>
      )}

      {/* Barre d'enregistrement */}
      {modeChanged && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#E8E4DC] bg-white/95 backdrop-blur px-4 py-3 flex items-center justify-between gap-3">
          <span className="text-xs text-[#666660]">Niveau d'accès modifié, non enregistré</span>
          <div className="flex gap-2">
            <button type="button" onClick={() => setMode(status?.mode || "read")} className="rounded-xl border border-[#E8E4DC] px-4 py-2 text-sm font-semibold text-[#666660]">Annuler</button>
            <button type="button" disabled={busy} onClick={() => act("mode")} className="inline-flex items-center gap-2 rounded-xl bg-[#0B0B0F] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Enregistrer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
