"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Truck,
  RotateCcw,
  Award,
  Star,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  Edit3,
} from "lucide-react";
import {
  resolveStorefrontData,
  ResolvedStorefront,
} from "@/lib/storefront-resolver";
import { StorePreparationScreen } from "@/components/storefront/store-preparation-screen";
import { StorefrontAdminBar } from "@/components/storefront/storefront-admin-bar";
import { SectionEditorDrawer } from "@/components/storefront/storefront-section-editor-drawer";
import { PageSection } from "@/server/data/storefront-types";
import { formatFcfa } from "@/lib/money";
import { StorefrontProductCard } from "@/components/storefront/product-card";
import { getProductPublicUrl } from "@/lib/storefront-urls";
import { cn } from "@/lib/utils";
import { applyHomeConfig } from "@/lib/storefront-home-config";
import { useStudioDraft, postStudioBase } from "@/lib/studio-bridge";
import { HomeBannerCarousel } from "@/components/storefront/home-banner-carousel";
import { buildHomeConfig, saveHomeConfig } from "@/lib/storefront-home-config";

interface StorefrontHomeClientProps {
  storeSlug: string;
  initialResolved: ResolvedStorefront;
}

export function StorefrontHomeClient({
  storeSlug,
  initialResolved,
}: StorefrontHomeClientProps) {
  const [data, setData] = useState<ResolvedStorefront>(initialResolved);
  const [isOwner, setIsOwner] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [editingSection, setEditingSection] = useState<PageSection | null>(
    null,
  );

  // État local de la newsletter
  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [newsletterSubscribed, setNewsletterSubscribed] = useState(false);

  // Détection sécurisée du rôle propriétaire côté client
  useEffect(() => {
    if (typeof window !== "undefined") {
      const verified = localStorage.getItem("novika_user_verified") === "true";
      const role = localStorage.getItem("novika_active_role");
      const ownerStatus = verified && role === "owner";
      setIsOwner(ownerStatus);
      // Droit de modification vérifié côté serveur : identique sur mobile et navigateur
      fetch(`/api/stores/home?store=${encodeURIComponent(storeSlug)}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d) => setIsOwner(Boolean(d?.canEdit)))
        .catch(() => {});
    }
  }, [storeSlug, initialResolved]);

  // Aperçu dans le Studio : le brouillon remplace temporairement la configuration enregistrée
  const studio = useStudioDraft();
  const { store, activeProducts } = data;
  const storefront = studio.draft.config ? applyHomeConfig(data.storefront, studio.draft.config) : data.storefront;
  const DEFAULT_ORDER = ["banners", "sec_hero", "sec_benefits", "sec_featured_products", "sec_customer_reviews", "sec_newsletter", "sec_brand_story"];
  const orderList = [...(storefront.homeOrder || []), ...DEFAULT_ORDER.filter((id) => !(storefront.homeOrder || []).includes(id))];
  const ord = (id: string) => ({ order: Math.max(0, orderList.indexOf(id)) * 10 });
  const hasStudioDraft = !!studio.draft.config;
  useEffect(() => {
    if (studio.active && !hasStudioDraft) postStudioBase("home", buildHomeConfig(data.storefront));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studio.active, hasStudioDraft]);
  const featuredSection = storefront.sections?.find((s) => s.id === "sec_featured_products");
  const themePrimary = storefront.activeTheme?.colors?.primary || "#111111";

  // Bascule du mode édition
  const handleToggleEditMode = () => {
    setIsEditMode(!isEditMode);
  };

  // Bascule Publier / Dépublier la vitrine
  const handleTogglePublish = async () => {
    const updatedStorefront = {
      ...storefront,
      isPublished: !storefront.isPublished,
    };
    setData((prev) => ({
      ...prev,
      storefront: updatedStorefront,
      isPreparationMode:
        !updatedStorefront.isPublished || activeProducts.length === 0,
    }));
  };

  // Enregistrement d'une section modifiée
  const handleSaveSection = (updatedSection: PageSection) => {
    const updatedSections = (storefront.sections || []).map((s) =>
      s.id === updatedSection.id ? updatedSection : s,
    );
    const updatedStorefront = {
      ...storefront,
      sections: updatedSections,
    };
    // Enregistrement en base : visible tout de suite sur mobile et navigateur
    void saveHomeConfig(storeSlug, buildHomeConfig(updatedStorefront));
    setData((prev) => ({
      ...prev,
      storefront: updatedStorefront,
    }));
  };

  // La vitrine est 100% publique pour tous les clients (aucun écran de préparation ni blocage)

  // Sections du modèle Kaelis
  const heroSection = storefront.sections?.find((s) => s.id === "sec_hero");
  const heroBgRaw = String(heroSection?.content?.imageUrl || "");
  const heroBgUrl = /^(https?:\/\/|\/)/.test(heroBgRaw) ? heroBgRaw : "";
  const heroOverlay = Math.min(0.8, Math.max(0, Number(heroSection?.content?.overlay ?? 35) / 100));
  const benefitsSection = storefront.sections?.find(
    (s) => s.id === "sec_benefits",
  );
  const reviewsSection = storefront.sections?.find(
    (s) => s.id === "sec_customer_reviews",
  );
  const newsletterSection = storefront.sections?.find(
    (s) => s.id === "sec_newsletter",
  );
  const brandStorySection = storefront.sections?.find(
    (s) => s.id === "sec_brand_story",
  );

  // Données par défaut de secours si section non encore initialisée
  const heroHeadline =
    heroSection?.content?.headline ??
    `Bienvenue chez ${store.name.toUpperCase()}.`;
  const heroSubheadline =
    heroSection?.content?.subheadline ??
    "Ici, on n'achète pas un logo — on construit une allure. Chaque pièce est choisie pour notre climat, nos morphologies et nos journées qui commencent tôt et finissent après la nuit tombée.";
  const heroCtaText =
    heroSection?.content?.ctaText ?? "Découvrir nos collections";
  const heroCtaUrl =
    heroSection?.content?.ctaUrl ?? (storefront.disabledPages?.includes("catalogue") ? "#produits" : `/boutique/${storeSlug}/catalogue`);

  const benefitsTitle =
    benefitsSection?.content?.title ?? `Pourquoi Choisir ${store.name} ?`;
  const benefitsSubtitle =
    benefitsSection?.content?.subtitle ??
    "Nous mettons tout en œuvre pour vous offrir une expérience d'achat simple, sûre et satisfaisante.";
  const benefitsItems = benefitsSection?.content?.items ?? [
    {
      id: "b1",
      title: "Livraison Rapide",
      description:
        "Vos commandes sont expédiées en 24 à 48 heures pour une réception ultra-rapide.",
      icon: "truck",
    },
    {
      id: "b2",
      title: "Paiement Sécurisé",
      description:
        "Toutes vos transactions sont protégées par un cryptage SSL de haute sécurité.",
      icon: "shield",
    },
    {
      id: "b3",
      title: "Retours Faciles",
      description:
        "Profitez de 30 jours pour retourner votre article sans aucune question posée.",
      icon: "rotate-ccw",
    },
    {
      id: "b4",
      title: "Qualité Garantie",
      description:
        "Chaque produit est sélectionné avec soin pour vous garantir un niveau de qualité irréprochable.",
      icon: "award",
    },
  ];

  const reviewsList = storefront.reviews || [];
  const reviewsTitle =
    reviewsSection?.content?.title ?? "Ce Que Disent Nos Clients";

  const newsletterTitle =
    newsletterSection?.content?.title ??
    `Rejoignez la Communauté ${store.name}`;
  const newsletterSubtitle =
    newsletterSection?.content?.subtitle ??
    "Inscrivez-vous à notre newsletter et soyez le premier à découvrir nos nouvelles collections et offres exclusives.";

  const storyTitle = brandStorySection?.content?.title ?? "Notre Histoire";
  const storyText =
    brandStorySection?.content?.text ??
    `Chez ${store.name}, nous sélectionnons avec soin chaque produit pour vous garantir une expérience de qualité au quotidien.`;
  const storyImageUrl =
    brandStorySection?.content?.imageUrl || "";
  const storyCtaText =
    brandStorySection?.content?.ctaText ?? "Voir nos collections";
  const storyCtaUrl =
    brandStorySection?.content?.ctaUrl ?? (storefront.disabledPages?.includes("catalogue") ? "#produits" : `/boutique/${storeSlug}/catalogue`);

  return (
    <div className="flex flex-col gap-16 sm:gap-24 pb-20 relative">
      {/* BANNIÈRES D'ACCUEIL (images choisies par le vendeur) */}
      {storefront.homeBanners && storefront.homeBanners.length > 0 && (
        <div style={ord("banners")}>
          <HomeBannerCarousel banners={storefront.homeBanners} />
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. HÉRO CENTRÉ ÉPURÉ */}
      {/* ========================================================================= */}
      {heroSection &&
        (heroSection.isVisible || isEditMode) &&
        (heroHeadline || isEditMode) && (
          <section
            style={{
              ...ord("sec_hero"),
              ...(heroBgUrl
                ? {
                    backgroundImage: `linear-gradient(rgba(0,0,0,${heroOverlay}), rgba(0,0,0,${heroOverlay})), url(${JSON.stringify(heroBgUrl)})`,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                  }
                : {}),
            }}
            className={`sf-hero relative group mx-auto px-4 sm:px-6 text-center space-y-6 ${
              heroBgUrl
                ? "w-[calc(100%-2rem)] max-w-[1200px] rounded-3xl py-16 sm:py-28 [&_h1]:!text-white [&_p]:!text-white/90"
                : "max-w-4xl pt-12 sm:pt-20 pb-4"
            }`}
          >
            {isOwner && isEditMode && (
              <button
                type="button"
                onClick={() => setEditingSection(heroSection)}
                className="absolute top-2 right-4 z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 text-black text-xs font-black shadow-lg hover:bg-amber-400 transition-all cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Modifier le Héro</span>
              </button>
            )}

            {heroHeadline ? (
              <div className="space-y-5 animate-in fade-in duration-300">
                <h1 className="text-3xl sm:text-5xl lg:text-6xl font-semibold text-[#121212] tracking-tight leading-[1.12]">
                  {heroHeadline}
                </h1>
                {heroSubheadline && (
                  <p className="text-xs sm:text-base text-[#666660] max-w-2xl mx-auto leading-relaxed font-normal">
                    {heroSubheadline}
                  </p>
                )}
                <div className="pt-3">
                  <Link
                    href={heroCtaUrl}
                    className="inline-flex h-12 items-center justify-center px-8 rounded-md text-sm font-semibold text-white hover:opacity-90 transition-opacity cursor-pointer"
                    style={{ backgroundColor: themePrimary }}
                  >
                    {heroCtaText}
                  </Link>
                </div>
              </div>
            ) : isOwner && isEditMode ? (
              <div
                onClick={() => setEditingSection(heroSection)}
                className="border-2 border-dashed border-amber-400/80 bg-amber-50/40 rounded-3xl p-8 text-center space-y-2 cursor-pointer hover:bg-amber-50 transition-colors"
              >
                <Sparkles className="w-6 h-6 text-amber-600 mx-auto" />
                <div className="text-xs font-black text-amber-950">
                  + Configurer le Héro d'accueil
                </div>
                <p className="text-[11px] text-amber-800">
                  Section actuellement masquée pour le public.
                </p>
              </div>
            ) : null}
          </section>
        )}

      {/* ========================================================================= */}
      {/* 2. LES 4 AVANTAGES (POURQUOI CHOISIR KAELIS) */}
      {/* ========================================================================= */}
      {benefitsSection &&
        (benefitsSection.isVisible || isEditMode) &&
        (benefitsItems.length > 0 || isEditMode) && (
          <section style={ord("sec_benefits")} className="relative group max-w-[1200px] mx-auto px-4 sm:px-6 pt-6 pb-6 space-y-10 sm:space-y-12">
            {isOwner && isEditMode && (
              <button
                type="button"
                onClick={() => setEditingSection(benefitsSection)}
                className="absolute top-2 right-4 z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 text-black text-xs font-black shadow-lg hover:bg-amber-400 transition-all cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Modifier les Avantages</span>
              </button>
            )}

            <div className="text-center max-w-2xl mx-auto space-y-2.5">
              <h2 className="text-2xl sm:text-3xl font-semibold text-[#121212] tracking-tight">
                {benefitsTitle}
              </h2>
              {benefitsSubtitle && (
                <p className="text-xs sm:text-sm text-[#666660] font-normal leading-relaxed">
                  {benefitsSubtitle}
                </p>
              )}
            </div>

            {benefitsItems.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
                {benefitsItems.map((item: any, idx: number) => {
                  const iconKey = String(item.icon || "").toLowerCase();
                  const IconComponent =
                    iconKey === "truck"
                      ? Truck
                      : iconKey === "shield"
                        ? ShieldCheck
                        : iconKey === "rotate-ccw" || iconKey === "return"
                          ? RotateCcw
                          : Award;

                  return (
                    <div
                      key={idx}
                      className="flex flex-col items-center text-center space-y-2 p-2"
                    >
                      <div className="h-12 w-12 flex items-center justify-center text-[#121212]">
                        <IconComponent className="h-8 w-8 stroke-[1.5]" />
                      </div>
                      <h3 className="text-sm sm:text-base font-bold text-[#111111]">
                        {item.title}
                      </h3>
                      <p className="text-xs text-[#666660] leading-relaxed max-w-xs">
                        {item.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            ) : isOwner && isEditMode ? (
              <div
                onClick={() => setEditingSection(benefitsSection)}
                className="border-2 border-dashed border-amber-400/80 bg-amber-50/40 rounded-3xl p-8 text-center space-y-2 cursor-pointer hover:bg-amber-50 transition-colors"
              >
                <div className="text-xs font-black text-amber-950">
                  + Configurer les 4 Avantages
                </div>
                <p className="text-[11px] text-amber-800">
                  Ajoutez vos arguments de réassurance client.
                </p>
              </div>
            ) : null}
          </section>
        )}

      {/* ========================================================================= */}
      {/* 6. PRODUITS DISPONIBLES (GRILLE VENTE DIRECTE COD) */}
      {/* ========================================================================= */}
      {(featuredSection?.isVisible ?? true) && (
      <section id="produits" style={ord("sec_featured_products")} className="max-w-[1200px] mx-auto px-4 sm:px-6 pt-8 pb-12 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
          <div>
            <h2 className="text-2xl sm:text-3xl font-semibold text-[#121212] tracking-tight">
              {featuredSection?.content?.title ?? "Nos Coups de Cœur"}
            </h2>
            <p className="text-sm text-[#121212]/60 mt-1">
              {featuredSection?.content?.subtitle ?? "Découvrez notre sélection : commandez en ligne et payez à la livraison."}
            </p>
          </div>
          {activeProducts.length > 0 && !storefront.disabledPages?.includes("catalogue") && (
            <Link
              href={`/boutique/${storeSlug}/catalogue`}
              className="text-sm font-medium text-[#121212] underline underline-offset-4 inline-flex items-center gap-1"
            >
              <span>Découvrir tout le catalogue ({activeProducts.length})</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>

        {activeProducts.length > 0 ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 lg:grid-cols-4 lg:gap-y-10">
            {activeProducts
              .slice(0, Math.min(24, Math.max(1, Number(featuredSection?.content?.maxProducts) || 8)))
              .map((prod) => (
                <StorefrontProductCard
                  key={prod.id}
                  product={prod}
                  storeSlug={storeSlug}
                  themePrimary={themePrimary}
                />
              ))}
          </div>
        ) : (
          <div className="py-12 px-6 rounded-md border border-[#121212]/10 bg-[#F3F3F3] text-center max-w-md mx-auto space-y-2">
            <p className="text-xs font-semibold text-[#666660]">
              Aucun produit n'est actuellement publié sur cette boutique.
            </p>
          </div>
        )}
      </section>
      )}

      {/* ========================================================================= */}
      {/* 3. AVIS CLIENTS (RÈGLE STRICTE : MASQUÉ SI AUCUN AVIS DISPONIBLE) */}
      {/* ========================================================================= */}
      {reviewsSection &&
        (reviewsSection.isVisible || isEditMode) &&
        (reviewsList.length > 0 || isEditMode) && (
          <section style={ord("sec_customer_reviews")} className="relative group max-w-[1200px] mx-auto px-4 sm:px-6 pt-6 pb-6 space-y-8 sm:space-y-10">
            {isOwner && isEditMode && (
              <button
                type="button"
                onClick={() => setEditingSection(reviewsSection)}
                className="absolute top-2 right-4 z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 text-black text-xs font-black shadow-lg hover:bg-amber-400 transition-all cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Gérer les Avis</span>
              </button>
            )}

            <div className="text-center max-w-2xl mx-auto space-y-2">
              <h2 className="text-2xl sm:text-3xl font-semibold text-[#121212] tracking-tight">
                {reviewsTitle}
              </h2>
            </div>

            {reviewsList.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
                {reviewsList.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-6 rounded-md border border-[#121212]/10 bg-white space-y-4 flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center gap-1 text-amber-400">
                        {Array.from({ length: rev.rating || 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className="h-4 w-4 fill-amber-400 text-amber-400"
                          />
                        ))}
                      </div>
                      <p className="text-sm text-[#121212]/80 leading-relaxed">
                        {rev.comment}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-black/[0.04]">
                      <span className="text-xs sm:text-sm font-bold text-[#111111] block">
                        {rev.authorName}
                      </span>
                      <span className="text-[11px] font-medium text-[#888880] block">
                        Acheteur Vérifié{" "}
                        {rev.authorCity ? `· ${rev.authorCity}` : ""}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : isOwner && isEditMode ? (
              <div
                onClick={() => setEditingSection(reviewsSection)}
                className="border-2 border-dashed border-amber-400/80 bg-amber-50/40 rounded-3xl p-8 text-center space-y-2 cursor-pointer hover:bg-amber-50 transition-colors"
              >
                <div className="text-xs font-black text-amber-950">
                  + Ajouter des Avis Clients
                </div>
                <p className="text-[11px] text-amber-800">
                  Aucun avis actuellement. Le bloc est masqué pour le public
                  tant qu'il est vide.
                </p>
              </div>
            ) : null}
          </section>
        )}

      {/* ========================================================================= */}
      {/* 4. NEWSLETTER KAELIS */}
      {/* ========================================================================= */}
      {newsletterSection &&
        (newsletterSection.isVisible || isEditMode) &&
        (newsletterTitle || newsletterSubtitle || isEditMode) && (
          <section style={ord("sec_newsletter")} className="relative group max-w-4xl mx-auto px-4 sm:px-6 pt-6 pb-6 text-center space-y-6">
            {isOwner && isEditMode && (
              <button
                type="button"
                onClick={() => setEditingSection(newsletterSection)}
                className="absolute top-2 right-4 z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 text-black text-xs font-black shadow-lg hover:bg-amber-400 transition-all cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Modifier la Newsletter</span>
              </button>
            )}

            <div className="space-y-2.5">
              <h2 className="text-2xl sm:text-3xl font-semibold text-[#121212] tracking-tight">
                {newsletterTitle}
              </h2>
              {newsletterSubtitle && (
                <p className="text-xs sm:text-sm text-[#666660] font-normal leading-relaxed max-w-xl mx-auto">
                  {newsletterSubtitle}
                </p>
              )}
            </div>

            {newsletterSubscribed ? (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>
                  Merci ! Vous êtes bien inscrit(e) à notre newsletter.
                </span>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (newsletterEmail.trim()) {
                    setNewsletterSubscribed(true);
                  }
                }}
                className="flex flex-col sm:flex-row items-center justify-center gap-3 max-w-md mx-auto"
              >
                <input
                  type="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder={
                    newsletterSection?.content?.placeholder ||
                    "Votre adresse e-mail"
                  }
                  className="w-full h-12 px-4 rounded-md border border-[#121212]/20 bg-white text-sm text-[#121212] focus:outline-hidden focus:border-[#121212]"
                />
                <button
                  type="submit"
                  className="w-full sm:w-auto h-12 px-7 rounded-md font-semibold text-sm text-white hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                  style={{ backgroundColor: themePrimary }}
                >
                  {newsletterSection?.content?.buttonText || "S'abonner"}
                </button>
              </form>
            )}
          </section>
        )}

      {/* ========================================================================= */}
      {/* 5. NOTRE HISTOIRE (DISPOSITION 2 COLONNES KAELIS) */}
      {/* ========================================================================= */}
      {brandStorySection &&
        (brandStorySection.isVisible || isEditMode) &&
        (storyText || isEditMode) && (
          <section style={ord("sec_brand_story")}
            id="notre-histoire"
            className="relative group max-w-[1200px] mx-auto px-4 sm:px-6 pt-6 pb-6"
          >
            {isOwner && isEditMode && (
              <button
                type="button"
                onClick={() => setEditingSection(brandStorySection)}
                className="absolute top-2 right-4 z-30 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 text-black text-xs font-black shadow-lg hover:bg-amber-400 transition-all cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Modifier Notre Histoire</span>
              </button>
            )}

            <div className={cn("grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center", !storyImageUrl && "max-w-3xl mx-auto text-center")}>
              {/* Photo d'illustration à gauche (masquée si aucune image) */}
              <div className={cn("lg:col-span-6", !storyImageUrl && "hidden")}>
                <div className="relative aspect-4/3 w-full rounded-md overflow-hidden bg-[#F3F3F3]">
                  <img
                    src={storyImageUrl}
                    alt={storyTitle}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>

              {/* Texte à droite */}
              <div className={cn("space-y-6", storyImageUrl ? "lg:col-span-6" : "lg:col-span-12")}>
                <h2 className="text-2xl sm:text-3xl font-semibold text-[#121212] tracking-tight">
                  {storyTitle}
                </h2>
                <p className="text-sm sm:text-base text-[#121212]/75 leading-relaxed whitespace-pre-line">
                  {storyText}
                </p>
                <div>
                  <Link
                    href={storyCtaUrl}
                    className="inline-flex h-12 items-center justify-center px-7 rounded-md border border-[#121212] text-[#121212] text-sm font-semibold hover:bg-[#121212] hover:text-white transition-colors cursor-pointer"
                  >
                    {storyCtaText}
                  </Link>
                </div>
              </div>
            </div>
          </section>
        )}


      {/* TIROIR D'ÉDITION EN DIRECT (MODE ADMIN PROPRIÉTAIRE) */}
      <SectionEditorDrawer
        isOpen={Boolean(editingSection)}
        section={editingSection}
        onClose={() => setEditingSection(null)}
        onSave={handleSaveSection}
      />

      {/* BARRE D'ADMINISTRATION FLOTTANTE */}
      {false && isOwner && (
        <StorefrontAdminBar
          storeSlug={storeSlug}
          isPublished={storefront.isPublished}
          isEditMode={isEditMode}
          onToggleEditMode={handleToggleEditMode}
          onTogglePublish={handleTogglePublish}
        />
      )}
    </div>
  );
}
