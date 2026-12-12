"use client";

import { useState } from "react";
import {
  normalizeBlocks,
  type ProductBlock,
} from "@/components/storefront/product/ProductBlocks";

/**
 * Éditeur des blocs de la fiche produit.
 * Les blocs par défaut sont préremplis depuis la description (aucun chiffre, avis ou allégation n'est ajouté).
 * Le bouton « Enregistrer » est indépendant du bouton de publication du produit.
 */

type Row = { k: number; b: ProductBlock };

let rowSeq = 0;
const toRows = (list: ProductBlock[]): Row[] => list.map((b) => ({ k: ++rowSeq, b }));

const TYPE_LABELS: Record<ProductBlock["type"], string> = {
  text: "Texte",
  bullets: "Liste à puces",
  image_text: "Image + texte",
  benefits: "Bénéfices (grille)",
  accordion: "Questions (accordéon)",
  banner: "Bannière",
};

function emptyBlock(type: ProductBlock["type"]): ProductBlock {
  switch (type) {
    case "text":
      return { type, title: "", body: "" };
    case "bullets":
      return { type, title: "", items: [""] };
    case "image_text":
      return { type, title: "", body: "", image: "", side: "left" };
    case "benefits":
      return { type, title: "", items: [{ title: "", text: "" }] };
    case "accordion":
      return { type, title: "Questions fréquentes", items: [{ question: "", answer: "" }] };
    case "banner":
      return { type, title: "", text: "" };
  }
}

/** Texte brut d'une description HTML (sans balises ni entités). */
export function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Blocs par défaut : la présentation reprend la description, le reste est à compléter par la boutique. */
export function defaultBlocks(description: string): ProductBlock[] {
  return [
    { type: "text", title: "Présentation", body: stripHtml(description || "") },
    { type: "benefits", title: "Bénéfices", items: [{ title: "", text: "" }] },
    { type: "accordion", title: "Questions fréquentes", items: [{ question: "", answer: "" }] },
  ];
}

const inputCls =
  "w-full rounded-xl border border-[#E6E0D4] bg-white px-3 py-2 text-sm text-[#1A1A1A] outline-none focus:border-[#0B4A14]";
const smallBtn =
  "rounded-lg border border-[#E6E0D4] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1A1A1A] hover:bg-[#FAFAF9] disabled:opacity-40";

type Props = {
  storeSlug: string;
  productSlug: string;
  initialBlocks?: unknown;
  description: string;
};

export function ProductBlocksEditor({ storeSlug, productSlug, initialBlocks, description }: Props) {
  const [rows, setRows] = useState<Row[]>(() => {
    const saved = normalizeBlocks(initialBlocks);
    return toRows(saved.length ? saved : defaultBlocks(description));
  });
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ kind: "ok" | "err"; msg: string } | null>(null);

  const setBlock = (i: number, b: ProductBlock) =>
    setRows((r) => r.map((row, idx) => (idx === i ? { ...row, b } : row)));

  const move = (i: number, dir: -1 | 1) =>
    setRows((r) => {
      const j = i + dir;
      if (j < 0 || j >= r.length) return r;
      const next = [...r];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const remove = (i: number) => setRows((r) => r.filter((_, idx) => idx !== i));

  const add = (type: ProductBlock["type"]) => setRows((r) => [...r, { k: ++rowSeq, b: emptyBlock(type) }]);

  async function save() {
    setStatus(null);
    if (!productSlug) {
      setStatus({
        kind: "err",
        msg: "Enregistrez d'abord le produit (bouton de publication), puis revenez enregistrer les blocs.",
      });
      return;
    }
    // Nettoyage côté client : les blocs vides ou mal formés sont retirés, comme sur la fiche publique.
    const blocks = normalizeBlocks(rows.map((r) => r.b));
    setSaving(true);
    try {
      const res = await fetch("/api/products/blocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storeSlug, productSlug, blocks }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        setStatus({ kind: "ok", msg: "Blocs enregistrés. Ils apparaissent sur la fiche produit." });
      } else {
        setStatus({ kind: "err", msg: data?.error || "Enregistrement impossible." });
      }
    } catch {
      setStatus({ kind: "err", msg: "Connexion impossible. Réessayez." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-8 space-y-4 border-t border-[#E6E0D4] pt-6">
      <div>
        <h3 className="text-sm font-semibold text-[#1A1A1A]">Fiche produit en blocs</h3>
        <p className="mt-0.5 text-xs text-[#7A7A7A]">
          Chaque bloc s'affiche dans l'ordre sur la fiche. Les champs vides ne sont pas affichés.
        </p>
      </div>

      {rows.length === 0 && (
        <p className="rounded-xl border border-dashed border-[#E6E0D4] p-4 text-center text-xs text-[#7A7A7A]">
          Aucun bloc. Ajoutez-en un ci-dessous.
        </p>
      )}

      {rows.map((row, i) => (
        <div key={row.k} className="space-y-3 rounded-2xl border border-[#E6E0D4] bg-[#FAFAF9] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#0B4A14]">
              {i + 1}. {TYPE_LABELS[row.b.type]}
            </span>
            <div className="flex gap-1.5">
              <button type="button" className={smallBtn} onClick={() => move(i, -1)} disabled={i === 0}>
                Monter
              </button>
              <button
                type="button"
                className={smallBtn}
                onClick={() => move(i, 1)}
                disabled={i === rows.length - 1}
              >
                Descendre
              </button>
              <button type="button" className={smallBtn} onClick={() => remove(i)}>
                Supprimer
              </button>
            </div>
          </div>
          <BlockFields b={row.b} onChange={(b) => setBlock(i, b)} />
        </div>
      ))}

      <div className="flex flex-wrap gap-2">
        {(Object.keys(TYPE_LABELS) as ProductBlock["type"][]).map((t) => (
          <button key={t} type="button" className={smallBtn} onClick={() => add(t)}>
            + {TYPE_LABELS[t]}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="rounded-xl bg-[#0B4A14] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {saving ? "Enregistrement…" : "Enregistrer les blocs"}
        </button>
        {status && (
          <p className={`text-xs ${status.kind === "ok" ? "text-[#0B4A14]" : "text-red-600"}`} role="status">
            {status.msg}
          </p>
        )}
      </div>
    </div>
  );
}

function BlockFields({ b, onChange }: { b: ProductBlock; onChange: (b: ProductBlock) => void }) {
  switch (b.type) {
    case "text":
      return (
        <div className="space-y-2">
          <input className={inputCls} placeholder="Titre (facultatif)" value={b.title || ""} onChange={(e) => onChange({ ...b, title: e.target.value })} />
          <textarea className={inputCls} rows={5} placeholder="Texte" value={b.body} onChange={(e) => onChange({ ...b, body: e.target.value })} />
        </div>
      );

    case "bullets":
      return (
        <div className="space-y-2">
          <input className={inputCls} placeholder="Titre (facultatif)" value={b.title || ""} onChange={(e) => onChange({ ...b, title: e.target.value })} />
          {b.items.map((item, idx) => (
            <div key={idx} className="flex gap-2">
              <input
                className={inputCls}
                placeholder="Point"
                value={item}
                onChange={(e) => onChange({ ...b, items: b.items.map((x, j) => (j === idx ? e.target.value : x)) })}
              />
              <button type="button" className={smallBtn} onClick={() => onChange({ ...b, items: b.items.filter((_, j) => j !== idx) })}>
                ×
              </button>
            </div>
          ))}
          <button type="button" className={smallBtn} onClick={() => onChange({ ...b, items: [...b.items, ""] })}>
            + Ajouter un point
          </button>
        </div>
      );

    case "image_text":
      return (
        <div className="space-y-2">
          <input className={inputCls} placeholder="Titre (facultatif)" value={b.title || ""} onChange={(e) => onChange({ ...b, title: e.target.value })} />
          <textarea className={inputCls} rows={4} placeholder="Texte" value={b.body} onChange={(e) => onChange({ ...b, body: e.target.value })} />
          <input className={inputCls} placeholder="Adresse de l'image (https://…)" value={b.image || ""} onChange={(e) => onChange({ ...b, image: e.target.value })} />
          <select className={inputCls} value={b.side || "left"} onChange={(e) => onChange({ ...b, side: e.target.value === "right" ? "right" : "left" })}>
            <option value="left">Image à gauche</option>
            <option value="right">Image à droite</option>
          </select>
        </div>
      );

    case "benefits":
      return (
        <div className="space-y-2">
          <input className={inputCls} placeholder="Titre (facultatif)" value={b.title || ""} onChange={(e) => onChange({ ...b, title: e.target.value })} />
          {b.items.map((item, idx) => (
            <div key={idx} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <input
                className={inputCls}
                placeholder="Bénéfice"
                value={item.title}
                onChange={(e) => onChange({ ...b, items: b.items.map((x, j) => (j === idx ? { ...x, title: e.target.value } : x)) })}
              />
              <input
                className={inputCls}
                placeholder="Précision (facultatif)"
                value={item.text || ""}
                onChange={(e) => onChange({ ...b, items: b.items.map((x, j) => (j === idx ? { ...x, text: e.target.value } : x)) })}
              />
              <button type="button" className={smallBtn} onClick={() => onChange({ ...b, items: b.items.filter((_, j) => j !== idx) })}>
                ×
              </button>
            </div>
          ))}
          <button type="button" className={smallBtn} onClick={() => onChange({ ...b, items: [...b.items, { title: "", text: "" }] })}>
            + Ajouter un bénéfice
          </button>
        </div>
      );

    case "accordion":
      return (
        <div className="space-y-2">
          <input className={inputCls} placeholder="Titre (facultatif)" value={b.title || ""} onChange={(e) => onChange({ ...b, title: e.target.value })} />
          {b.items.map((item, idx) => (
            <div key={idx} className="space-y-2 rounded-xl border border-[#E6E0D4] bg-white p-3">
              <input
                className={inputCls}
                placeholder="Question"
                value={item.question}
                onChange={(e) => onChange({ ...b, items: b.items.map((x, j) => (j === idx ? { ...x, question: e.target.value } : x)) })}
              />
              <textarea
                className={inputCls}
                rows={3}
                placeholder="Réponse"
                value={item.answer}
                onChange={(e) => onChange({ ...b, items: b.items.map((x, j) => (j === idx ? { ...x, answer: e.target.value } : x)) })}
              />
              <button type="button" className={smallBtn} onClick={() => onChange({ ...b, items: b.items.filter((_, j) => j !== idx) })}>
                Supprimer la question
              </button>
            </div>
          ))}
          <button type="button" className={smallBtn} onClick={() => onChange({ ...b, items: [...b.items, { question: "", answer: "" }] })}>
            + Ajouter une question
          </button>
        </div>
      );

    case "banner":
      return (
        <div className="space-y-2">
          <input className={inputCls} placeholder="Titre de la bannière" value={b.title} onChange={(e) => onChange({ ...b, title: e.target.value })} />
          <input className={inputCls} placeholder="Texte (facultatif)" value={b.text || ""} onChange={(e) => onChange({ ...b, text: e.target.value })} />
        </div>
      );
  }
}

export default ProductBlocksEditor;
