"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Boxes, Loader2, MessageCircle, Pencil, Plus, Trash2, Truck, Wallet } from "lucide-react";

import { whatsappLink } from "@/lib/phone";
import type { RiderRow } from "@/lib/orders-api";
import { useApp } from "@/components/layout/app-shell";
import { useMoney } from "@/lib/store-currency";

interface Draft {
  id?: string;
  name: string;
  phone: string;
  city: string;
  default_fee: string;
  member_email: string;
  agency_email: string;
}
interface StockProduct { id: string; title: string; total: number; with_riders: number; warehouse: number }
interface StockLine { rider_id: string; product_id: string; title: string; qty: number }
interface StockMove { id: string; rider_id: string; rider_name: string; title: string; delta: number; new_qty: number; kind: string; reference: string | null; created_at: string }
const KIND_LABEL: Record<string, string> = { assign: "Attribution", return: "Retour entrepôt", adjust: "Correction", delivery: "Livraison", delivery_revert: "Livraison annulée" };
const EMPTY: Draft = { name: "", phone: "", city: "", default_fee: "1500", member_email: "", agency_email: "" };

export function RidersClient({ storeSlug }: { storeSlug: string }) {
  const money = useMoney();
  const [riders, setRiders] = useState<RiderRow[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [accounts, setAccounts] = useState<{ email: string; name?: string }[]>([]);
  const [agencies, setAgencies] = useState<{ email: string; name?: string }[]>([]);
  const [products, setProducts] = useState<StockProduct[]>([]);
  const [stock, setStock] = useState<StockLine[]>([]);
  const [moves, setMoves] = useState<StockMove[]>([]);
  const { activeRole } = useApp();
  const isDirection = activeRole === "owner" || activeRole === "admin" || activeRole === "manager";

  useEffect(() => {
    // Comptes d'équipe au rôle livreur, proposés pour lier la fiche à un compte de connexion
    fetch(`/api/team/invitations?store=${encodeURIComponent(storeSlug)}`)
      .then((r) => r.json())
      .then((d) => {
        setAccounts((d.members || []).filter((m: { role: string }) => m.role === "rider" || m.role === "courier"));
        setAgencies((d.members || []).filter((m: { role: string }) => m.role === "agency"));
      })
      .catch(() => setAccounts([]));
  }, [storeSlug]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/riders?store=${encodeURIComponent(storeSlug)}`);
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Lecture impossible.");
      setRiders(data.riders);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lecture impossible.");
      setRiders([]);
    }
  }, [storeSlug]);

  const loadStock = useCallback(async () => {
    try {
      const res = await fetch(`/api/riders/stock?store=${encodeURIComponent(storeSlug)}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.success) return;
      setProducts(data.products || []);
      setStock(data.stock || []);
      setMoves(data.movements || []);
    } catch { /* le stock reste à son dernier état affiché */ }
  }, [storeSlug]);

  useEffect(() => {
    void load();
    void loadStock();
  }, [load, loadStock]);

  const moveStock = async (riderId: string, productId: string, mode: "assign" | "return" | "set", qty: number): Promise<string | null> => {
    const res = await fetch("/api/riders/stock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ store: storeSlug, riderId, productId, mode, qty }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) return data.error || "Opération impossible.";
    await Promise.all([load(), loadStock()]);
    return null;
  };

  const totalRevenue = (riders || []).reduce((n, r) => n + (r.revenue || 0), 0);
  const totalUnits = (riders || []).reduce((n, r) => n + (r.stock_units || 0), 0);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setBusy(true);
    setError("");
    const res = await fetch("/api/riders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        store: storeSlug,
        rider: { id: draft.id, name: draft.name, phone: draft.phone, city: draft.city, default_fee: Number(draft.default_fee) || 0, member_email: draft.member_email, ...(isDirection ? { agency_email: draft.agency_email } : {}) },
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok || !data.success) return setError(data.error || "Enregistrement impossible.");
    setDraft(null);
    void load();
  };

  const toggle = async (r: RiderRow) => {
    await fetch("/api/riders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ store: storeSlug, rider: { ...r, active: !r.active } }),
    });
    void load();
  };

  const remove = async (r: RiderRow) => {
    if (!window.confirm(`Supprimer le livreur ${r.name} ? Les commandes déjà livrées sont conservées.`)) return;
    await fetch(`/api/riders?store=${encodeURIComponent(storeSlug)}&id=${r.id}`, { method: "DELETE" });
    void load();
  };

  const input = "w-full h-11 px-3 rounded-xl border border-black/10 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-black/20";

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-20">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-[#111111] flex items-center gap-2">
            <Truck className="w-5 h-5" /> Livreurs
          </h1>
          <p className="text-xs text-[#666660] mt-0.5">Vos livreurs, leur tarif par course et leurs livraisons.</p>
        </div>
        {isDirection && (
        <button
          type="button"
          onClick={() => setDraft({ ...EMPTY })}
          className="h-10 px-4 rounded-xl bg-[#0B0B0F] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Ajouter
        </button>
        )}
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">{error}</div>}

      {riders && riders.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-[20px] border border-black/[0.08] bg-white p-4">
            <div className="text-[11px] text-[#666660] flex items-center gap-1.5"><Wallet className="w-3.5 h-3.5" /> CA des livreurs</div>
            <div className="text-lg font-extrabold text-[#111111] mt-1">{money(totalRevenue)}</div>
            <div className="text-[11px] text-[#666660]">gain par client réellement livré</div>
          </div>
          <div className="rounded-[20px] border border-black/[0.08] bg-white p-4">
            <div className="text-[11px] text-[#666660] flex items-center gap-1.5"><Boxes className="w-3.5 h-3.5" /> Stock chez les livreurs</div>
            <div className="text-lg font-extrabold text-[#111111] mt-1">{totalUnits} unité{totalUnits > 1 ? "s" : ""}</div>
            <div className="text-[11px] text-[#666660]">hors entrepôt</div>
          </div>
        </div>
      )}

      {draft && (
        <form onSubmit={save} className="rounded-[20px] border border-black/[0.08] bg-[#FAF8F5] p-4 space-y-3">
          <h2 className="text-sm font-bold">{draft.id ? "Modifier le livreur" : "Nouveau livreur"}</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <input className={input} placeholder="Nom *" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} required />
            <input className={input} placeholder="Téléphone avec indicatif * (+22890…)" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} required inputMode="tel" />
            <input className={input} placeholder="Ville / zone" value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })} />
            <select className={input} value={draft.member_email} onChange={(e) => setDraft({ ...draft, member_email: e.target.value })} aria-label="Compte de connexion">
              <option value="">Compte de connexion : non lié</option>
              {accounts.map((a) => (
                <option key={a.email} value={a.email}>{a.name ? `${a.name} · ` : ""}{a.email}</option>
              ))}
            </select>
            {isDirection && (
              <select className={input} value={draft.agency_email} onChange={(e) => setDraft({ ...draft, agency_email: e.target.value })} aria-label="Agence">
                <option value="">Agence : aucune</option>
                {agencies.map((a) => (
                  <option key={a.email} value={a.email}>{a.name ? `${a.name} · ` : ""}{a.email}</option>
                ))}
              </select>
            )}
            <input className={input} placeholder="Gain par client livré (FCFA)" aria-label="Gain par client livré" value={draft.default_fee} onChange={(e) => setDraft({ ...draft, default_fee: e.target.value.replace(/\D/g, "") })} inputMode="numeric" />
          </div>
          <div className="flex gap-2 justify-end">
            <button type="button" onClick={() => setDraft(null)} className="h-10 px-4 rounded-xl border border-black/10 bg-white text-xs font-bold cursor-pointer">
              Annuler
            </button>
            <button type="submit" disabled={busy} className="h-10 px-4 rounded-xl bg-[#0B0B0F] text-white text-xs font-bold cursor-pointer disabled:opacity-50">
              {busy ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </form>
      )}

      {riders === null ? (
        <div className="py-10 text-center text-sm text-[#7A7A7A] flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Chargement…
        </div>
      ) : riders.length === 0 ? (
        <div className="rounded-[20px] border border-dashed border-black/15 p-8 text-center text-sm text-[#666660]">
          Aucun livreur pour l'instant. Ajoutez le premier pour pouvoir lui affecter des commandes.
        </div>
      ) : (
        <div className="space-y-3">
          {riders.map((r) => (
            <div key={r.id} className={`rounded-[20px] border border-black/[0.08] bg-white p-4 ${r.active ? "" : "opacity-60"}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-bold text-[#111111] truncate">{r.name}</div>
                  <div className="text-xs text-[#666660] font-mono">{r.phone}</div>
                  <div className="text-xs text-[#666660] mt-0.5">
                    {r.city || "Ville non précisée"} · {money(r.default_fee)} par course{r.member_email ? ` · compte : ${r.member_email}` : ""}{isDirection && (r as RiderRow & { agency_email?: string | null }).agency_email ? ` · agence : ${(r as RiderRow & { agency_email?: string | null }).agency_email}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <a
                    href={whatsappLink(r.phone, `Bonjour ${r.name},`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-lg text-emerald-700 hover:bg-emerald-50"
                    aria-label="Écrire sur WhatsApp"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </a>
                  {isDirection && (
                    <>
                  <button type="button" aria-label="Modifier" onClick={() => setDraft({ id: r.id, name: r.name, phone: r.phone, city: r.city || "", default_fee: String(r.default_fee), member_email: r.member_email || "", agency_email: (r as RiderRow & { agency_email?: string | null }).agency_email || "" })} className="p-2 rounded-lg hover:bg-[#F4F4F0] cursor-pointer">
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button type="button" aria-label="Supprimer" onClick={() => remove(r)} className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer">
                    <Trash2 className="w-4 h-4" />
                  </button>
                    </>
                  )}
                </div>
              </div>
              <div className="mt-3 rounded-xl bg-[#FAF8F5] px-3 py-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                <span className="text-[#555550]">CA : <b className="text-[#111111] text-sm">{money(r.revenue || 0)}</b> <span className="text-[#888880]">({r.delivered_count} × {money(r.default_fee)})</span></span>
                <span className="flex items-center gap-1 whitespace-nowrap font-semibold text-[#0B0B0F]">
                  <Boxes className="w-3.5 h-3.5" /> Stock chez lui : {r.stock_units || 0}
                </span>
              </div>
              {/* Section stock de ce livreur : toujours visible, séparée des courses */}
              <RiderStockPanel
                storeSlug={storeSlug}
                rider={r}
                canEdit={isDirection}
                products={products}
                lines={stock.filter((l) => l.rider_id === r.id)}
                moves={moves.filter((m) => m.rider_id === r.id).slice(0, 8)}
                onMove={moveStock}
              />
              <div className="mt-3 flex items-center justify-between gap-3 text-xs">
                <div className="flex gap-3 text-[#555550]">
                  <span><b className="text-[#111111]">{r.active_count}</b> en cours</span>
                  <span><b className="text-emerald-700">{r.delivered_count}</b> livrées</span>
                  <span><b className="text-rose-600">{r.failed_count}</b> échecs</span>
                </div>
                {isDirection && (
                <button type="button" onClick={() => toggle(r)} className="px-3 h-8 rounded-lg border border-black/10 font-semibold cursor-pointer">
                  {r.active ? "Désactiver" : "Réactiver"}
                </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function RiderStockPanel({ storeSlug, rider, canEdit, products, lines, moves, onMove }: {
  storeSlug: string;
  rider: RiderRow;
  canEdit: boolean;
  products: StockProduct[];
  lines: StockLine[];
  moves: StockMove[];
  onMove: (riderId: string, productId: string, mode: "assign" | "return" | "set", qty: number) => Promise<string | null>;
}) {
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState("1");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const field = "h-11 px-3 rounded-xl border border-black/10 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-black/20";
  const chosen = products.find((p) => p.id === productId);

  const run = async (mode: "assign" | "return" | "set", pid: string, n: number) => {
    setBusy(true);
    setErr("");
    const e = await onMove(rider.id, pid, mode, n);
    setBusy(false);
    if (e) setErr(e);
    return !e;
  };

  return (
    <div className="mt-3 rounded-xl border border-black/[0.08] bg-[#FAF8F5] p-3 space-y-3">
      <div className="text-xs font-bold text-[#111111] flex items-center gap-1.5"><Boxes className="w-3.5 h-3.5" /> Stock de {rider.name} · {lines.reduce((n, l) => n + l.qty, 0)} unité{lines.reduce((n, l) => n + l.qty, 0) > 1 ? "s" : ""}</div>
      {lines.length === 0 ? (
        <p className="text-xs text-[#666660]">Aucun stock attribué pour l'instant.</p>
      ) : (
        <ul className="divide-y divide-black/[0.06]">
          {lines.map((l) => (
            <li key={l.product_id} className="py-2 flex items-center justify-between gap-2 text-sm">
              <span className="min-w-0 truncate">{l.title}</span>
              <span className="flex items-center gap-2 shrink-0">
                <b className="tabular-nums">{l.qty}</b>
                {canEdit && (
                  <button type="button" disabled={busy} onClick={() => run("return", l.product_id, l.qty)} className="h-8 px-2.5 rounded-lg border border-black/10 text-xs font-semibold cursor-pointer disabled:opacity-50">
                    Tout reprendre
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {canEdit && (
        <form
          className="flex flex-col sm:flex-row gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const n = Math.max(0, Math.round(Number(qty) || 0));
            if (!productId || n < 1) return setErr("Choisissez un produit et une quantité.");
            if (await run("assign", productId, n)) { setQty("1"); }
          }}
        >
          <select className={`${field} flex-1 min-w-0`} value={productId} onChange={(e) => setProductId(e.target.value)} aria-label="Produit à attribuer">
            <option value="">Produit à attribuer…</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.title} (entrepôt : {p.warehouse})</option>
            ))}
          </select>
          <input className={`${field} w-full sm:w-24`} value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ""))} inputMode="numeric" aria-label="Quantité" />
          <button type="submit" disabled={busy} className="h-11 px-4 rounded-xl bg-[#0B0B0F] text-white text-xs font-bold cursor-pointer disabled:opacity-50">
            {busy ? "Enregistrement…" : "Enregistrer"}
          </button>
        </form>
      )}
      {canEdit && products.every((p) => p.warehouse <= 0) && (
        <p className="text-xs text-[#666660] rounded-lg bg-white border border-black/[0.06] px-3 py-2">
          Aucun produit n'est disponible à l'entrepôt pour l'instant. Ajoutez du stock dans la page{" "}
          <a href={`/app/${storeSlug}/stock`} className="font-semibold text-[#0B0B0F] underline">Stock</a>, puis attribuez-le ici.
        </p>
      )}
      {canEdit && chosen && <p className="text-[11px] text-[#666660]">Disponible à l'entrepôt : {chosen.warehouse} sur {chosen.total} au total.</p>}
      {err && <p className="text-xs font-semibold text-rose-700">{err}</p>}

      {moves.length > 0 && (
        <div>
          <div className="text-[11px] font-semibold text-[#666660] mb-1">Derniers mouvements</div>
          <ul className="space-y-1">
            {moves.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2 text-xs text-[#555550]">
                <span className="min-w-0 truncate">{KIND_LABEL[m.kind] || m.kind}{m.reference ? ` ${m.reference}` : ""} : {m.title}</span>
                <span className={`font-bold tabular-nums shrink-0 ${m.delta < 0 ? "text-rose-600" : "text-emerald-700"}`}>{m.delta > 0 ? "+" : ""}{m.delta}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
