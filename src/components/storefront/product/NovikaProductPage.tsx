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
import { useMoney } from "@/lib/store-currency";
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
              <h1 className="text-xl sm:text-3xl font-semibold text-[var(--sf-primary,#0B4A14)] tracking-tight leading-tight">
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
              <span className="font-semibold text-[var(--sf-primary,#0B4A14)]">{averageRating}</span>
              <span className="text-[var(--sf-primary,#0B4A14)] font-semibold">{reviewCount} avis de clients livrés</span>
            </div>
            )}

            {/* Prix (identique pour tous les produits, suit la formule ou la quantité choisie) */}
            <div className="flex items-baseline gap-3 pt-1">
              <span className="text-2xl sm:text-3xl font-bold text-[var(--sf-primary,#121212)]">{fmt(effectivePrice)}</span>
              {compareAtPrice > basePrice && (
                <span className="text-sm sm:text-base text-[var(--sf-primary,#0B4A14)] line-through">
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
                className="rounded-lg border border-black/[0.08] bg-[#FAF8F5] p-5 sm:p-6 space-y-3.5"
              >
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-md text-[var(--sf-primary,#C2410C)] flex items-center justify-center shrink-0" style={{ backgroundColor: "color-mix(in srgb, var(--sf-primary, #C2410C) 12%, white)" }}>
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm sm:text-base font-semibold text-[var(--sf-primary,#0B4A14)]">
                    {product.benefits.title || tr("Pourquoi vous allez l'aimer")}
                  </h3>
                </div>

                <div className="space-y-2.5">
                  {product.benefits.items
                    .filter((b) => b.title && b.title.trim())
                    .map((b) => (
                      <div key={b.id} className="flex items-start gap-3">
                        <div className="w-6 h-6 rounded-lg bg-emerald-50 text-[var(--sf-primary,#0B4A14)] border border-emerald-200/60 flex items-center justify-center shrink-0 mt-0.5">
                          <BenefitIcon icon={b.icon} className="w-3.5 h-3.5" />
                        </div>
                        <div className="space-y-0.5 min-w-0 flex-1">
                          <h4 className="text-sm font-semibold text-[var(--sf-primary,#0B4A14)] leading-snug">
                            {b.title}
                          </h4>
                          {b.description && (
                            <p className="text-[13px] text-[var(--sf-primary,#0B4A14)] leading-relaxed">
                              {b.description}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                </div>

                {product.benefits.footerNote && (
                  <p className="text-[13px] font-bold text-[var(--sf-primary,#C2410C)] pt-2.5 border-t border-black/[0.06]">
                    {product.benefits.footerNote}
                  </p>
                )}
              </div>
            )}

          {/* Offres de formules groupées (uniquement si activées et configurées par l'admin, Prompt 17-L) */}
          {product.showQuantityOffers && quantityOffers.length > 0 ? (
            <div className="space-y-2.5">
              <label className="text-sm font-semibold text-[var(--sf-primary,#0B4A14)] flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-[var(--sf-offer,#0F766E)]" />
                <span>{tr("Choisissez votre formule")}</span>
              </label>
              <div className="space-y-2">
                {quantityOffers.map((offer) => {
                  const isSelected = selectedPackQuantity === offer.quantity;

                  return (
                    <div
                      key={offer.id}
                      onClick={() => setSelectedPackQuantity(offer.quantity)}
                      className={cn(
                        "relative p-3.5 rounded-md border-2 flex items-center justify-between cursor-pointer",
                        "transition-[border-color,background-color,box-shadow,transform] duration-300 ease-out motion-reduce:transition-none",
                        "active:scale-[0.99] motion-reduce:active:scale-100",
                        isSelected
                          ? "border-[var(--sf-offer,#0F766E)] bg-[#FFFBF7] -translate-y-px shadow-[0_8px_20px_-12px_rgba(15,118,110,0.55)]"
                          : "border-black/[0.08] bg-white hover:border-black/20 hover:-translate-y-px hover:shadow-[0_4px_12px_-8px_rgba(0,0,0,0.25)]"
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={cn(
                            "w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors duration-300 motion-reduce:transition-none",
                            isSelected ? "border-[var(--sf-offer,#0F766E)] bg-[#FFFBF7]" : "border-gray-300"
                          )}
                        >
                          {isSelected && <Check className="w-3 h-3 text-[var(--sf-offer,#0F766E)] sf-pop" strokeWidth={3} />}
                        </div>
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-[var(--sf-primary,#0B4A14)]">
                              {offer.label}
                            </span>
                            {offer.badge && (
                              <span
                                key={isSelected ? "on" : "off"}
                                className={cn(
                                  "px-2 py-0.5 rounded-full bg-[var(--sf-offer,#0F766E)] text-[var(--sf-on-offer,#FFFFFF)] text-sm font-semibold",
                                  isSelected && "sf-offer-badge"
                                )}
                                style={offer.badgeColor ? { backgroundColor: offer.badgeColor, color: readableTextColor(offer.badgeColor) } : undefined}
                              >
                                {offer.badge}
                              </span>
                            )}
                          </div>
                          {offer.savingsText ? (
                            <p className="text-[13px] font-bold text-[var(--sf-primary,#0B4A14)]">{offer.savingsText}</p>
                          ) : offer.savingsAmount && offer.savingsAmount > 0 ? (
                            <p className="text-[13px] font-bold text-[var(--sf-primary,#0B4A14)]">
                              Économisez {fmt(offer.savingsAmount)}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div className="text-right">
                        <span
                          key={isSelected ? "on" : "off"}
                          className={cn("inline-block text-sm font-semibold text-[var(--sf-primary,#0B4A14)]", isSelected && "sf-offer-price")}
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
              <label className="text-sm font-semibold text-[var(--sf-primary,#0B4A14)] block">
                Quantité
              </label>
              <div className="inline-flex items-center rounded-md border-2 border-black/[0.1] bg-white p-1">
                <button
                  type="button"
                  onClick={() => setSelectedPackQuantity((prev) => Math.max(1, prev - 1))}
                  disabled={selectedPackQuantity <= 1 || isOutOfStock}
                  className="w-9 h-9 rounded-md flex items-center justify-center font-semibold text-sm text-[var(--sf-primary,#0B4A14)] hover:bg-[#FAF8F5] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  aria-label="Diminuer la quantité"
                >
                  −
                </button>
                <span className="w-10 text-center text-sm font-semibold text-[var(--sf-primary,#0B4A14)]">
                  {selectedPackQuantity}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedPackQuantity((prev) => prev + 1)}
                  disabled={false}
                  className="w-9 h-9 rounded-md flex items-center justify-center font-semibold text-sm text-[var(--sf-primary,#0B4A14)] hover:bg-[#FAF8F5] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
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
                  className="w-full sm:flex-1 min-h-[46px] px-4 py-2.5 rounded-md border-2 border-[var(--sf-primary,#121212)] bg-white hover:bg-[#FAF8F5] text-[var(--sf-primary,#121212)] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer active:translate-y-px"
                >
                  {addedToCartAnim ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-600" />
                      <span className="text-[var(--sf-primary,#0B4A14)]">Ajouté au panier !</span>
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

          {/* Description nettoyée et caractéristiques (Prompt 17-F, Composant unique ProductDescription) */}
          {Boolean(product.description) && (
            <Reveal className="pt-6 border-t border-black/[0.08] space-y-3">
              <h3 className="text-sm font-semibold text-[var(--sf-primary,#0B4A14)]">
                Description du produit
              </h3>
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
      {activeTemplate === "long_form" && (
        <div className="pt-10 border-t border-black/[0.08]">
          {/* FAQ Accordion */}
          <Reveal className="p-6 sm:p-8 rounded-lg bg-white border border-black/[0.08] space-y-4">
            <h3 className="text-lg sm:text-xl font-semibold text-[var(--sf-primary,#0B4A14)] tracking-tight">
              {tr("Questions fréquentes")}
            </h3>
            <div className="space-y-3">
              <div className="p-4 rounded-md bg-[#FAF8F5] border border-black/[0.04] space-y-1">
                <h4 className="text-sm font-semibold text-[var(--sf-primary,#0B4A14)]">{tr("Comment fonctionne le paiement à la livraison ?")}</h4>
                <p className="text-[13px] text-[var(--sf-primary,#0B4A14)] leading-relaxed">
                  {tr("Vous passez commande via le formulaire sans payer d'avance. Notre livreur vous contacte avant son passage. Vous vérifiez le produit et vous payez en espèces ou par Mobile Money.")}
                </p>
              </div>
              <div className="p-4 rounded-md bg-[#FAF8F5] border border-black/[0.04] space-y-1">
                <h4 className="text-sm font-semibold text-[var(--sf-primary,#0B4A14)]">{tr("Puis-je changer d'avis ?")}</h4>
                <p className="text-[13px] text-[var(--sf-primary,#0B4A14)] leading-relaxed">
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
              <h4 className="text-[15px] font-semibold leading-snug text-[var(--sf-primary,#0B4A14)]">{title}</h4>
              <p className="mt-1 text-[13px] leading-relaxed text-[var(--sf-primary,#0B4A14)]">{text}</p>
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
