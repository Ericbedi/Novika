"use client";

import { cleanSlug, safeDecode } from "@/lib/slug";
import React, { useState, useEffect, useMemo } from "react";
import type { CustomerReview } from "@/server/data/storefront-types";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { MOCK_STORES } from "@/mock-data/stores";
import {
  MOCK_ORDER_FORM_SETTINGS,
  MOCK_SHOP_GUARANTEES,
} from "@/mock-data/product-page-data";
import { NovikaProductPage } from "@/components/storefront/product/NovikaProductPage";
import {
  findProductInShopRaw,
  getShopProducts,
} from "@/lib/products-store";
import { Product } from "@/server/data/types";
import { QuantityOffer } from "@/server/data/product-page-types";
import {
  shouldDisplayUnavailableScreen,
  isProductVisibleOnStorefront,
} from "@/lib/stock-settings-store";
import {
  AlertTriangle,
  MessageCircle,
  Eye,
  Store as StoreIcon,
  ArrowRight,
  ShieldAlert,
} from "lucide-react";
import { ProductImage } from "@/components/ui/ProductImage";
import { useMoney, useStoreCurrency } from "@/lib/store-currency";
import { verifyPreviewToken } from "@/lib/storefront-urls";
import { getShopProductsRaw, saveShopProductsList } from "@/lib/products-store";
import { ensureProductImagesRemote } from "@/lib/upload-data-images";

export interface ProductDetailClientProps {
  storeSlug: string;
  productId: string;
  initialRaw?: {
    product: Product | null;
    isDeleted?: boolean;
    isArchived?: boolean;
    isDraft?: boolean;
    isUnpublished?: boolean;
    rawStoreStatus?: string;
  };
}

export function ProductCanonicalDetailPageClient({
  storeSlug,
  productId: productIdProp,
  initialRaw,
}: ProductDetailClientProps) {
  const fmt = useMoney();
  const storeCurrency = useStoreCurrency();
  const productId = safeDecode(productIdProp);
  const router = useRouter();
  const searchParams = useSearchParams();
  const [publishState, setPublishState] = useState<"idle" | "loading" | "error">("idle");
  const [publishMessage, setPublishMessage] = useState("");
  const [productReviews, setProductReviews] = useState<CustomerReview[]>([]);
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/reviews/product?store=${encodeURIComponent(storeSlug)}&product=${encodeURIComponent(productId)}`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled || !Array.isArray(d?.reviews)) return;
        setProductReviews(d.reviews.map((r: any, i: number) => ({
          id: `${productId}-${i}`,
          authorName: r.customer || "Client",
          authorCity: "",
          authorCountry: "",
          rating: Number(r.rating) || 0,
          comment: r.comment || "",
          date: r.date || "",
          verifiedPurchase: true,
          photos: Array.isArray(r.photos) ? r.photos : [],
          audio: r.audio || null,
        })));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [storeSlug, productId]);

  const urlTemplate = searchParams?.get("template") as any;
  const token = searchParams?.get("token");
  const isPreviewQuery = searchParams?.get("preview") === "true";

  // Récupération de la boutique pour le branding
  const store = useMemo(() => {
    return (
      MOCK_STORES.find((s) => s.slug === storeSlug) || {
        id: `store_${storeSlug}`,
        name: storeSlug
          .split("-")
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" "),
        slug: storeSlug,
        country: "TG",
        countryName: "Togo",
        flag: "🇹🇬",
        currency: "XOF",
        whatsappNumber: "+22890000000",
        role: "owner" as const,
      }
    );
  }, [storeSlug]);

  // État initial résolu avec tolérance (id, slug, short_code)
  const [productData, setProductData] = useState(() => {
    if (initialRaw?.product) return initialRaw;
    return findProductInShopRaw(storeSlug, productId);
  });
  const [isLoaded, setIsLoaded] = useState(Boolean(initialRaw?.product));
  const [isAdminUser, setIsAdminUser] = useState(false);
  // Blocs de la fiche : l'instantané local ne les contient pas, on les lit depuis l'API produit.
  const [apiPageBlocks, setApiPageBlocks] = useState<unknown>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/products?store=${encodeURIComponent(storeSlug)}&id=${encodeURIComponent(productId)}`)
      .then((res) => res.json())
      .then((data) => {
        const list: any[] = Array.isArray(data?.products) ? data.products : [];
        const found = list.find(
          (p: any) => p.id === productId || p.slug === productId || p.shortCode === productId || p.short_code === productId
        );
        if (!cancelled && found?.pageBlocks) setApiPageBlocks(found.pageBlocks);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [storeSlug, productId]);

  useEffect(() => {
    const raw = initialRaw?.product ? initialRaw : findProductInShopRaw(storeSlug, productId);
    if (raw.product) {
      setProductData(raw);
      setIsLoaded(true);
    } else {
      // Tentative de récupération distante via l'API Supabase avant de déclarer 404
      fetch(`/api/products?store=${encodeURIComponent(storeSlug)}&id=${encodeURIComponent(/^[A-Za-z0-9_-]+$/.test(productId) ? productId : cleanSlug(productId, productId))}`)
        .then((res) => res.json())
        .then((data) => {
          if (data?.products && data.products.length > 0) {
            // Identifiants uniques d'abord ; le slug n'est pas unique (plusieurs produits peuvent le partager)
            const list: Product[] = data.products;
            const found =
              list.find((p: Product) => p.id === productId) ||
              list.find((p: Product) => (p as any).legacy_id === productId) ||
              list.find((p: Product) => p.shortCode === productId || p.short_code === productId) ||
              list.find((p: Product) => p.slug === productId);
            if (found) {
              setProductData({
                product: found,
                isDeleted: Boolean(found.deletedAt),
                isUnpublished: !found.published_to_storefront,
              });
            } else {
              setProductData(raw);
            }
          } else {
            setProductData(raw);
          }
        })
        .catch(() => {
          setProductData(raw);
        })
        .finally(() => {
          setIsLoaded(true);
        });
    }

    // Détection rôle admin connecté
    try {
      const activeRole = localStorage.getItem("novika_active_role");
      const hasCookieRole =
        document.cookie.includes("novika_active_role=owner") ||
        document.cookie.includes("novika_active_role=admin");
      setIsAdminUser(
        activeRole === "owner" ||
        activeRole === "admin" ||
        activeRole === "manager" ||
        hasCookieRole
      );
    } catch {
      setIsAdminUser(false);
    }
  }, [storeSlug, productId, initialRaw]);

  const product = productData.product;
  const isTokenValid = useMemo(() => {
    if (!token || !product) return false;
    return verifyPreviewToken(token, product.id, storeSlug);
  }, [token, product, storeSlug]);

  const isPreview = isPreviewQuery || isTokenValid;

  // Redirection 301 / replace vers l'URL canonique (/produits/{slug}) si accédé via id ou short_code
  useEffect(() => {
    if (
      isLoaded &&
      product &&
      product.slug &&
      !isPreview &&
      !productData.isUnpublished &&
      !productData.isDeleted
    ) {
      const canonicalSlug = product.slug;
      if (productId !== canonicalSlug) {
        router.replace(`/produits/${canonicalSlug}`);
      }
    }
  }, [isLoaded, product, productId, isPreview, productData, router, storeSlug]);

  // =========================================================================
  // CAS 1 : PRODUIT INTROUVABLE OU EN CORBEILLE -> PAGE 404 DE LA BOUTIQUE
  // =========================================================================
  if (isLoaded && (!product || productData.isDeleted)) {
    const diagnosticReason = productData.isDeleted
      ? `Ce produit existe mais a été déplacé dans la corbeille le ${new Date(product?.deletedAt || "").toLocaleDateString("fr-FR")}.`
      : `Aucun produit ne correspond à l'identifiant, slug ou code court « ${productId} » dans le catalogue de la boutique « ${storeSlug} ».`;

    return (
      <div className="min-h-[70vh] flex items-center justify-center py-16 px-4">
        <title>{`Page introuvable · ${store.name}`}</title>
        <meta name="robots" content="noindex, nofollow" />

        <div className="max-w-md w-full mx-auto text-center space-y-6 bg-white p-8 sm:p-10 rounded-3xl border border-[#E6E0D4] shadow-xs">
          {/* Logo ou Identité de la boutique */}
          <div className="flex items-center justify-center gap-2.5 pb-2">
            <div className="w-10 h-10 rounded-2xl bg-[#111111] text-[#FAF8F5] flex items-center justify-center font-black text-sm shadow-2xs">
              {store.name.slice(0, 2).toUpperCase()}
            </div>
            <div className="text-left">
              <span className="block text-xs font-black text-[#111111] leading-tight">
                {store.name}
              </span>
              <span className="text-[10px] text-[#888880]">Vitrine officielle</span>
            </div>
          </div>

          <div className="w-16 h-16 mx-auto rounded-2xl bg-black/[0.04] flex items-center justify-center text-xl font-black text-[#666660]">
            404
          </div>

          <div className="space-y-2">
            <h1 className="text-xl sm:text-2xl font-black text-[#111111] tracking-tight">
              Page ou produit introuvable
            </h1>
            <p className="text-xs sm:text-sm text-[#666660] leading-relaxed">
              L'article que vous recherchez n'existe pas ou n'est plus répertorié dans la boutique <strong>{store.name}</strong>.
            </p>
          </div>

          <div className="pt-2 flex flex-col gap-2.5">
            <Link
              href={`/boutique/${storeSlug}`}
              className="w-full px-5 py-3 rounded-2xl bg-[#111111] text-[#FAF8F5] text-xs font-black hover:bg-black transition-colors flex items-center justify-center gap-2 shadow-xs"
            >
              <StoreIcon className="w-4 h-4" />
              <span>Retourner à l'accueil de la boutique</span>
            </Link>

            <Link
              href={`/boutique/${storeSlug}/catalogue`}
              className="w-full px-5 py-3 rounded-2xl bg-white border border-[#E6E0D4] text-[#111111] text-xs font-bold hover:bg-[#FAF8F5] transition-colors flex items-center justify-center gap-2"
            >
              <span>Consulter le catalogue</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Diagnostic technique affiché uniquement si administrateur connecté */}
          {(isAdminUser || isPreview) && (
            <div className="mt-6 pt-5 border-t border-amber-200/80 bg-amber-50/60 p-3.5 rounded-2xl text-left space-y-1.5">
              <div className="flex items-center gap-1.5 text-amber-900 font-black text-[11px]">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-700" />
                <span>Diagnostic Administrateur Kelio</span>
              </div>
              <p className="text-[11px] text-amber-800 leading-snug">
                {diagnosticReason}
              </p>
              <div className="pt-1 flex items-center justify-between text-[10px] text-amber-900 font-bold">
                <span>Boutique : {storeSlug}</span>
                <Link
                  href={`/app/${storeSlug}/produits`}
                  className="underline hover:text-black"
                >
                  Gérer les produits &rarr;
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center py-16 px-4">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-black/10 border-t-[#111111] animate-spin" />
          <p className="text-xs text-[#888880]">Chargement de la fiche produit...</p>
        </div>
      </div>
    );
  }

  // =========================================================================
  // CAS 2 : PRODUIT BROUILLON OU NON PUBLIÉ (SANS MODE PRÉVISUALISATION)
  // =========================================================================
  if (isLoaded && productData.isUnpublished && !isPreview) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center py-16 px-4">
        <title>{`Produit indisponible · ${store.name}`}</title>
        <meta name="robots" content="noindex, nofollow" />

        <div className="max-w-md w-full mx-auto text-center space-y-6 bg-white p-8 sm:p-10 rounded-3xl border border-[#E6E0D4] shadow-xs">
          {/* Logo Boutique */}
          <div className="flex items-center justify-center gap-2.5 pb-2">
            <div className="w-10 h-10 rounded-2xl bg-[#111111] text-[#FAF8F5] flex items-center justify-center font-black text-sm shadow-2xs">
              {store.name.slice(0, 2).toUpperCase()}
            </div>
            <div className="text-left">
              <span className="block text-xs font-black text-[#111111] leading-tight">
                {store.name}
              </span>
              <span className="text-[10px] text-[#888880]">Vitrine officielle</span>
            </div>
          </div>

          <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-100/70 border border-amber-200 text-amber-800 flex items-center justify-center text-2xl font-black">
            <AlertTriangle className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <span className="text-xs font-black text-amber-800 bg-amber-100/60 px-2.5 py-1 rounded-full">
              Non disponible
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-[#111111] tracking-tight">
              Produit indisponible
            </h1>
            <p className="text-xs sm:text-sm text-[#666660] leading-relaxed">
              Ce produit n'est pas encore disponible à la vente dans notre boutique. Notre équipe prépare actuellement sa mise en ligne.
            </p>
          </div>

          <div className="pt-2 flex flex-col gap-2.5">
            <Link
              href={`/boutique/${storeSlug}`}
              className="w-full px-5 py-3 rounded-2xl bg-[#111111] text-[#FAF8F5] text-xs font-black hover:bg-black transition-colors flex items-center justify-center gap-2 shadow-xs"
            >
              <StoreIcon className="w-4 h-4" />
              <span>Retourner à l'accueil de la boutique</span>
            </Link>

            <Link
              href={`/boutique/${storeSlug}/catalogue`}
              className="w-full px-5 py-3 rounded-2xl bg-white border border-[#E6E0D4] text-[#111111] text-xs font-bold hover:bg-[#FAF8F5] transition-colors flex items-center justify-center gap-2"
            >
              <span>Voir les autres articles disponibles</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Diagnostic si admin connecté tentant d'accéder sans jeton */}
          {isAdminUser && (
            <div className="mt-6 pt-5 border-t border-amber-200/80 bg-amber-50/60 p-3.5 rounded-2xl text-left space-y-2">
              <div className="flex items-center gap-1.5 text-amber-900 font-black text-[11px]">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-700" />
                <span>Diagnostic Administrateur</span>
              </div>
              <p className="text-[11px] text-amber-800 leading-snug">
                Ce produit est en statut <strong>{product.productStatus || product.status || "brouillon"}</strong> et n'est pas publié pour les clients.
              </p>
              <div className="pt-1 flex items-center justify-between">
                <Link
                  href={`/produits/${product.slug || product.id}?preview=true`}
                  className="inline-flex items-center gap-1 text-[11px] font-black text-amber-900 bg-amber-200/70 hover:bg-amber-200 px-3 py-1.5 rounded-xl transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>Ouvrir en mode aperçu</span>
                </Link>
                <Link
                  href={`/app/${storeSlug}/produits/${product.id}/modifier`}
                  className="text-[11px] font-bold text-amber-900 underline hover:text-black"
                >
                  Modifier le produit
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // CAS 3 : ÉCRAN SPÉCIAL RUPTURE DE STOCK (Prompt 16-b)
  // =========================================================================
  if (isLoaded && shouldDisplayUnavailableScreen(product, storeSlug) && !isPreview) {
    const phone = (store as any).whatsappNumber || (store as any).phone || "+22890000000";
    const cleanPhone = phone.replace(/\D/g, "");
    const waText = encodeURIComponent(
      `Bonjour ${store.name}, je souhaitais commander "${product.title || product.name}" mais il est temporairement indisponible. Pouvez-vous me prévenir dès son réassort ou me conseiller un produit similaire ?`
    );
    const waUrl = `https://wa.me/${cleanPhone}?text=${waText}`;

    const allShopProducts = getShopProducts(storeSlug);
    const suggestions = allShopProducts
      .filter((p) => p.id !== product.id && isProductVisibleOnStorefront(p, storeSlug))
      .slice(0, 4);

    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-20 space-y-12">
        <meta name="robots" content="noindex, nofollow" />

        <div className="max-w-xl mx-auto text-center space-y-5 p-8 rounded-3xl bg-[#FAF8F5] border border-black/[0.08] shadow-2xs">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-100/80 border border-amber-200 text-amber-800 flex items-center justify-center">
            <AlertTriangle className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <span className="text-xs font-black text-[#C2410C] bg-orange-100/60 px-2.5 py-1 rounded-full">
              Disponibilité
            </span>
            <h1 className="text-xl sm:text-2xl font-black text-[#111111] tracking-tight">
              Produit indisponible pour le moment
            </h1>
            <p className="text-xs sm:text-sm text-[#666660] leading-relaxed max-w-md mx-auto">
              L'article <strong>{product.title || product.name}</strong> est actuellement épuisé. Notre équipe prépare un réapprovisionnement express.
            </p>
          </div>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="btn-whatsapp-unavailable"
              className="w-full sm:w-auto px-5 py-3 rounded-2xl bg-[#25D366] hover:bg-[#20ba5a] text-white text-xs font-black flex items-center justify-center gap-2 shadow-xs transition-all"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Me prévenir sur WhatsApp</span>
            </a>

            <Link
              href={`/boutique/${storeSlug}/catalogue`}
              className="w-full sm:w-auto px-5 py-3 rounded-2xl bg-white border border-black/[0.1] text-xs font-bold text-[#111111] hover:bg-[#FAF8F5] transition-colors"
            >
              Voir d'autres produits
            </Link>
          </div>
        </div>

        {suggestions.length > 0 && (
          <div className="space-y-6 pt-4 border-t border-black/[0.08]">
            <div className="text-center space-y-1">
              <h2 className="text-base sm:text-lg font-black text-[#111111]">
                Ces articles disponibles pourraient vous intéresser
              </h2>
              <p className="text-xs text-[#666660]">
                Sélectionnés avec soin pour vous parmi nos meilleures ventes en stock.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {suggestions.map((sug) => {
                const sugPrice = sug.price || sug.salePrice || 0;
                return (
                  <Link
                    key={sug.id}
                    href={`/produits/${sug.slug || sug.id}`}
                    className="group rounded-2xl border border-black/[0.08] bg-white p-3 space-y-2.5 hover:border-black/20 transition-all shadow-2xs flex flex-col justify-between"
                  >
                    <div className="aspect-square rounded-xl overflow-hidden bg-black/[0.03] relative">
                      <ProductImage
                        src={sug.images?.[0]}
                        alt={sug.title || sug.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-xs font-bold text-[#111111] line-clamp-2 leading-snug">
                        {sug.title || sug.name}
                      </h3>
                      <p className="text-xs font-black text-[#C2410C]">
                        {fmt(sugPrice)}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // CAS 4 : AFFICHAGE NORMAL DU PRODUIT (OU EN MODE APERÇU ADMINISTRATEUR)
  // =========================================================================
  const productPrice = product.price || product.salePrice || 0;
  const productOffers: QuantityOffer[] =
    product.showQuantityOffers && Array.isArray(product.quantityOffers) && product.quantityOffers.length > 0
      ? [...product.quantityOffers].sort((a, b) => (a.quantity || 0) - (b.quantity || 0)).map((qo) => ({
        id: qo.id,
        productId: product.id,
        quantity: qo.quantity,
        label: qo.label?.trim() || (qo.quantity === 1 ? "1 Unité" : `${qo.quantity} Unités`),
        unitPrice: qo.unitPrice || Math.round(qo.totalPrice / (qo.quantity || 1)),
        totalPrice: qo.totalPrice,
        badge: qo.badgeText || (qo as any).badge,
        savingsAmount:
          productPrice * qo.quantity > qo.totalPrice
            ? productPrice * qo.quantity - qo.totalPrice
            : 0,
        isPopular: Boolean(qo.badgeText?.toLowerCase().includes("populaire")),
        isDefault: Boolean(qo.isDefault),
        savingsText: qo.savingsText?.trim() || undefined,
        badgeColor: qo.badgeColor || undefined,
      }))
      : [];

  const isProductLive =
    (product.productStatus || product.status || "active") === "active" &&
    product.published_to_storefront !== false &&
    !product.hiddenFromCatalog &&
    !productData.isUnpublished;

  return (
    <>
      {/* Bandeau d'aperçu administrateur : uniquement si le produit n'est pas encore publié */}
      {isPreview && !isProductLive && (
        <>
        <div
          data-testid="admin-preview-banner"
          className="sticky top-0 z-50 bg-amber-500 text-black px-4 py-2.5 text-xs font-bold shadow-md flex items-center justify-between"
        >
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 shrink-0" />
            <span>
              {isProductLive
                ? "Aperçu administrateur : ce produit est publié, vos clients peuvent le commander."
                : "Aperçu : ce produit n'est pas encore publié sur la vitrine officielle."}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!isProductLive && (
            <button
              type="button"
              data-testid="btn-publish-now"
              disabled={publishState === "loading"}
              onClick={async () => {
                setPublishState("loading");
                setPublishMessage("");
                try {
                  const base = {
                    ...product,
                    status: "active",
                    productStatus: "active",
                    hiddenFromCatalog: false,
                    published_to_storefront: true,
                  } as unknown as Product;
                  const live = (await ensureProductImagesRemote(storeSlug, base)).product;
                  const res = await fetch("/api/products/sync", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ storeSlug, products: [live] }),
                  });
                  const data = await res.json().catch(() => ({}));
                  if (!res.ok || !data.success || data.report?.error_count > 0) {
                    setPublishState("error");
                    setPublishMessage(data.error || "Publication impossible. Reconnectez-vous puis réessayez.");
                    return;
                  }
                  const list = getShopProductsRaw(storeSlug).map((p) =>
                    p.id === product.id ? ({ ...p, ...live } as Product) : p
                  );
                  saveShopProductsList(storeSlug, list);
                  window.location.href = `/produits/${product.slug || product.id}`;
                } catch {
                  setPublishState("error");
                  setPublishMessage("Connexion impossible, réessayez.");
                }
              }}
              className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-60 text-[11px] font-bold transition-colors cursor-pointer"
            >
              {publishState === "loading" ? "Publication…" : "Publier maintenant"}
            </button>
            )}
            <Link
              href={`/app/${storeSlug}/produits/${product.id}/modifier`}
              className="px-2.5 py-1 rounded-lg bg-black text-white hover:bg-neutral-800 text-[11px] font-bold transition-colors"
            >
              Modifier le produit &rarr;
            </Link>
          </div>
        </div>
        {publishState === "error" && (
          <div className="bg-red-600 text-white px-4 py-1.5 text-xs font-bold">{publishMessage}</div>
        )}
        </>
      )}

      {/* Balise SEO noindex si en mode preview */}
      {isPreview && (
        <meta name="robots" content="noindex, nofollow" />
      )}

      {/* Données structurées JSON-LD Schema.org Product */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          // « < » échappé : un texte contenant </script> ne peut pas sortir de la balise
          __html: JSON.stringify({
            "@context": "https://schema.org/",
            "@type": "Product",
            name: product.title || product.name,
            image: product.images || [],
            description: product.description || "",
            offers: {
              "@type": "Offer",
              priceCurrency: storeCurrency,
              price: productPrice,
              availability: "https://schema.org/InStock",
              itemCondition: "https://schema.org/NewCondition",
            },
          }).replace(/</g, "\\u003c"),
        }}
      />

      <NovikaProductPage
        product={(apiPageBlocks ? { ...product, pageBlocks: apiPageBlocks } : product) as any}
        settings={MOCK_ORDER_FORM_SETTINGS}
        quantityOffers={productOffers}
        reviews={productReviews}
        guarantees={MOCK_SHOP_GUARANTEES}
        storeSlug={storeSlug}
        template={urlTemplate || (product as any).pageTemplate || (product as any).template}
      />
    </>
  );
}
