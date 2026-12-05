"use client";

import React, { useEffect, useState } from "react";
import { useApp } from "@/components/layout/app-shell";
import { STORE_THEMES } from "@/lib/store-themes";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Eye, FilePlus2, FileText, LayoutTemplate, Settings2, ShoppingBag } from "lucide-react";

interface PageRow {
  id: string;
  published: boolean;
}


/** Bibliothèque de thèmes : choisir le thème de la vitrine de cette boutique. */
function ThemeLibrary({ storeSlug }: { storeSlug: string }) {
  const [current, setCurrent] = useState<string>("minimal");
  const [saving, setSaving] = useState<string>("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    fetch(`/api/shop-home?store=${encodeURIComponent(storeSlug)}`)
      .then((r) => r.json())
      .then((d) => {
        const t = d?.config?.theme;
        if (typeof t === "string") setCurrent(t);
      })
      .catch(() => undefined);
  }, [storeSlug]);

  const apply = async (id: string) => {
    setSaving(id);
    setMessage("");
    try {
      const r = await fetch("/api/stores/home", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ store: storeSlug, config: { theme: id } }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d?.success) {
        setCurrent(id);
        setMessage("Thème appliqué à la vitrine.");
      } else {
        setMessage("Le thème n'a pas pu être enregistré.");
      }
    } catch {
      setMessage("Le thème n'a pas pu être enregistré.");
    } finally {
      setSaving("");
    }
  };

  return (
    <section className="rounded-[24px] border border-black/[0.08] bg-white p-5 sm:p-6 shadow-2xs space-y-4">
      <div>
        <h2 className="text-lg font-bold text-[#0B0B0F]">Thème de la boutique</h2>
        <p className="text-sm text-[#55555F]">Choisissez le style de votre vitrine. La couleur de vos boutons ne change pas.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {STORE_THEMES.map((t) => {
          const on = current === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => apply(t.id)}
              disabled={saving !== ""}
              aria-pressed={on}
              className={`group rounded-2xl border-2 p-3 text-left transition-transform duration-200 hover:-translate-y-0.5 disabled:opacity-60 ${on ? "border-[#0B0B0F]" : "border-black/[0.08]"}`}
            >
              <div className="relative h-24 overflow-hidden rounded-xl" style={{ background: t.preview.bg }}>
                <span className="absolute left-3 top-3 h-3 w-12 rounded-full" style={{ background: t.preview.ink }} />
                <span className="absolute bottom-3 left-3 h-6 w-16 rounded-full" style={{ background: t.preview.accent }} />
                <span className="absolute bottom-3 right-3 h-6 w-6 rounded-full border-2" style={{ borderColor: t.preview.ink }} />
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#0B0B0F]">{t.name}</span>
                {on && <span className="rounded-full bg-[#0B0B0F] px-2 py-0.5 text-[11px] font-semibold text-white">Actif</span>}
                {saving === t.id && <span className="text-[11px] text-[#55555F]">…</span>}
              </div>
              <p className="mt-0.5 text-xs text-[#55555F]">{t.description}</p>
            </button>
          );
        })}
      </div>
      {message && <p role="status" className="text-sm text-[#0B0B0F]">{message}</p>}
    </section>
  );
}

export function StorefrontHub({ storeSlug }: { storeSlug: string }) {
  const { activeStore } = useApp();
  const codFormTitle = `${activeStore?.name || storeSlug} COD Form`;
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab");
  const [pages, setPages] = useState<PageRow[] | null>(null);
  const base = `/app/${storeSlug}/boutique-en-ligne`;

  // Les anciens liens « ?tab=… » ouvrent directement l'éditeur sur le bon onglet
  useEffect(() => {
    if (tab) router.replace(`${base}/editeur?tab=${encodeURIComponent(tab)}`);
  }, [tab, base, router]);

  useEffect(() => {
    fetch(`/api/pages?store=${encodeURIComponent(storeSlug)}`)
      .then((r) => r.json())
      .then((d) => setPages(d?.success ? d.pages : []))
      .catch(() => setPages([]));
  }, [storeSlug]);

  const total = pages?.length ?? 0;
  const published = pages?.filter((p) => p.published).length ?? 0;

  return (
    <div className="space-y-6 pb-24">
      <div>
        <h1 className="text-3xl sm:text-4xl font-black text-[#111111] tracking-tight">
          Boutique <span className="font-light italic text-[#666660]">· en ligne</span>
        </h1>
        <p className="text-xs text-[#666660] mt-1">Gérez le design et le contenu de votre vitrine</p>
      </div>

      <ThemeLibrary storeSlug={storeSlug} />
      <div className="rounded-[24px] bg-[#0B0B0F] p-6 sm:p-8 text-white shadow-md flex items-center justify-between gap-4 overflow-hidden">
        <div className="space-y-4 min-w-0">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-[#c8f26b]">Personnalisez votre store</h2>
            <p className="text-xs sm:text-sm text-white/80 mt-1">Modifiez le design et le thème de votre page d&apos;accueil</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`${base}/studio/home`}
              className="min-h-[40px] px-4 rounded-xl bg-[#c8f26b] text-[#111111] text-xs font-bold inline-flex items-center gap-2 hover:brightness-95"
            >
              <LayoutTemplate className="h-4 w-4" />
              Ouvrir l&apos;éditeur
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href={`${base}/pages?new=1`}
              className="min-h-[40px] px-4 rounded-xl border border-white/25 text-xs font-bold inline-flex items-center gap-2 hover:bg-white/10"
            >
              <FilePlus2 className="h-4 w-4" />
              Créer une page
            </Link>
            <a
              href={`/boutique/${storeSlug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-4 rounded-xl border border-white/25 text-xs font-bold inline-flex items-center gap-2 hover:bg-white/10"
            >
              <Eye className="h-4 w-4" />
              Prévisualiser
            </a>
          </div>
        </div>
        <div className="hidden sm:flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-white/10">
          <LayoutTemplate className="h-10 w-10 text-[#c8f26b]" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-[24px] border border-black/[0.08] bg-white p-5 sm:p-6 shadow-2xs space-y-4">
          <div className="h-10 w-10 rounded-xl bg-emerald-50 flex items-center justify-center">
            <FileText className="h-5 w-5 text-emerald-700" />
          </div>
          <div>
            <h3 className="text-base font-black text-[#111111]">Pages</h3>
            <p className="text-xs text-[#666660]">Gérez toutes les pages de votre store</p>
          </div>
          <dl className="text-xs font-mono text-[#666660] space-y-2">
            <div className="flex justify-between"><dt>Total pages</dt><dd className="font-bold text-[#111111]">{pages === null ? "…" : total}</dd></div>
            <div className="flex justify-between"><dt>Publiées</dt><dd className="font-bold text-[#111111]">{pages === null ? "…" : published}</dd></div>
          </dl>
          <Link href={`${base}/pages`} className="min-h-[40px] w-full px-3 rounded-xl border border-black/[0.1] text-xs font-bold inline-flex items-center gap-2 hover:bg-[#FAF8F5]">
            <FileText className="h-4 w-4" /> Gérer les pages
          </Link>
        </div>

        <div className="rounded-[24px] border border-black/[0.08] bg-white p-5 sm:p-6 shadow-2xs space-y-4">
          <div className="h-10 w-10 rounded-xl bg-emerald-50 flex items-center justify-center">
            <ShoppingBag className="h-5 w-5 text-emerald-700" />
          </div>
          <div>
            <h3 className="text-base font-black text-[#111111]">{codFormTitle}</h3>
            <p className="text-xs text-[#666660]">Personnalisez les champs et le bouton de commande</p>
          </div>
          <ul className="text-xs text-[#111111] space-y-2">
            <li className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />Collecter les informations client</li>
            <li className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />Personnaliser les champs</li>
          </ul>
          <Link href={`${base}/formulaire`} className="min-h-[40px] w-full px-3 rounded-xl border border-black/[0.1] text-xs font-bold inline-flex items-center gap-2 hover:bg-[#FAF8F5]">
            <Settings2 className="h-4 w-4" /> Personnaliser
          </Link>
        </div>
      </div>
    </div>
  );
}
