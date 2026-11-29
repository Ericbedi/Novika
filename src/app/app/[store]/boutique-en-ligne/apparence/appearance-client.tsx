"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowUp, ExternalLink, ImagePlus, Trash2 } from "lucide-react";
import { ImagePicker } from "@/components/media/ImagePicker";
import { SUGGESTED_PRIMARIES, storefrontPaletteVars, readableOn } from "@/lib/storefront-palette";
import { HOME_FONTS, storefrontFontStack, type HomeConfig } from "@/lib/storefront-home-config";

const FONT_LABELS: Record<string, string> = {
  "Playfair Display": "Élégante (serif)",
  Inter: "Moderne (Inter)",
  Poppins: "Arrondie (Poppins)",
  Montserrat: "Géométrique (Montserrat)",
  "Plus Jakarta Sans": "Douce (Jakarta)",
};

const PRESETS = [
  { name: "Élégant", fontFamily: "Playfair Display", primary: "#2B2A26", background: "#FFFFFF" },
  { name: "Moderne", fontFamily: "Inter", primary: "#1F3A26", background: "#FFFFFF" },
  { name: "Chaleureux", fontFamily: "Poppins", primary: "#B45309", background: "#FFFBF5" },
];

export function AppearanceClient({ storeSlug }: { storeSlug: string }) {
  const [cfg, setCfg] = useState<HomeConfig>({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [picker, setPicker] = useState<
    | { kind: "banner"; id: string; field: "imageUrl" | "mobileImageUrl" }
    | { kind: "story" }
    | { kind: "logo" }
    | null
  >(null);

  useEffect(() => {
    fetch(`/api/shop-home?store=${encodeURIComponent(storeSlug)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => d?.config && setCfg(d.config))
      .catch(() => {});
  }, [storeSlug]);

  const font = cfg.typography?.fontFamily || "Inter";
  const primary = cfg.colors?.primary || "#111111";
  const background = cfg.colors?.background || "#FFFFFF";
  const ann = cfg.announcementBar || {};

  const set = (patch: Partial<HomeConfig>) => setCfg((c) => ({ ...c, ...patch }));
  const banners = cfg.banners || [];
  const reviews = cfg.bannerReviews || [];
  const setReviews = (next: NonNullable<HomeConfig["bannerReviews"]>) => set({ bannerReviews: next });
  const addReview = () => {
    if (reviews.length >= 10) return;
    setReviews([...reviews, { id: `rv_${Date.now().toString(36)}`, text: "" }]);
  };
  const setBanners = (next: NonNullable<HomeConfig["banners"]>) => set({ banners: next });
  const addBanner = () => {
    if (banners.length >= 5) return;
    const id = `bn_${Date.now().toString(36)}`;
    setBanners([...banners, { id, imageUrl: "" }]);
    setPicker({ kind: "banner", id, field: "imageUrl" });
  };
  const moveBanner = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= banners.length) return;
    const next = [...banners];
    [next[i], next[j]] = [next[j], next[i]];
    setBanners(next);
  };
  const storyImage = (cfg.sections?.sec_brand_story?.content?.imageUrl as string | undefined) || "";

  function onPicked(url: string) {
    if (!picker) return;
    if (picker.kind === "banner") setBanners(banners.map((b) => (b.id === picker.id ? { ...b, [picker.field]: url } : b)));
    if (picker.kind === "story") set({ sections: { ...cfg.sections, sec_brand_story: { ...cfg.sections?.sec_brand_story, content: { ...cfg.sections?.sec_brand_story?.content, imageUrl: url } } } });
    if (picker.kind === "logo") set({ header: { ...cfg.header, logoUrl: url } });
    setPicker(null);
  }

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      const r = await fetch("/api/stores/home", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ store: storeSlug, config: cfg }),
      });
      const d = await r.json();
      setMsg(d?.success ? { ok: true, text: "Enregistré. Votre vitrine est à jour sur mobile et navigateur." } : { ok: false, text: d?.error || "Enregistrement impossible." });
    } catch {
      setMsg({ ok: false, text: "Enregistrement impossible." });
    } finally {
      setSaving(false);
    }
  }

  const input = "w-full min-h-[44px] px-3 py-2 text-base sm:text-sm rounded-xl border border-black/[0.1] bg-white focus:outline-none focus:border-black/30";

  return (
    <div className="space-y-6 pb-24 max-w-2xl">
      <Link href={`/app/${storeSlug}/boutique-en-ligne`} className="inline-flex items-center gap-1.5 text-xs font-bold text-[#666660] hover:text-[#111111]">
        <ArrowLeft className="h-3.5 w-3.5" /> Boutique en ligne
      </Link>
      <div>
        <h1 className="text-2xl font-black text-[#111111]">Apparence de la vitrine</h1>
        <p className="text-xs text-[#666660]">Bannières, logo, police, couleurs et bandeau d&apos;annonce de votre page d&apos;accueil.</p>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-black uppercase tracking-wide text-[#666660]">Bannières d&apos;accueil ({banners.filter((b) => b.imageUrl).length}/5)</h2>
          <button type="button" onClick={addBanner} disabled={banners.length >= 5} className="min-h-[40px] px-3 rounded-xl bg-[#111111] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer">
            <ImagePlus className="h-4 w-4" /> Ajouter une bannière
          </button>
        </div>
        <p className="text-[11px] text-[#666660]">Images affichées en haut de l&apos;accueil, en défilement automatique. Format conseillé : 1920×700 pour l&apos;ordinateur, 1080×1350 pour le mobile (facultatif).</p>
        {banners.length === 0 && <div className="rounded-2xl border border-dashed border-black/[0.15] p-6 text-center text-xs text-[#666660]">Aucune bannière. Ajoutez votre première image.</div>}
        {banners.map((b, i) => (
          <div key={b.id} className="rounded-2xl border border-black/[0.08] bg-white p-3 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              {(["imageUrl", "mobileImageUrl"] as const).map((f) => (
                <button key={f} type="button" onClick={() => setPicker({ kind: "banner", id: b.id, field: f })} className="relative aspect-[16/9] rounded-xl border border-dashed border-black/[0.2] bg-[#F8F7F2] overflow-hidden flex items-center justify-center text-[11px] font-bold text-[#666660] cursor-pointer">
                  {b[f] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={b[f]} alt="" className="absolute inset-0 h-full w-full object-cover" />
                  ) : (
                    <span className="px-2 text-center">{f === "imageUrl" ? "Image ordinateur" : "Image mobile (facultatif)"}</span>
                  )}
                </button>
              ))}
            </div>
            <input className={input} placeholder="Lien au clic (facultatif, ex : /boutique/ma-boutique/catalogue)" value={b.linkUrl ?? ""} onChange={(e) => setBanners(banners.map((x) => (x.id === b.id ? { ...x, linkUrl: e.target.value } : x)))} />
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => moveBanner(i, -1)} className="h-10 w-10 inline-flex items-center justify-center rounded-lg hover:bg-black/5 cursor-pointer" aria-label="Monter"><ArrowUp className="h-4 w-4" /></button>
              <button type="button" onClick={() => moveBanner(i, 1)} className="h-10 w-10 inline-flex items-center justify-center rounded-lg hover:bg-black/5 cursor-pointer" aria-label="Descendre"><ArrowDown className="h-4 w-4" /></button>
              <button type="button" onClick={() => setBanners(banners.filter((x) => x.id !== b.id))} className="ml-auto h-10 px-3 inline-flex items-center gap-1.5 rounded-lg text-rose-600 text-xs font-bold hover:bg-rose-50 cursor-pointer"><Trash2 className="h-4 w-4" /> Supprimer</button>
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        <h2 className="text-xs font-black uppercase tracking-wide text-[#666660]">Autres images</h2>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={() => setPicker({ kind: "logo" })} className="relative aspect-[16/9] rounded-xl border border-dashed border-black/[0.2] bg-white overflow-hidden flex items-center justify-center text-[11px] font-bold text-[#666660] cursor-pointer">
            {cfg.header?.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={cfg.header.logoUrl} alt="" className="absolute inset-0 h-full w-full object-contain p-3" />
            ) : (
              <span className="px-2 text-center">Logo de la boutique</span>
            )}
          </button>
          <button type="button" onClick={() => setPicker({ kind: "story" })} className="relative aspect-[16/9] rounded-xl border border-dashed border-black/[0.2] bg-white overflow-hidden flex items-center justify-center text-[11px] font-bold text-[#666660] cursor-pointer">
            {storyImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={storyImage} alt="" className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <span className="px-2 text-center">Image « Notre histoire »</span>
            )}
          </button>
        </div>
      </div>

      <div className="space-y-2">
        <h2 className="text-xs font-black uppercase tracking-wide text-[#666660]">Styles prêts à l&apos;emploi</h2>
        <div className="grid grid-cols-3 gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.name}
              type="button"
              onClick={() => set({ typography: { fontFamily: p.fontFamily, headingFont: p.fontFamily }, colors: { ...cfg.colors, primary: p.primary, background: p.background } })}
              className="rounded-2xl border border-black/[0.1] bg-white p-3 text-left hover:border-black/30 cursor-pointer"
            >
              <span className="block text-base font-bold" style={{ fontFamily: storefrontFontStack(p.fontFamily), color: p.primary }}>Aa</span>
              <span className="block text-[11px] font-bold mt-1">{p.name}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <h2 className="text-xs font-black uppercase tracking-wide text-[#666660]">Police</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {HOME_FONTS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => set({ typography: { fontFamily: f, headingFont: f } })}
              className={`rounded-2xl border p-3 text-left cursor-pointer ${font === f ? "border-emerald-600 bg-emerald-50" : "border-black/[0.1] bg-white"}`}
            >
              <span className="block text-lg font-bold" style={{ fontFamily: storefrontFontStack(f) }}>Le confort que vous méritez</span>
              <span className="block text-[11px] text-[#666660]">{FONT_LABELS[f]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-xs font-black uppercase tracking-wide text-[#666660]">Couleur principale de la boutique</h2>
        <p className="text-[11px] text-[#666660]">Choisissez la couleur de votre marque : elle s&apos;applique à la bannière défilante, aux boutons, aux choix de variantes et au formulaire de commande, sur mobile et ordinateur.</p>
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
          {SUGGESTED_PRIMARIES.map((c) => {
            const active = (cfg.colors?.primary || "").toLowerCase() === c.hex.toLowerCase();
            return (
              <button
                key={c.hex}
                type="button"
                onClick={() => set({ colors: { ...cfg.colors, primary: c.hex } })}
                aria-pressed={active}
                className={`rounded-2xl border p-2.5 text-left cursor-pointer ${active ? "border-[#111111] ring-2 ring-[#111111]/20 bg-white" : "border-black/[0.1] bg-white hover:border-black/30"}`}
              >
                <span className="block h-8 w-full rounded-lg" style={{ backgroundColor: c.hex }} />
                <span className="block text-[11px] font-bold mt-1.5">{c.name}</span>
              </button>
            );
          })}
        </div>
        <label className="text-xs font-bold flex items-center gap-3">
          <span>Ou une couleur de votre choix</span>
          <input type="color" value={primary} onChange={(e) => set({ colors: { ...cfg.colors, primary: e.target.value } })} className="h-11 w-16 rounded-xl border border-black/[0.1] bg-white p-1 cursor-pointer" />
        </label>
        <div className="rounded-2xl border border-black/[0.08] bg-white p-3 space-y-2" style={storefrontPaletteVars(primary) as React.CSSProperties}>
          <p className="text-[11px] font-bold text-[#666660]">Aperçu</p>
          <div className="rounded-lg px-3 py-2 text-xs font-semibold" style={{ backgroundColor: primary, color: readableOn(primary) }}>Bannière défilante de la boutique</div>
          <div className="rounded-full h-10 px-4 flex items-center text-sm" style={{ backgroundColor: "var(--sf-soft)", color: "var(--sf-ink)" }}>Nom et prénom</div>
          <div className="flex gap-2">
            <span className="rounded-xl border px-3 py-1.5 text-sm" style={{ borderColor: primary, backgroundColor: "var(--sf-soft)", color: "var(--sf-ink)" }}>Taille M</span>
            <span className="rounded-xl border px-3 py-1.5 text-sm" style={{ borderColor: "var(--sf-line)" }}>Taille L</span>
          </div>
          <div className="rounded-full h-11 flex items-center justify-center text-sm font-semibold" style={{ backgroundColor: primary, color: readableOn(primary) }}>Je commande cet article</div>
        </div>
        <label className="text-xs font-bold space-y-1 block">
          Fond de la page
          <input type="color" value={background} onChange={(e) => set({ colors: { ...cfg.colors, background: e.target.value } })} className="block h-11 w-full rounded-xl border border-black/[0.1] bg-white p-1 cursor-pointer" />
        </label>
      </div>

      <div className="space-y-2">
        <h2 className="text-xs font-black uppercase tracking-wide text-[#666660]">Bandeau d&apos;annonce</h2>
        <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
          <input type="checkbox" className="h-5 w-5 accent-emerald-600" checked={ann.isEnabled !== false} onChange={(e) => set({ announcementBar: { ...ann, isEnabled: e.target.checked } })} />
          Afficher le bandeau en haut de la vitrine
        </label>
        <input className={input} placeholder="Ex : Paiement à la livraison — Commandez maintenant !" value={ann.text ?? ""} onChange={(e) => set({ announcementBar: { ...ann, text: e.target.value } })} />
        <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
          <input type="checkbox" className="h-5 w-5 accent-emerald-600" checked={cfg.header?.showSearch !== false} onChange={(e) => set({ header: { ...cfg.header, showSearch: e.target.checked } })} />
          Afficher la recherche dans l&apos;en-tête
        </label>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-black uppercase tracking-wide text-[#666660]">Avis dans le bandeau ({reviews.length}/10)</h2>
          <button type="button" onClick={addReview} disabled={reviews.length >= 10} className="min-h-[40px] px-3 rounded-xl bg-[#111111] text-white text-xs font-bold disabled:opacity-40 cursor-pointer">
            Ajouter un avis
          </button>
        </div>
        <p className="text-[11px] text-[#666660]">Saisissez uniquement de vrais avis reçus de vos clients : ils défilent dans le bandeau en haut de la vitrine, avec le nom et la ville si vous les indiquez. Sans avis, le bandeau n&apos;affiche que votre annonce et vos engagements de paiement à la livraison.</p>
        {reviews.map((r, i) => (
          <div key={r.id} className="rounded-2xl border border-black/[0.08] bg-white p-3 space-y-2">
            <textarea className={`${input} min-h-[72px]`} maxLength={220} placeholder="Texte de l'avis du client" value={r.text} onChange={(e) => setReviews(reviews.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
            <div className="grid grid-cols-2 gap-2">
              <input className={input} maxLength={60} placeholder="Prénom (ex : Awa T.)" value={r.author ?? ""} onChange={(e) => setReviews(reviews.map((x, j) => (j === i ? { ...x, author: e.target.value } : x)))} />
              <input className={input} maxLength={60} placeholder="Ville" value={r.city ?? ""} onChange={(e) => setReviews(reviews.map((x, j) => (j === i ? { ...x, city: e.target.value } : x)))} />
            </div>
            <button type="button" onClick={() => setReviews(reviews.filter((_, j) => j !== i))} className="text-xs font-bold text-rose-600 cursor-pointer">Supprimer cet avis</button>
          </div>
        ))}
      </div>

      <p className="text-[11px] text-[#666660]">Les textes de la page d&apos;accueil (titre, avantages, histoire, newsletter) se modifient directement sur la vitrine avec « Modifier », ou dans l&apos;éditeur.</p>

      {msg && <p className={`text-xs font-bold ${msg.ok ? "text-emerald-700" : "text-rose-600"}`}>{msg.text}</p>}
      <div className="sticky bottom-0 z-20 -mx-4 flex flex-wrap gap-2 border-t border-black/10 bg-white/95 px-4 py-3 backdrop-blur-sm sm:mx-0 sm:rounded-2xl sm:border">
        <button type="button" disabled={saving} onClick={save} className="min-h-[48px] px-6 rounded-xl bg-emerald-600 text-white text-sm font-bold disabled:opacity-60 cursor-pointer">
          {saving ? "Enregistrement…" : "Enregistrer"}
        </button>
        <a href={`/boutique/${storeSlug}`} target="_blank" rel="noopener noreferrer" className="min-h-[48px] px-5 rounded-xl border border-black/[0.1] text-sm font-bold inline-flex items-center gap-2">
          <ExternalLink className="h-4 w-4" /> Voir la vitrine
        </a>
      </div>
      <ImagePicker
        isOpen={picker !== null}
        onClose={() => {
          if (picker?.kind === "banner") setBanners(banners.filter((b) => b.imageUrl || b.id !== picker.id));
          setPicker(null);
        }}
        onSelectImage={(d) => onPicked(d.url)}
        storeSlug={storeSlug}
        context={picker?.kind === "logo" ? "logo" : "banner"}
      />
    </div>
  );
}
