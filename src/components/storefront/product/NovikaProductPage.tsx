"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Truck,
  Star,
  Clock,
  MessageCircle,
  Share2,
  ChevronRight,
  Package,
  ShoppingBag,
  Check,
  Sparkles,
  Heart,
  Zap,
  Leaf,
  Smile,
  Flame,
  CreditCard,
  Undo2,
  BadgeCheck,
} from "lucide-react";
import { addToCart, openCartDrawer } from "@/lib/cart-store";
import { Product } from "@/server/data/types";
import { QuantityOffer, OrderFormSettings, ShopGuarantee } from "@/server/data/product-page-types";
import { CustomerReview } from "@/server/data/storefront-types";
import { ProductGallery } from "./ProductGallery";
import { ScarcityStockBadge } from "./ScarcityStockBadge";
import { Reveal } from "./reveal";
import { readableTextColor } from "@/lib/order-form-config";
import { StickyMobileCta } from "./StickyMobileCta";
import { StandardOrderForm } from "@/components/storefront/standard-order-form";
import { VariantPicker } from "@/components/storefront/product/variant-picker";
import { ProductDescription } from "@/components/products/product-description";
import { ProductBlocks, normalizeBlocks } from "@/components/storefront/product/ProductBlocks";
import { useCurrencyLabel, useMoney } from "@/lib/store-currency";
import { ProductPageTemplateType } from "@/lib/theme-engine/types";
import { cn } from "@/lib/utils";
import { useShopBrand } from "@/lib/use-shop-brand";
import { makeTr, normalizeLang } from "@/lib/storefront-i18n";

// Masqué par réglage : quantité, « Ajouter au panier » et « Je commande ».
// La commande se fait via le formulaire intégré. Repasser à true pour réafficher.
const SHOW_QUICK_BUY_ACTIONS = false;

// Mode du formulaire de commande : "popup" (fenêtre ouverte par le bouton « Commander maintenant »)
// ou "inline" (formulaire affiché dans la page).

function BenefitIcon({ icon, className }: { icon?: string; className?: string }) {
  switch (icon) {
    case "sparkles":
      return <Sparkles className={className} />;
    case "shield":
      return <ShieldCheck className={className} />;
    case "heart":
      return <Heart className={className} />;
    case "zap":
      return <Zap className={className} />;
    case "star":
      return <Star className={className} />;
    case "leaf":
      return <Leaf className={className} />;
    case "smile":
      return <Smile className={className} />;
    case "flame":
      return <Flame className={className} />;
    case "clock":
      return <Clock className={className} />;
    case "check":
    default:
      return <Check className={className} />;
  }
}

interface NovikaProductPageProps {
  product: Product;
  quantityOffers?: QuantityOffer[];
  settings: OrderFormSettings;
  reviews?: CustomerReview[];
  guarantees?: ShopGuarantee[];
  storeSlug: string;
  template?: ProductPageTemplateType;
}

/**
 * Couleur propre à chaque formule : la teinte tourne d'un angle d'or (137.5°)
 * à chaque index, donc deux formules ne reprennent jamais la même couleur,
 * quel que soit leur nombre.
 */
function hslToHex(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return "#" + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
}

/**
 * Couleur du badge d'une formule. La couleur enregistrée n'est gardée que si elle est propre à
 * cette formule ; si toutes les formules du produit ont la même, chacune prend sa propre teinte.
 */
function badgeColorFor(offer: { badgeColor?: string }, idx: number, offers: { badgeColor?: string }[]): string {
  const stored = offers.map((o) => o.badgeColor || "");
  const distinct = stored.every(Boolean) && new Set(stored).size === stored.length;
  if (distinct && offer.badgeColor) return offer.badgeColor;
  return formulaTint(idx).accent;
}

function formulaTint(idx: number): { bg: string; accent: string } {
  const hue = (idx * 137.508) % 360;
  return {
    bg: hslToHex(hue, 0.9, 0.92),
    accent: hslToHex(hue, 0.88, 0.62),
  };
}

export function NovikaProductPage({
  product,
  quantityOffers = [],
  settings,
  reviews = [],
  guarantees = [],
  storeSlug,
  template = "standard",
}: NovikaProductPageProps) {
  const fmt = useMoney();
  const curLabel = useCurrencyLabel();
  // Ajoute le signe de la devise après un montant saisi en texte libre (« Économisez 40.000 »), sans toucher aux pourcentages.
  const withCurrency = (text: string) =>
    /\d/.test(text) && !/(%|FCFA|CFA|XOF|XAF|GNF|GHS|NGN|€|\$|£)/i.test(text) ? `${text.trim()} ${curLabel}` : text;
  const activeTemplate: ProductPageTemplateType =
    (product as any).pageTemplate || (product as any).template === "Page de vente longue"
      ? "long_form"
      : (product as any).template === "Minimal"
      ? "minimal"
      : template || "standard";
  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    product.variants && product.variants.length > 0 ? product.variants[0].id : ""
  );

  // Formule présélectionnée par le vendeur (sinon 1 unité)
  const [selectedPackQuantity, setSelectedPackQuantity] = useState<number>(
    () => (product.showQuantityOffers ? quantityOffers.find((q) => q.isDefault)?.quantity : undefined) || 1
  );
  const [copiedLink, setCopiedLink] = useState(false);
  const shopBrandForButton = useShopBrand(storeSlug);
  const tr = makeTr(normalizeLang(shopBrandForButton.lang));
  const [addedToCartAnim, setAddedToCartAnim] = useState(false);

  const handleAddToCart = () => {
    const activeVar = (product.variants || []).find((v) => v.id === selectedVariantId);
    const unitPrice = activeVar?.price || product.price || product.salePrice || 0;
    const title = product.title || product.name || "Produit";
    const image = product.images?.[0] || "";

    // Meta Pixel : « AddToCart » au clic sur « Ajouter au panier » (même source que les autres événements du suivi)
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("novika:add_to_cart", {
          detail: { productId: product.id, productName: title, amount: unitPrice, currency: undefined },
        })
      );
    }

    addToCart(storeSlug, {
      productId: product.id,
      variantId: activeVar?.id,
      name: title,
      variantName: activeVar?.title || activeVar?.name,
      image,
      unitPrice,
      quantity: selectedPackQuantity,
      stock: realStock,
    });

    setAddedToCartAnim(true);
    setTimeout(() => setAddedToCartAnim(false), 2000);
    openCartDrawer(storeSlug);
  };

  // Prix catalogue réel et prix de comparaison réel
  const activeVariant = (product.variants || []).find((v) => v.id === selectedVariantId);
  const basePrice = activeVariant?.price || product.price || product.salePrice || 0;
  const compareAtPrice = product.compareAtPrice || 0;

  // Calcul du prix selon le pack d'offres
  const currentOffer = quantityOffers.find((q) => q.quantity === selectedPackQuantity);
  const effectivePrice = currentOffer?.totalPrice || basePrice * selectedPackQuantity;

  // Stock réel & Suivi de stock (Prompt 17-L : si suivi désactivé, le produit n'est pas en rupture à tort)
  const isStockTracked = product.trackStock !== false && product.trackQuantity !== false;
  const realStock =
    product.availableStock !== undefined
      ? product.availableStock
      : product.stockCount !== undefined
      ? product.stockCount
      : product.stock !== undefined
      ? product.stock
      : 0;
  // Les commandes restent toujours possibles, même sans stock
  const isOutOfStock = false;
  void isStockTracked;
  void realStock;

  // Avis réels de commandes livrées
  const deliveredReviews = reviews.filter((r) => r.verifiedPurchase);
  const pageBlocks = normalizeBlocks((product as any).pageBlocks);
  // Aucune note inventée : la ligne d'avis n'apparaît qu'avec de vrais avis de clients livrés
  const averageRating =
    deliveredReviews.length > 0
      ? (deliveredReviews.reduce((acc, r) => acc + r.rating, 0) / deliveredReviews.length).toFixed(1)
      : "0";
  const reviewCount = deliveredReviews.length;

  const handleShare = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  return (
    <div className="max-w-[1520px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-10 space-y-12 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] sm:pb-12 overflow-x-hidden w-full safe-area-top">
      {/* Grille principale : Galerie (gauche) & Fiche d'achat COD (droite) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-10 items-start">
        {/* Colonne Galerie (6 colonnes sur grand écran) */}
        <div className="space-y-4 sf-enter">
          <ProductGallery
            images={product.images || []}
            productTitle={product.title || product.name}
            activeVariantImage={activeVariant?.image}
            selectedVariantId={selectedVariantId}
            videoUrl={(product as any).videoUrl}
          />
        </div>

        {/* Colonne Détails & Formulaire COD (6 colonnes sur grand écran) */}
        <div className="space-y-6 sf-enter" style={{ ["--sf-delay" as string]: "140ms" }}>
          {/* En-tête : Titre, Étoiles réelles & Partage */}
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-4">
              <h1 className="text-xl sm:text-3xl font-semibold text-[var(--sf-ink,#0A0A0A)] tracking-tight leading-tight">
                {product.title || product.name}
              </h1>
            </div>

            {/* Note et avis réels (masqués s'il n'y en a pas encore) */}
            {reviewCount > 0 && (
            <div className="flex items-center gap-2 text-sm">
              <div className="flex items-center gap-0.5 text-amber-500">
                {[...Array(5)].map((_, i) => (
                  <Star
                    key={i}
                    className={cn(
                      "w-3.5 h-3.5",
                      i < Math.round(Number(averageRating))
                        ? "fill-amber-400 text-amber-500"
                        : "text-gray-300"
                    )}
                  />
                ))}
              </div>
              <span className="font-semibold text-[var(--sf-ink,#0A0A0A)]">{averageRating}</span>
              <span className="text-[var(--sf-ink,#0A0A0A)] font-semibold">{reviewCount} avis de clients livrés</span>
            </div>
            )}

            {/* Prix (identique pour tous les produits, suit la formule ou la quantité choisie) */}
            <div className="flex items-baseline gap-3 pt-1">
              <span className="text-2xl sm:text-3xl font-bold text-[var(--sf-ink,#0A0A0A)]">{fmt(effectivePrice)}</span>
              {compareAtPrice > basePrice && (
                <span className="text-sm sm:text-base text-[var(--sf-ink,#0A0A0A)] line-through">
                  {fmt(compareAtPrice * selectedPackQuantity)}
                </span>
              )}
            </div>
          </div>

          {/* Variantes du produit : un groupe de boutons par option (Couleur, Taille…) */}
          {product.variants && product.variants.length > 1 && (
            <VariantPicker
              variants={product.variants}
              selectedVariantId={selectedVariantId}
              onChange={setSelectedVariantId}
            />
          )}

          {/* Nouveau bloc Bénéfices du produit (Prompt 17-L) */}
          {product.benefits?.items &&
            product.benefits.items.some((b) => b.title && b.title.trim()) && (
              <div
                data-testid="product-benefits-block"
                className="rounded-lg border border-black/[0.08] bg-[var(--sf-soft2,#FAFAF9)] p-5 sm:p-6 space-y-3.5"
              >
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-md text-[var(--sf-ink,#0A0A0A)] flex items-center justify-center shrink-0" style={{ backgroundColor: "#F3F3F1" }}>
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm sm:text-base font-semibold text-[var(--sf-ink,#0A0A0A)]">
                    {product.benefits.title || tr("Pourquoi vous allez l'aimer")}
                  </h3>
                </div>

                <div className="space-y-2.5">
                  {product.benefits.items
                    .filter((b) => b.title && b.title.trim())
                    .map((b) => (
                      <div key={b.id} className="flex items-start gap-3">
                        <div className="w-6 h-6 rounded-lg bg-emerald-50 text-[var(--sf-ink,#0A0A0A)] border border-emerald-200/60 flex items-center justify-center shrink-0 mt-0.5">
                          <BenefitIcon icon={b.icon} className="w-3.5 h-3.5" />
                        </div>
                        <div className="space-y-0.5 min-w-0 flex-1">
                          <h4 className="text-sm font-semibold text-[var(--sf-ink,#0A0A0A)] leading-snug">
                            {b.title}
                          </h4>
                          {b.description && (
                            <p className="text-[13px] text-[var(--sf-ink,#0A0A0A)] leading-relaxed">
                              {b.description}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                </div>

                {product.benefits.footerNote && (
                  <p className="text-[13px] font-bold text-[var(--sf-ink,#0A0A0A)] pt-2.5 border-t border-black/[0.06]">
                    {product.benefits.footerNote}
                  </p>
                )}
              </div>
            )}

          {/* Offres de formules groupées (uniquement si activées et configurées par l'admin, Prompt 17-L) */}
          {product.showQuantityOffers && quantityOffers.length > 0 ? (
            <div className="space-y-2.5">
              <label className="text-sm font-semibold text-[var(--sf-ink,#0A0A0A)] flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-[var(--sf-ink,#0A0A0A)]" />
                <span>{tr("Choisissez votre formule")}</span>
              </label>
              <div className="space-y-2">
                {quantityOffers.map((offer, idx) => {
                  const isSelected = selectedPackQuantity === offer.quantity;
                  const tint = formulaTint(idx);

                  return (
                    <div
                      key={offer.id}
                      onClick={() => setSelectedPackQuantity(offer.quantity)}
                      style={{ "--d": `${idx * 90}ms`, "--tint": tint.bg, "--accent": tint.accent } as React.CSSProperties}
                      className={cn(
                        "sf-card-in relative p-3.5 rounded-2xl border-2 flex items-center justify-between cursor-pointer",
                        "transition-[border-color,background-color,box-shadow,transform] duration-300 ease-out motion-reduce:transition-none",
                        "active:scale-[0.98] motion-reduce:active:scale-100",
                        isSelected
                          ? "sf-glow border-[#0A0A0A] -translate-y-0.5 shadow-[0_14px_28px_-14px_rgba(0,0,0,0.45)]"
                          : "border-black/[0.08] bg-white hover:-translate-y-0.5 hover:shadow-[0_10px_20px_-14px_rgba(0,0,0,0.35)]"
                      )}
                      data-selected={isSelected ? "true" : "false"}
                    >
                      {!isSelected && (
                        <span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 transition-opacity duration-300 hover:opacity-100" style={{ background: tint.bg }} />
                      )}
                      <div className="flex items-center gap-3">
                        <div
                          className={cn(
                            "relative w-6 h-6 rounded-full border-2 flex items-center justify-center transition-[background-color,border-color] duration-300 motion-reduce:transition-none",
                            isSelected ? "border-[#0A0A0A]" : "border-gray-300"
                          )}
                          style={isSelected ? { background: tint.accent } : undefined}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5 text-[var(--sf-ink,#0A0A0A)] sf-check-bounce" strokeWidth={3.5} />}
                        </div>
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-[var(--sf-ink,#0A0A0A)]">
                              {offer.label}
                            </span>
                          </div>
                          {offer.savingsText ? (
                            <p className="text-[13px] font-bold text-[var(--sf-ink,#0A0A0A)]">{withCurrency(offer.savingsText)}</p>
                          ) : offer.savingsAmount && offer.savingsAmount > 0 ? (
                            <p className="text-[13px] font-bold text-[var(--sf-ink,#0A0A0A)]">
                              Économisez {fmt(offer.savingsAmount)}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 text-right shrink-0">
                        {offer.badge && (
                          <span
                            className="px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap"
                            style={{
                              backgroundColor: badgeColorFor(offer, idx, quantityOffers),
                              color: readableTextColor(badgeColorFor(offer, idx, quantityOffers)),
                            }}
                          >
                            {offer.badge}
                          </span>
                        )}
                        <span
                          key={isSelected ? "on" : "off"}
                          className={cn("inline-block text-sm font-semibold text-[var(--sf-ink,#0A0A0A)]", isSelected && "sf-offer-price")}
                        >
                          {fmt(offer.totalPrice)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Sélecteur de quantité simple (− 1 +) si aucune formule (Prompt 17-L) */
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-[var(--sf-ink,#0A0A0A)] block">
                Quantité
              </label>
              <div className="inline-flex items-center rounded-md border-2 border-black/[0.1] bg-white p-1">
                <button
                  type="button"
                  onClick={() => setSelectedPackQuantity((prev) => Math.max(1, prev - 1))}
                  disabled={selectedPackQuantity <= 1 || isOutOfStock}
                  className="w-9 h-9 rounded-md flex items-center justify-center font-semibold text-sm text-[var(--sf-ink,#0A0A0A)] hover:bg-[var(--sf-soft2,#FAFAF9)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  aria-label="Diminuer la quantité"
                >
                  −
                </button>
                <span className="w-10 text-center text-sm font-semibold text-[var(--sf-ink,#0A0A0A)]">
                  {selectedPackQuantity}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedPackQuantity((prev) => prev + 1)}
                  disabled={false}
                  className="w-9 h-9 rounded-md flex items-center justify-center font-semibold text-sm text-[var(--sf-ink,#0A0A0A)] hover:bg-[var(--sf-soft2,#FAFAF9)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  aria-label="Augmenter la quantité"
                >
                  +
                </button>
              </div>
            </div>
          )}

          {/* Action rapide : Ajouter au panier & Acheter maintenant (Prompt 17-L : un seul bouton si rupture) */}
          <div className={cn("pt-2", !SHOW_QUICK_BUY_ACTIONS && !isOutOfStock && "hidden")}>
            {isOutOfStock ? (
              <button
                type="button"
                disabled
                data-testid="btn-out-of-stock-single"
                className="w-full min-h-[48px] px-6 py-3 rounded-md bg-gray-200 text-gray-500 text-sm font-semibold flex items-center justify-center gap-2 cursor-not-allowed"
              >
                <span>Rupture de stock</span>
              </button>
            ) : (
              <div className="flex flex-col sm:flex-row items-center gap-3">
                <button
                  type="button"
                  onClick={handleAddToCart}
                  data-testid="btn-add-to-cart"
                  className="w-full sm:flex-1 min-h-[46px] px-4 py-2.5 rounded-md border-2 border-[var(--sf-primary,#121212)] bg-white hover:bg-[var(--sf-soft2,#FAFAF9)] text-[var(--sf-ink,#0A0A0A)] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer active:translate-y-px"
                >
                  {addedToCartAnim ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-600" />
                      <span className="text-[var(--sf-ink,#0A0A0A)]">Ajouté au panier !</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="w-4 h-4" />
                      <span>Ajouter au panier</span>
                    </>
                  )}
                </button>

                <a
                  href="#cod-order-form"
                  data-testid="btn-buy-now"
                  className="active:translate-y-px w-full sm:flex-1 min-h-[46px] px-4 py-2.5 rounded-md bg-[var(--sf-primary,#C2410C)] text-[var(--sf-on-primary,#fff)] hover:opacity-90 text-sm font-semibold flex items-center justify-center gap-2 transition-opacity cursor-pointer text-center"
                >
                  <span>Je commande</span>
                </a>
              </div>
            )}
          </div>

          {/* Formulaire de commande intégré à la page */}
          <div id="cod-order-form" className="pt-2">
              <StandardOrderForm
                product={product}
                settings={{
                  ...settings,
                  isWarningEnabled: false,
                  showEmailField: false,
                  showDistrictField: false,
                  requireCommitmentCheckbox: false,
                }}
                quantityOffers={quantityOffers}
                selectedQuantity={selectedPackQuantity}
                storeSlug={storeSlug}
                isOutOfStock={isOutOfStock}
                selectedVariantId={selectedVariantId}
                onVariantChange={setSelectedVariantId}
              />
            </div>

          {/* Avis clients : uniquement ceux validés par la boutique (clients ayant reçu leur commande) */}
          {deliveredReviews.length > 0 && (
            <section className="space-y-4" aria-label="Avis clients">
              <div className="flex items-baseline gap-2">
                <h2 className="text-lg font-semibold text-[var(--sf-ink,#0A0A0A)]">Avis clients</h2>
                <span className="text-sm text-[var(--sf-ink,#0A0A0A)]/70">{averageRating} / 5 · {reviewCount} avis</span>
              </div>
              <ul className="space-y-4">
                {deliveredReviews.map((r) => (
                  <li key={r.id} className="rounded-2xl border border-black/[0.08] bg-white p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--sf-ink,#0A0A0A)]">{r.authorName}</span>
                      <span className="text-sm text-[var(--sf-ink,#0A0A0A)]" aria-label={`${r.rating} sur 5`}>
                        {"★".repeat(r.rating)}{"☆".repeat(Math.max(0, 5 - r.rating))}
                      </span>
                    </div>
                    {r.comment && <p className="text-sm leading-relaxed text-[var(--sf-ink,#0A0A0A)]">{r.comment}</p>}
                    {r.photos && r.photos.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {r.photos.map((u) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={u} src={u} alt="Photo envoyée par le client" loading="lazy" className="h-24 w-24 rounded-xl object-cover" />
                        ))}
                      </div>
                    )}
                    {r.audio && <audio controls preload="none" src={r.audio} className="w-full" />}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Blocs de fiche enregistrés par la boutique : remplacent la description et la FAQ d'origine */}
          {pageBlocks.length > 0 && <ProductBlocks blocks={pageBlocks} />}

          {/* Description nettoyée et caractéristiques (Prompt 17-F, Composant unique ProductDescription) */}
          {!pageBlocks.length && Boolean(product.description) && (
            <Reveal className="pt-6 border-t border-black/[0.08] space-y-3">
              <ProductDescription
                html={product.description || ""}
                productTitle={product.title || product.name}
                isStorefront={true}
              />
            </Reveal>
          )}
        </div>
      </div>

      {/* Sections complémentaires pour le modèle "Page de vente longue" (Prompt 12-b Part C) */}
      {!pageBlocks.length && activeTemplate === "long_form" && (
        <div className="pt-10 border-t border-black/[0.08]">
          {/* FAQ Accordion */}
          <Reveal className="p-6 sm:p-8 rounded-lg bg-white border border-black/[0.08] space-y-4">
            <h3 className="text-lg sm:text-xl font-semibold text-[var(--sf-ink,#0A0A0A)] tracking-tight">
              {tr("Questions fréquentes")}
            </h3>
            <div className="space-y-3">
              <div className="p-4 rounded-md bg-[var(--sf-soft2,#FAFAF9)] border border-black/[0.04] space-y-1">
                <h4 className="text-sm font-semibold text-[var(--sf-ink,#0A0A0A)]">{tr("Comment fonctionne le paiement à la livraison ?")}</h4>
                <p className="text-[13px] text-[var(--sf-ink,#0A0A0A)] leading-relaxed">
                  {tr("Vous passez commande via le formulaire sans payer d'avance. Notre livreur vous contacte avant son passage. Vous vérifiez le produit et vous payez en espèces ou par Mobile Money.")}
                </p>
              </div>
              <div className="p-4 rounded-md bg-[var(--sf-soft2,#FAFAF9)] border border-black/[0.04] space-y-1">
                <h4 className="text-sm font-semibold text-[var(--sf-ink,#0A0A0A)]">{tr("Puis-je changer d'avis ?")}</h4>
                <p className="text-[13px] text-[var(--sf-ink,#0A0A0A)] leading-relaxed">
                  {tr("Oui, notre équipe de suivi vous appelle pour valider vos disponibilités et votre adresse. Vous pouvez confirmer ou annuler sans aucun frais.")}
                </p>
              </div>
            </div>
          </Reveal>
        </div>
      )}

      {/* Bandeau de réassurance : en bas de toutes les fiches produit, aux couleurs de la boutique */}
      <section aria-label={tr("Nos engagements")} className="mt-12 grid grid-cols-1 min-[460px]:grid-cols-2 gap-3 sm:gap-4">
        {[
          { Icon: CreditCard, title: tr("Paiement à la livraison"), text: tr("Vous payez à la réception") },
          { Icon: BadgeCheck, title: tr("Vérifiez avant de payer"), text: tr("Vous voyez le colis avant de régler") },
        ].map(({ Icon, title, text }, i) => (
          <Reveal key={title} delay={i * 70} className="flex items-start gap-4 rounded-2xl border border-black/[0.08] bg-white p-4 sm:p-5 shadow-[0_6px_20px_-12px_rgba(0,0,0,0.18)]">
            <span
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
              style={{ backgroundColor: "var(--sf-primary, #0B4A14)", color: "var(--sf-on-primary, #FFFFFF)" }}
            >
              <Icon className="h-6 w-6" strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <h4 className="text-[15px] font-semibold leading-snug text-[var(--sf-ink,#0A0A0A)]">{title}</h4>
              <p className="mt-1 text-[13px] leading-relaxed text-[var(--sf-ink,#0A0A0A)]">{text}</p>
            </div>
          </Reveal>
        ))}
      </section>

      {/* Bouton Sticky Mobile (iPhone 13, 390px) */}
      <StickyMobileCta
        price={effectivePrice}
        productTitle={product.title || product.name}
        targetFormId="cod-order-form"
        isOutOfStock={isOutOfStock}
      />
    </div>
  );
}
