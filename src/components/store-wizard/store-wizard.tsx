"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isValidPhoneNumber } from "libphonenumber-js";
import { AlertTriangle, Check, ImagePlus, Loader2, Sparkles, X, Zap } from "lucide-react";
import {
  WIZARD_COLORS,
  WIZARD_COUNTRIES,
  WIZARD_MAIN_COUNTRY_COUNT,
  WIZARD_STYLES,
  readableTextOn,
  slugifyShopName,
  type WizardStyleKey,
} from "@/lib/store-wizard-presets";
import { uploadImageFile } from "@/lib/upload-data-images";
import { saveShopProductsList, getShopProductsRaw } from "@/lib/products-store";
import type { Product } from "@/server/data/types";
import { cn } from "@/lib/utils";
import { currencyLabel } from "@/lib/money";
import { getCountriesInSameCurrencyZone } from "@/config/countries";

const MAX_IMAGES = 5;

interface PickedImage {
  id: string;
  file: File;
  preview: string;
}

/** Réduit une image (côté navigateur) pour accélérer l'envoi sur mobile. */
async function compressImage(file: File, maxDim: number, quality: number): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const ratio = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * ratio);
    canvas.height = Math.round(bmp.height * ratio);
    canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/jpeg", quality));
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ""));
    r.onerror = () => resolve("");
    r.readAsDataURL(file);
  });
}

interface WizardHome {
  heroHeadline: string;
  heroSubheadline: string;
  heroCta: string;
  announcement: string;
  benefits: { title: string; description: string }[];
  featuredTitle: string;
  storyTitle: string;
  storyText: string;
  footerTagline: string;
}
const BENEFIT_ICONS = ["shield", "truck", "heart"];

const ACCENT = "#FFC83D";
const INK = "#2A1452";

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

type Phase = "form" | "working" | "done";

export function StoreWizard() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [phase, setPhase] = useState<Phase>("form");

  // Étape 1
  const [name, setName] = useState("");
  const [what, setWhat] = useState("");
  const [countryCode, setCountryCode] = useState("TG");
  const [whatsapp, setWhatsapp] = useState("");

  // Étape 2
  const [color, setColor] = useState<string>(WIZARD_COLORS[0]);
  const [style, setStyle] = useState<WizardStyleKey>("minimal");

  // Étape 3
  const [images, setImages] = useState<PickedImage[]>([]);
  const [price, setPrice] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const fileInputStep1 = useRef<HTMLInputElement>(null);

  // Bannière de la page d'accueil (facultative)
  const [banner, setBanner] = useState<PickedImage | null>(null);
  const bannerInput = useRef<HTMLInputElement>(null);

  // Génération
  const [progress, setProgress] = useState<string[]>([]);
  const [current, setCurrent] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ slug: string; aiUsed: boolean; imagesOk: number } | null>(null);

  const country = useMemo(() => WIZARD_COUNTRIES.find((c) => c.code === countryCode) || WIZARD_COUNTRIES[0], [countryCode]);
  const styleDef = WIZARD_STYLES.find((s) => s.key === style) || WIZARD_STYLES[0];

  const fullPhone = useMemo(() => {
    const digits = whatsapp.replace(/[^\d]/g, "");
    return digits ? `${country.dial}${digits.replace(/^0+/, "")}` : "";
  }, [whatsapp, country]);
  const phoneOk = useMemo(() => {
    try {
      return fullPhone !== "" && isValidPhoneNumber(fullPhone);
    } catch {
      return false;
    }
  }, [fullPhone]);

  const step1Ok = name.trim().length >= 2 && what.trim().length >= 3;
  const priceNum = Math.round(Number(price.replace(/\s/g, "")) || 0);
  const step3Ok = images.length > 0 && priceNum > 0;

  useEffect(() => {
    return () => images.forEach((i) => URL.revokeObjectURL(i.preview));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addFiles = useCallback((list: FileList | File[]) => {
    const files = Array.from(list).filter((f) => /^image\/(jpeg|png|webp|gif)$/.test(f.type));
    setImages((prev) => {
      const room = MAX_IMAGES - prev.length;
      const picked = files.slice(0, Math.max(room, 0)).map((file) => ({
        id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        preview: URL.createObjectURL(file),
      }));
      return [...prev, ...picked];
    });
  }, []);

  const pickBanner = (list: FileList | File[]) => {
    const file = Array.from(list).find((f) => /^image\/(jpeg|png|webp)$/.test(f.type));
    if (!file) return;
    setBanner((prev) => {
      if (prev) URL.revokeObjectURL(prev.preview);
      return { id: `banner-${file.name}-${file.size}`, file, preview: URL.createObjectURL(file) };
    });
  };
  const clearBanner = () =>
    setBanner((prev) => {
      if (prev) URL.revokeObjectURL(prev.preview);
      return null;
    });

  const removeImage = (id: string) =>
    setImages((prev) => {
      const gone = prev.find((i) => i.id === id);
      if (gone) URL.revokeObjectURL(gone.preview);
      return prev.filter((i) => i.id !== id);
    });

  const tick = (label: string) => setProgress((p) => (p.includes(label) ? p : [...p, label]));

  const generate = async () => {
    setError("");
    setPhase("working");
    setProgress([]);
    let slug = "";
    try {
      // 1. Boutique
      setCurrent("Création de votre boutique…");
      const createRes = await fetch("/api/stores/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          country: country.code,
          currency: country.currency,
          whatsapp: fullPhone,
          city: country.capital,
          brand: { color, style },
          slug: slugifyShopName(name).length >= 3 ? slugifyShopName(name) : `${slugifyShopName(name)}-shop`,
        }),
      });
      const created = await createRes.json().catch(() => ({}));
      if (!createRes.ok || !created?.store) {
        throw new Error(
          createRes.status === 401
            ? "Votre session a expiré. Reconnectez-vous puis recommencez."
            : created?.error || "La boutique n'a pas pu être créée."
        );
      }
      slug = created.store.slug as string;
      tick("Boutique créée");

      // 2. Photos
      setCurrent("Envoi de vos photos…");
      const urls: string[] = [];
      for (const img of images) {
        // Un GIF animé est envoyé tel quel (le recompresser figerait l'animation)
        const small = img.file.type === "image/gif" ? img.file : await compressImage(img.file, 1600, 0.85);
        const url = await uploadImageFile(slug, small, name.trim());
        if (url) urls.push(url);
      }
      tick(urls.length > 0 ? "Photos enregistrées" : "Photos non envoyées");

      // 3. Textes
      setCurrent("Rédaction de vos textes…");
      let content = {
        tagline: "",
        shopDescription: "",
        productTitle: what.trim(),
        shortDescription: "",
        bullets: [] as string[],
        home: undefined as WizardHome | undefined,
        aiUsed: false,
      };
      try {
        const thumb = await compressImage(images[0].file, 768, 0.7);
        const imageBase64 = await fileToBase64(thumb);
        const gen = await fetch("/api/stores/generate-content", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name.trim(), what: what.trim(), city: country.capital, imageBase64 }),
        });
        const g = await gen.json().catch(() => ({}));
        if (g?.content) content = g.content;
      } catch {
        /* texte par défaut ci-dessous */
      }
      tick("Textes rédigés");

      // 4. Produit publié sur la vitrine
      setCurrent("Publication de votre produit…");
      const now = new Date().toISOString();
      const title = (content.productTitle || what.trim()).slice(0, 90);
      const productSlug = slugifyShopName(title) || "produit";
      const description =
        `<p>${escapeHtml(content.shortDescription || "")}</p>` +
        (content.bullets.length ? `<ul>${content.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>` : "");
      const product = {
        id: `prod_${Date.now()}`,
        storeSlug: slug,
        name: title,
        title,
        slug: productSlug,
        description,
        category: "",
        collection: "",
        images: urls,
        mediaItems: urls.map((u, i) => ({ id: `m_${i}`, type: "image", url: u, altText: title, position: i })),
        salePrice: priceNum,
        price: priceNum,
        costPrice: 0,
        marginAmount: priceNum,
        marginPercent: 100,
        trackQuantity: false,
        trackStock: false,
        stock: 0,
        availableStock: 0,
        continueSellingWhenOutOfStock: true,
        isPhysical: true,
        status: "active",
        productStatus: "active",
        hiddenFromCatalog: false,
        published_to_storefront: true,
        variants: [],
        quantityOffers: [],
        showQuantityOffers: false,
        publishedChannels: ["Vitrine de la boutique"],
        seo: { title, description: content.shortDescription || "", slug: productSlug },
        createdAt: now,
        updatedAt: now,
      } as unknown as Product;

      saveShopProductsList(slug, [product, ...getShopProductsRaw(slug)]);
      let published = false;
      try {
        const sync = await fetch("/api/products/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ storeSlug: slug, products: [product] }),
        });
        const s = await sync.json().catch(() => ({}));
        published = sync.ok && s?.success && !(s.report?.error_count > 0);
      } catch {
        published = false;
      }
      tick(published ? "Produit publié" : "Produit enregistré (publication à relancer depuis Produits)");

      // 5. Identité de la boutique
      await fetch("/api/stores/brand", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, brand: { color, style, tagline: content.tagline, description: content.shopDescription, whatsapp: fullPhone } }),
      }).catch(() => undefined);

      // 5 bis. Page d'accueil : textes rédigés et bannière
      setCurrent("Création de votre page d'accueil…");
      let homeOk = false;
      try {
        let bannerUrl = "";
        if (banner) {
          const smallBanner = await compressImage(banner.file, 1920, 0.85);
          bannerUrl = (await uploadImageFile(slug, smallBanner, name.trim())) || "";
        }
        if (!bannerUrl) bannerUrl = urls[0] || "";
        const h = content.home;
        const config: Record<string, unknown> = {};
        if (bannerUrl) config.banners = [{ id: "bn_1", imageUrl: bannerUrl, altText: name.trim() }];
        if (h) {
          config.sections = {
            sec_hero: { isVisible: true, content: { headline: h.heroHeadline, subheadline: h.heroSubheadline, ctaText: h.heroCta } },
            sec_benefits: {
              isVisible: true,
              content: {
                title: "Pourquoi commander ici",
                subtitle: "",
                items: h.benefits.map((b, i) => ({ id: `bf_${i + 1}`, icon: BENEFIT_ICONS[i] || "star", title: b.title, description: b.description })),
              },
            },
            sec_featured_products: { isVisible: true, content: { title: h.featuredTitle, subtitle: "" } },
            sec_brand_story: { isVisible: true, content: { title: h.storyTitle, text: h.storyText } },
          };
          config.announcementBar = { isEnabled: true, text: h.announcement };
          config.footer = { tagline: h.footerTagline };
        }
        const homeRes = await fetch("/api/stores/home", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ store: slug, config }),
        });
        const hd = await homeRes.json().catch(() => ({}));
        homeOk = homeRes.ok && !!hd?.success;
      } catch {
        homeOk = false;
      }
      tick(homeOk ? "Page d'accueil prête" : "Page d'accueil à personnaliser depuis l'éditeur");

      // 6. Liste locale des boutiques (menu de l'admin)
      try {
        const email = localStorage.getItem("novika_user_email") || "";
        const key = `novika_user_stores_${email}`;
        const existing = JSON.parse(localStorage.getItem(key) || "[]");
        const list = Array.isArray(existing) ? existing : [];
        const entry = {
          id: created.store.id,
          name: name.trim(),
          slug,
          country: country.code,
          countryName: country.name,
          flag: country.flag,
          currency: country.currency,
          whatsappNumber: fullPhone,
          role: "owner",
          status: "active",
        };
        localStorage.setItem(key, JSON.stringify([...list.filter((s: { slug?: string }) => s.slug !== slug), entry]));
      } catch {
        /* sans effet */
      }

      setResult({ slug, aiUsed: content.aiUsed, imagesOk: urls.length });
      setPhase("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Une erreur est survenue.");
      setPhase("form");
      if (slug) setStep(3);
    }
  };

  const brandText = readableTextOn(color);
  const inputCls =
    "w-full h-14 px-5 rounded-2xl border border-[rgba(42,20,82,0.14)] bg-white text-[15px] text-[#2A1452] placeholder:text-[#A39FB5] transition-[border-color,box-shadow] duration-200 focus:outline-none focus:border-[#2A1452] focus:shadow-[0_0_0_4px_rgba(42,20,82,0.08)]";
  const ghostBtn =
    "h-12 rounded-xl border border-[rgba(42,20,82,0.14)] bg-white font-bold text-sm text-[#2A1452] cursor-pointer hover:bg-[#F7F5FB] transition-colors";
  const dashed = "border-2 border-dashed border-[rgba(42,20,82,0.2)] hover:bg-[#F7F5FB] cursor-pointer";
  const primaryStyle = { background: ACCENT, color: INK, boxShadow: `0 12px 24px -14px ${ACCENT}` };
  const primaryDisabled = "font-bold text-[15px] disabled:bg-[#ECEAF2] disabled:text-[#A39FB5] disabled:shadow-none cursor-pointer disabled:cursor-not-allowed transition-all duration-200 hover:brightness-95 active:scale-[0.99]";

  const leftPanel = (
    <aside className="relative overflow-hidden bg-[#2A1452] text-white px-6 py-8 sm:px-12 sm:py-12 flex flex-col justify-between min-h-[260px] lg:min-h-screen">
      <div aria-hidden className="pointer-events-none absolute -right-24 -bottom-24 w-[420px] h-[420px] rounded-full border border-white/[0.06]" />
      <div aria-hidden className="pointer-events-none absolute -right-10 -bottom-10 w-[260px] h-[260px] rounded-full border border-white/[0.06]" />
      <div className="relative flex items-center gap-2.5">
        <span className="w-9 h-9 rounded-full flex items-center justify-center" style={{ background: ACCENT }}>
          <span className="w-2.5 h-4 rounded-full" style={{ background: INK }} />
        </span>
        <span className="text-xl font-black tracking-tight">Kelio</span>
      </div>

      <div className="relative mt-10 lg:mt-0">
        <h2 className="text-[30px] sm:text-[44px] leading-[1.05] font-bold tracking-[-0.03em] max-w-[520px]">
          Votre boutique en ligne, prête en quelques minutes.
        </h2>
        <p className="mt-5 text-[15px] sm:text-[17px] leading-relaxed text-white/75 max-w-[480px]">
          Novika est pensée pour le paiement à la livraison : vos clients commandent en une minute, vous confirmez et vous livrez.
        </p>
        <ul className="mt-8 space-y-4 text-[15px] font-medium">
          {["Une boutique en ligne en quelques minutes", "Chaque commande sur votre téléphone, dès qu'elle arrive", "Formulaire, confirmation et suivi des commandes, tout est compris"].map((t) => (
            <li key={t} className="flex items-start gap-3">
              <span className="mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0" style={{ background: ACCENT }}>
                <Check className="w-3.5 h-3.5" style={{ color: INK }} strokeWidth={3} />
              </span>
              <span>{t}</span>
            </li>
          ))}
        </ul>
      </div>

      <p className="relative mt-10 text-sm text-white/60">Fait pour les marchands qui vendent en paiement à la livraison.</p>
    </aside>
  );

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-[#F3F0F8] text-[#2A1452]">
      {leftPanel}

      <main className="flex items-center justify-center px-4 py-8 sm:px-10 sm:py-14">
        <div className="w-full max-w-[460px] rounded-[28px] bg-white p-6 sm:p-9 shadow-[0_24px_60px_-28px_rgba(42,20,82,0.35)]">
          {phase === "working" && (
            <div className="py-8 text-center" aria-live="polite">
              <div className="mx-auto mb-5 w-16 h-16 rounded-full flex items-center justify-center" style={{ background: `${ACCENT}40` }}>
                <Zap className="w-7 h-7 animate-pulse" style={{ color: INK }} />
              </div>
              <h2 className="text-xl font-bold text-[#2A1452]">Création de votre boutique</h2>
              <p className="text-sm text-[#6B6582] mt-1 mb-5">{current}</p>
              <ul className="text-left text-sm space-y-2 max-w-[300px] mx-auto">
                {progress.map((p) => (
                  <li key={p} className="flex items-center gap-2 text-[#2A1452]">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    {p}
                  </li>
                ))}
                <li className="flex items-center gap-2 text-[#A39FB5]">
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  {current}
                </li>
              </ul>
              <p className="text-xs text-[#A39FB5] mt-6">Cela prend généralement 10 à 30 secondes.</p>
            </div>
          )}

          {phase === "done" && result && (
            <div className="py-4 text-center">
              <div className="mx-auto mb-4 w-16 h-16 rounded-full flex items-center justify-center" style={{ background: ACCENT }}>
                <Check className="w-8 h-8" style={{ color: INK }} strokeWidth={3} />
              </div>
              <h2 className="text-2xl font-bold text-[#2A1452]">Votre boutique est prête</h2>
              <p className="text-sm text-[#6B6582] mt-2">
                {name.trim()} est en ligne avec son premier produit. Vos clients peuvent déjà commander et payer à la livraison.
              </p>
              <div className="mt-5 rounded-2xl bg-[#F7F5FB] p-4 text-left text-xs text-[#5B5670] space-y-1.5">
                <p>
                  {result.aiUsed
                    ? "Les textes ont été rédigés par l'IA à partir de votre photo : relisez-les."
                    : "Les textes sont une base simple. Complétez-les depuis la fiche produit."}
                </p>
                {result.imagesOk < images.length && <p className="text-amber-700">Certaines photos n'ont pas pu être envoyées : ajoutez-les depuis la fiche produit.</p>}
                <p>Prix de revient et stock ne sont pas renseignés : ajoutez-les pour suivre votre bénéfice.</p>
              </div>
              <div className="mt-6 space-y-2.5">
                <Link
                  href={`/boutique/${result.slug}`}
                  target="_blank"
                  className={cn("flex items-center justify-center h-14 rounded-2xl", primaryDisabled)}
                  style={primaryStyle}
                >
                  Voir ma boutique
                </Link>
                <button type="button" onClick={() => router.push(`/app/${result.slug}/produits`)} className={cn("w-full", ghostBtn)}>
                  Ouvrir mon espace
                </button>
              </div>
            </div>
          )}

          {phase === "form" && (
            <>
              <div className="flex items-center justify-between mb-7">
                <div className="flex items-center gap-1.5" aria-hidden>
                  {[1, 2, 3].map((n) => (
                    <span
                      key={n}
                      className={cn("h-1.5 rounded-full transition-all duration-300", n === step ? "w-6" : "w-1.5")}
                      style={{ background: n <= step ? INK : "rgba(42,20,82,0.14)" }}
                    />
                  ))}
                </div>
                <span className="text-xs font-medium text-[#6B6582]">Étape {step} sur 3</span>
              </div>

              {error && (
                <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {step === 1 && (
                <div className="space-y-5">
                  <div>
                    <h1 className="text-[28px] font-bold tracking-tight text-[#2A1452]">Votre boutique</h1>
                    <p className="text-[15px] text-[#6B6582] mt-2 leading-relaxed">Parlez-nous de ce que vous vendez. Le reste se règle ensuite.</p>
                  </div>

                  <div>
                    <label htmlFor="sw-name" className="block text-sm font-bold text-[#2A1452] mb-1.5">
                      Nom de la boutique <span className="text-rose-500">*</span>
                    </label>
                    <input id="sw-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="ex. Faras Bags" maxLength={40} className={inputCls} />
                  </div>

                  <div>
                    <label htmlFor="sw-what" className="block text-sm font-bold text-[#2A1452] mb-1.5">
                      Que vendez-vous ? Décrivez votre produit <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      id="sw-what"
                      value={what}
                      onChange={(e) => setWhat(e.target.value)}
                      placeholder="ex. Sacs à main en cuir pour femmes, trois tailles, fermeture magnétique"
                      rows={4}
                      maxLength={400}
                      className={cn(inputCls, "h-auto py-3 resize-none")}
                    />
                    <p className="text-xs mt-1.5 text-[#6B6582]">Plus votre description est précise, plus les textes de votre boutique seront justes.</p>
                  </div>

                  <div>
                    <span className="block text-sm font-bold text-[#2A1452] mb-1.5">Photo de votre produit</span>
                    <input ref={fileInputStep1} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
                    <div className="flex flex-wrap gap-2.5 items-center">
                      {images.map((img, i) => (
                        <div key={img.id} className="relative w-[72px] h-[72px] rounded-xl overflow-hidden border border-[rgba(42,20,82,0.12)]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={img.preview} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
                          <button type="button" aria-label="Retirer la photo" onClick={() => removeImage(img.id)} className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-[#2A1452]/80 text-white flex items-center justify-center">
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                      {images.length < MAX_IMAGES && (
                        <button type="button" onClick={() => fileInputStep1.current?.click()} className={cn("h-[72px] px-4 rounded-xl flex items-center gap-2 text-sm font-bold text-[#2A1452]", dashed)}>
                          <ImagePlus className="w-5 h-5" /> {images.length === 0 ? "Importer une photo" : "Ajouter"}
                        </button>
                      )}
                    </div>
                    <p className="text-xs mt-1.5 text-[#6B6582]">Nous l'utilisons pour rédiger vos textes et pour la bannière de votre page d'accueil.</p>
                  </div>

                  <div>
                    <span className="block text-sm font-bold text-[#2A1452] mb-1.5">Pays de vente</span>
                    <div className="grid grid-cols-2 gap-2">
                      {WIZARD_COUNTRIES.slice(0, WIZARD_MAIN_COUNTRY_COUNT).map((c) => {
                        const on = c.code === countryCode;
                        return (
                          <button
                            key={c.code}
                            type="button"
                            onClick={() => setCountryCode(c.code)}
                            className={cn("h-11 px-3 rounded-xl border-2 text-sm text-left flex items-center gap-2 cursor-pointer transition-colors text-[#2A1452]", on ? "" : "border-[rgba(42,20,82,0.12)] bg-white hover:bg-[#F7F5FB]")}
                            style={on ? { borderColor: INK, background: "#F3F0F8" } : undefined}
                          >
                            <span>{c.flag}</span>
                            <span className="truncate">{c.name}</span>
                          </button>
                        );
                      })}
                    </div>
                    {/* Tous les autres pays d'Afrique */}
                    <select
                      value={WIZARD_COUNTRIES.slice(0, WIZARD_MAIN_COUNTRY_COUNT).some((c) => c.code === countryCode) ? "" : countryCode}
                      onChange={(e) => e.target.value && setCountryCode(e.target.value)}
                      className="mt-2 w-full h-11 px-3 rounded-xl border-2 border-[rgba(42,20,82,0.12)] bg-white text-sm text-[#2A1452] cursor-pointer"
                      style={!WIZARD_COUNTRIES.slice(0, WIZARD_MAIN_COUNTRY_COUNT).some((c) => c.code === countryCode) ? { borderColor: INK, background: "#F3F0F8" } : undefined}
                      aria-label="Autre pays d'Afrique"
                    >
                      <option value="">Autre pays d'Afrique…</option>
                      {WIZARD_COUNTRIES.slice(WIZARD_MAIN_COUNTRY_COUNT).map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name} ({c.dial} · {c.currency})
                        </option>
                      ))}
                    </select>
                    <p className="mt-2 text-xs text-[#5B5670]">
                      Monnaie de la boutique : <strong>{currencyLabel(country.currency)}</strong>
                      {getCountriesInSameCurrencyZone(country.currency).length > 1
                        ? `. Vous pourrez vendre dans les ${getCountriesInSameCurrencyZone(country.currency).length} pays de cette zone : ${getCountriesInSameCurrencyZone(country.currency).map((c) => c.name).join(", ")}.`
                        : "."}
                    </p>
                  </div>

                  <button type="button" disabled={!step1Ok} onClick={() => setStep(2)} className={cn("w-full h-14 rounded-2xl", primaryDisabled)} style={step1Ok ? primaryStyle : undefined}>
                    Continuer
                  </button>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-5">
                  <div>
                    <h1 className="text-[28px] font-bold tracking-tight text-[#2A1452]">Votre style</h1>
                    <p className="text-[15px] text-[#6B6582] mt-2">Choisissez la couleur de votre boutique et un style de design.</p>
                  </div>

                  <div>
                    <span className="block text-sm font-bold text-[#2A1452] mb-2">Couleur principale de la boutique</span>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      {WIZARD_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          aria-label={`Couleur ${c}`}
                          onClick={() => setColor(c)}
                          className="w-9 h-9 rounded-full cursor-pointer transition-transform hover:scale-105"
                          style={{
                            background: c,
                            boxShadow: color.toLowerCase() === c.toLowerCase() ? `0 0 0 3px #fff, 0 0 0 5px ${c}` : undefined,
                          }}
                        />
                      ))}
                      <label className="w-9 h-9 rounded-full border-2 border-dashed border-[rgba(42,20,82,0.25)] flex items-center justify-center cursor-pointer overflow-hidden relative" title="Couleur personnalisée">
                        <span className="text-[10px] font-bold text-[#6B6582]">+</span>
                        <input type="color" value={color} onChange={(e) => setColor(e.target.value.toUpperCase())} className="absolute inset-0 opacity-0 cursor-pointer" />
                      </label>
                    </div>
                  </div>

                  <div>
                    <span className="block text-sm font-bold text-[#2A1452] mb-2">Style prédéfini</span>
                    <div className="grid grid-cols-2 gap-2.5">
                      {WIZARD_STYLES.map((s) => {
                        const on = s.key === style;
                        return (
                          <button
                            key={s.key}
                            type="button"
                            onClick={() => setStyle(s.key)}
                            className={cn("p-3 rounded-2xl border-2 text-left cursor-pointer transition-colors bg-white hover:bg-[#F7F5FB]", on ? "" : "border-[rgba(42,20,82,0.12)]")}
                            style={on ? { borderColor: INK, background: "#F3F0F8" } : undefined}
                          >
                            <div className={cn("text-sm text-[#2A1452]", s.titleClass)}>Titre</div>
                            <div className="my-1.5 inline-block px-2.5 py-1 text-[10px] font-bold" style={{ background: color, color: brandText, borderRadius: s.radius }}>
                              Bouton
                            </div>
                            <div className="text-xs font-bold text-[#2A1452]">{s.label}</div>
                            <div className="text-[10px] text-[#6B6582]">{s.hint}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <span className="block text-sm font-bold text-[#2A1452] mb-1.5">Bannière de la page d'accueil <span className="font-normal text-[#6B6582]">(facultatif)</span></span>
                    <input ref={bannerInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { if (e.target.files) pickBanner(e.target.files); e.target.value = ""; }} />
                    {banner ? (
                      <div className="relative rounded-2xl overflow-hidden border border-[rgba(42,20,82,0.12)]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={banner.preview} alt="Bannière choisie" className="w-full h-32 object-cover" />
                        <button type="button" aria-label="Retirer la bannière" onClick={clearBanner} className="absolute top-2 right-2 w-7 h-7 rounded-full bg-[#2A1452]/80 text-white flex items-center justify-center cursor-pointer">
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button type="button" onClick={() => bannerInput.current?.click()} className={cn("w-full h-14 rounded-2xl flex items-center justify-center gap-2 text-sm font-bold text-[#2A1452]", dashed)}>
                        <ImagePlus className="w-5 h-5" /> Importer une bannière
                      </button>
                    )}
                    <p className="text-xs mt-1.5 text-[#6B6582]">Sans bannière, nous utilisons la photo principale de votre produit. Image large conseillée (JPG, PNG ou WebP).</p>
                  </div>

                  <div className="rounded-2xl border border-[rgba(42,20,82,0.1)] p-4 bg-[#F7F5FB]">
                    <div className="text-xs text-[#6B6582] mb-1.5">Aperçu</div>
                    <div className={cn("text-lg text-[#2A1452]", styleDef.titleClass)}>{name.trim() || "Ma boutique"}</div>
                    <div className="text-xs text-[#5B5670] mb-3">{what.trim() || "Mes produits"}</div>
                    <span className="inline-block px-4 py-2 text-xs font-bold" style={{ background: color, color: brandText, borderRadius: styleDef.radius }}>
                      Commander maintenant
                    </span>
                  </div>

                  <div className="flex gap-3">
                    <button type="button" onClick={() => setStep(1)} className={cn("flex-1", ghostBtn)}>
                      ← Retour
                    </button>
                    <button type="button" onClick={() => setStep(3)} className={cn("flex-1 h-12 rounded-xl", primaryDisabled)} style={primaryStyle}>
                      Continuer →
                    </button>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-5">
                  <div>
                    <h1 className="text-[28px] font-bold tracking-tight text-[#2A1452]">Votre produit</h1>
                    <p className="text-[15px] text-[#6B6582] mt-2">Ajoutez des photos et le prix : l'IA rédige le titre et la description.</p>
                  </div>

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOver(true);
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOver(false);
                      addFiles(e.dataTransfer.files);
                    }}
                    onClick={() => images.length < MAX_IMAGES && fileInput.current?.click()}
                    className="rounded-2xl border-2 border-dashed p-4 text-center cursor-pointer transition-colors"
                    style={{ borderColor: dragOver ? INK : "rgba(42,20,82,0.2)", background: dragOver ? "#F3F0F8" : "transparent" }}
                  >
                    <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden onChange={(e) => e.target.files && addFiles(e.target.files)} />
                    {images.length === 0 ? (
                      <div className="py-6">
                        <div className="mx-auto mb-3 w-11 h-11 rounded-full bg-[#F3F0F8] flex items-center justify-center">
                          <ImagePlus className="w-5 h-5 text-[#2A1452]" />
                        </div>
                        <p className="text-sm font-bold text-[#2A1452]">Déposez des images ici ou touchez pour parcourir</p>
                        <p className="text-xs text-[#6B6582] mt-1">Jusqu'à {MAX_IMAGES} images · JPG, PNG, WebP</p>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2.5 justify-center">
                        {images.map((img, i) => (
                          <div key={img.id} className="relative w-[72px] h-[72px] rounded-xl overflow-hidden border border-[rgba(42,20,82,0.12)]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={img.preview} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
                            <button
                              type="button"
                              aria-label="Retirer la photo"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeImage(img.id);
                              }}
                              className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-[#2A1452]/80 text-white flex items-center justify-center"
                            >
                              <X className="w-3 h-3" />
                            </button>
                            {i === 0 && <span className="absolute bottom-0 inset-x-0 text-[9px] text-center bg-[#2A1452]/80 text-white">Principale</span>}
                          </div>
                        ))}
                        {images.length < MAX_IMAGES && (
                          <div className="w-[72px] h-[72px] rounded-xl border-2 border-dashed border-[rgba(42,20,82,0.2)] flex items-center justify-center text-[#2A1452]">
                            <ImagePlus className="w-5 h-5" />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  {images.length > 0 && (
                    <p className="text-xs text-center font-medium text-[#2A1452]">
                      {images.length} image{images.length > 1 ? "s" : ""} prête{images.length > 1 ? "s" : ""}
                    </p>
                  )}

                  <div>
                    <label htmlFor="sw-price" className="block text-sm font-bold text-[#2A1452] mb-1.5">
                      Prix de vente ({currencyLabel(country.currency)}) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="sw-price"
                      inputMode="numeric"
                      value={price}
                      onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ""))}
                      placeholder="ex. 12500"
                      className={cn(inputCls, "font-mono")}
                    />
                    <p className="text-xs text-[#6B6582] mt-1.5">Le prix est toujours celui que vous fixez : l'IA n'en invente jamais.</p>
                  </div>

                  <div className="flex gap-3">
                    <button type="button" onClick={() => setStep(2)} className={cn("flex-1", ghostBtn)}>
                      ← Retour
                    </button>
                    <button
                      type="button"
                      disabled={!step3Ok}
                      onClick={generate}
                      className={cn("flex-[1.4] h-12 rounded-xl flex items-center justify-center gap-2", primaryDisabled)}
                      style={step3Ok ? primaryStyle : undefined}
                    >
                      <Sparkles className="w-4 h-4" />
                      Générer ma boutique
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
