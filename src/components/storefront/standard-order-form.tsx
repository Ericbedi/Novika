"use client";

import { cleanLocalPhone } from "@/lib/phone-dial";
import { useShopBrand } from "@/lib/use-shop-brand";
import { useVisitorCountry } from "@/lib/visitor-country";
import { makeTr, normalizeLang } from "@/lib/storefront-i18n";
import React, { useState, useId, useEffect } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { normalizeWhatsAppNumber } from "@/lib/whatsapp-number";
import {
  ShieldCheck,
  Truck,
  CheckCircle2,
  AlertTriangle,
  Phone,
  MapPin,
  Clock,
  Sparkles,
  MessageCircle,
  X,
  ShoppingBag,
  Info,
  Building,
  CreditCard,
  Upload,
  Check,
  ChevronDown,
  User,
  FileText,
  Lock,
  ShoppingCart,
} from "lucide-react";
import { Product } from "@/server/data/types";
import {
  OrderFormSettings,
  QuantityOffer,
  ProductThemePalette,
  OrderFormRecalculatedOrder,
} from "@/server/data/product-page-types";
import { recalculateOrderOnServer, checkOrder24hDuplicate } from "@/lib/order-form-security";
import { cn } from "@/lib/utils";
import { useCurrencyLabel, useStoreCurrency } from "@/lib/store-currency";
import { useShopLocale } from "@/lib/shop-locale";
import { currencyLabel } from "@/lib/money";
import { CountryFlag } from "@/components/ui/country-flag";
import { getSortedAfricanCountries, getCountryByCode, getCountriesInSameCurrencyZone, AfricanCountryConfig } from "@/config/countries";
import { readableTextColor, type FormFieldDef } from "@/lib/order-form-config";

interface StandardOrderFormProps {
  /** Variante choisie sur la page produit (le sélecteur est alors affiché par la page). */
  selectedVariantId?: string;
  onVariantChange?: (variantId: string) => void;
  /** Quantité choisie sur la page produit (le sélecteur de formule est alors affiché par la page, pas dans le formulaire). */
  selectedQuantity?: number;
  product: Product;
  settings: OrderFormSettings;
  quantityOffers: QuantityOffer[];
  themePalette?: ProductThemePalette;
  storeSlug: string;
  formId?: string;
  isOutOfStock?: boolean;
  /** Mode compact (pop-up) : sans titre ni cadre, formulaire simplifié */
  compact?: boolean;
  onOrderSuccess?: (order: OrderFormRecalculatedOrder) => void;
}

// Les 54 pays d'Afrique triés alphabétiquement selon Prompt 05-P
const ALL_COUNTRIES_LIST_FULL = getSortedAfricanCountries();

export function StandardOrderForm({
  product,
  settings: baseSettings,
  quantityOffers,
  themePalette,
  storeSlug,
  formId = "standard-cod-order-form",
  isOutOfStock,
  compact = false,
  onOrderSuccess,
  selectedVariantId: controlledVariantId,
  selectedQuantity: controlledQuantity,
  onVariantChange,
}: StandardOrderFormProps) {
  const shopBrand = useShopBrand(storeSlug);
  const lang = normalizeLang(shopBrand.lang);
  const tr = makeTr(lang);
  const numLocale = lang === "en" ? "en-US" : "fr-FR";
  const curLabel = useCurrencyLabel();
  const storeCurrency = useStoreCurrency();
  // Réglages « Formulaire de commande » du vendeur (champs, textes, bouton)
  const settings: OrderFormSettings = {
    ...baseSettings,
    ...((shopBrand.formConfig?.name || shopBrand.formTitle) ? { title: shopBrand.formConfig?.name || shopBrand.formTitle } : {}),
    ...(shopBrand.formConfig ? { showEmailField: false, showDeliveryInstructions: false, showDeliveryPrecision: false } : {}),
    ...(shopBrand.formWarning ? { warningText: shopBrand.formWarning, isWarningEnabled: true } : {}),
    ...(shopBrand.formCommitmentText ? { commitmentCheckboxText: shopBrand.formCommitmentText } : {}),
    ...(shopBrand.formEmail && !shopBrand.formConfig ? { showEmailField: shopBrand.formEmail === "1" } : {}),
    ...(shopBrand.formInstructions && !shopBrand.formConfig ? { showDeliveryInstructions: shopBrand.formInstructions === "1" } : {}),
    ...(shopBrand.formCommitment ? { requireCommitmentCheckbox: shopBrand.formCommitment === "1" } : {}),
  };
  const fc = shopBrand.formConfig;
  const fcFields: FormFieldDef[] = fc?.fields || [];
  const primaryOf = (kind: string) => fcFields.find((f) => f.kind === kind);
  const fName = primaryOf("name");
  const fPhone = primaryOf("phone");
  const fCity = primaryOf("city");
  const fAddress = primaryOf("address");
  const primaryIds = new Set([fName?.id, fPhone?.id, fCity?.id, fAddress?.id]);
  const extraFields = fcFields.filter((f) => !primaryIds.has(f.id));
  const showAddress = !!fAddress;
  const hasNoteExtra = extraFields.some((f) => f.kind === "textarea" || /note/i.test(f.label || ""));
  // Pays proposés : ceux choisis par le vendeur (page Formulaire), sinon les pays activés de la boutique
  const shopEnabledCountries =
    Array.isArray(shopBrand.shippingCountries) && shopBrand.shippingCountries.length
      ? ALL_COUNTRIES_LIST_FULL.filter((c) => shopBrand.shippingCountries!.includes(c.code))
      : getCountriesInSameCurrencyZone(storeCurrency);
  const ALL_COUNTRIES_LIST =
    fc && fc.countries.length
      ? ALL_COUNTRIES_LIST_FULL.filter((c) => fc.countries.includes(c.code))
      : shopEnabledCountries.length
        ? shopEnabledCountries
        : ALL_COUNTRIES_LIST_FULL;
  const ordOf = (id: string | undefined, fallback: number) => {
    const i = id ? fcFields.findIndex((f) => f.id === id) : -1;
    return i >= 0 ? (i + 1) * 10 : fallback;
  };
  const [extras, setExtras] = useState<Record<string, string>>({});
  // Les commandes restent toujours possibles, même sans stock (décision de la boutique)
  const effectiveOutOfStock = false;
  void isOutOfStock;
  const rawId = useId();
  const [idempotencyKey, setIdempotencyKey] = useState("");

  useEffect(() => {
    setIdempotencyKey(`idem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  }, []);

  // Variantes & Offres
  const [selectedOfferId, setSelectedOfferId] = useState<string>(
    quantityOffers.find((q) => q.isDefault)?.id || quantityOffers[0]?.id || "default_qty_1"
  );
  const [localVariantId, setLocalVariantId] = useState<string>(
    product.variants && product.variants.length > 0 ? product.variants[0].id : ""
  );
  const isVariantControlled = controlledVariantId !== undefined;
  const selectedVariantId = isVariantControlled ? controlledVariantId : localVariantId;
  const setSelectedVariantId = (id: string) => {
    setLocalVariantId(id);
    onVariantChange?.(id);
  };

  // Champs de saisie
  const [customerName, setCustomerName] = useState("");
  const shopLocale = useShopLocale();
  const [countryCode, setCountryCode] = useState(shopLocale.country);
  // L'indicatif part du pays de la boutique (Guinée +224, Congo +242…), et non du Togo
  const [phonePrefix, setPhonePrefix] = useState(() => getCountryByCode(shopLocale.country)?.dialCode || "+228");
  const [phoneLocal, setPhoneLocal] = useState("");
  const [isWhatsApp, setIsWhatsApp] = useState(true);
  const [showAlternateWhatsApp, setShowAlternateWhatsApp] = useState(false);
  const [alternateWhatsApp, setAlternateWhatsApp] = useState("");
  const [showLocationPrecision, setShowLocationPrecision] = useState(false);
  const [city, setCity] = useState(shopLocale.capital);
  const [district, setDistrict] = useState("");
  const [address, setAddress] = useState("");
  const [deliveryPrecision, setDeliveryPrecision] = useState("");
  const [email, setEmail] = useState("");
  const [commitmentChecked, setCommitmentChecked] = useState(true);
  const [honeypot, setHoneypot] = useState("");

  // Détection de zone dynamique par API / signaux
  const [zoneStatus, setZoneStatus] = useState<{
    status: "local" | "shipping" | "unknown" | "unserved";
    message: string;
    delay?: string;
    suggestion?: string;
    zoneName?: string;
  }>({
    status: "local",
    message: "Livraison gratuite à domicile · Aujourd'hui ou demain",
    delay: "Aujourd'hui ou demain",
    zoneName: shopLocale.capital,
  });
  const [isCheckingZone, setIsCheckingZone] = useState(false);
  const [isLocating, setIsLocating] = useState(false);

  const checkZone = async (queryText: string, coords?: { latitude: number; longitude: number }) => {
    setIsCheckingZone(true);
    try {
      const res = await fetch("/api/zone/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ country: countryCode, query: queryText, coords }),
      });
      if (res.ok) {
        const data = await res.json();
        setZoneStatus(data);
      }
    } catch (e) {
      // Tolérance aux erreurs réseau
    } finally {
      setIsCheckingZone(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      if (city) checkZone(city);
    }, 500);
    return () => clearTimeout(timer);
  }, [city, countryCode]);

  const handleGeolocation = () => {
    if (typeof window === "undefined" || !navigator.geolocation) return;
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const { latitude, longitude } = pos.coords;
        const approxLat = Math.round(latitude * 100) / 100;
        const approxLng = Math.round(longitude * 100) / 100;
        checkZone(city, { latitude: approxLat, longitude: approxLng });
      },
      () => {
        setIsLocating(false);
      },
      { timeout: 8000, maximumAge: 60000 }
    );
  };

  // Détection de la zone de la ville
  // Zone issue uniquement de la configuration de livraison réelle de la boutique (aucune zone prédéfinie)
  const cityZone = {
    city,
    countryCode,
    zoneType: (zoneStatus.status === "shipping" ? "expedition" : zoneStatus.status === "unserved" ? "not_served" : "local") as any,
    paymentMode: "cod" as const,
    estimatedDeliveryTime: zoneStatus.delay || "24h à 48h",
    sellerCost: 1000,
    clientDeliveryFee: 0 as const,
  };
  const isExpedition = zoneStatus.status === "shipping" || cityZone.zoneType === "expedition";
  const isNotServed = zoneStatus.status === "unserved" || cityZone.zoneType === "not_served";

  // États de soumission
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [confirmedDuplicateBypass, setConfirmedDuplicateBypass] = useState(false);
  const [successOrder, setSuccessOrder] = useState<
    (OrderFormRecalculatedOrder & { zoneType?: string; paymentMode?: string; whatsAppUrl?: string | null; promoDiscount?: number }) | null
  >(null);
  // Code promo : l'aperçu vient du serveur, la remise définitive est recalculée en base à la commande
  const [promoOpen, setPromoOpen] = useState(false);
  const [promoInput, setPromoInput] = useState("");
  const [promo, setPromo] = useState<{ code: string; discount: number } | null>(null);
  const [promoMsg, setPromoMsg] = useState<string | null>(null);
  const [promoBusy, setPromoBusy] = useState(false);
  const [whatsAppDismissed, setWhatsAppDismissed] = useState(false);

  // Page de remerciement seule : la fiche produit derrière ne défile plus
  useEffect(() => {
    if (!successOrder || typeof document === "undefined") return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.scrollTo(0, 0);
    return () => {
      document.body.style.overflow = prev;
    };
  }, [successOrder]);

  // Offre sélectionnée : par la page produit (formule en haut) si elle la pilote, sinon dans le formulaire
  const isOfferControlled = typeof controlledQuantity === "number" && controlledQuantity > 0;
  const basePrice = product.price || product.salePrice || 0;
  const pageOffer = isOfferControlled
    ? quantityOffers.find((q) => q.quantity === controlledQuantity) || {
        id: `qty_${controlledQuantity}`,
        productId: product.id,
        quantity: controlledQuantity as number,
        label: `${controlledQuantity} Unité${(controlledQuantity as number) > 1 ? "s" : ""}`,
        unitPrice: basePrice,
        totalPrice: basePrice * (controlledQuantity as number),
        savingsAmount: 0,
      }
    : null;
  const activeOffer =
    pageOffer ||
    quantityOffers.find((q) => q.id === selectedOfferId) || {
      id: "fallback",
      productId: product.id,
      quantity: 1,
      label: "1 Article",
      unitPrice: basePrice,
      totalPrice: basePrice,
      savingsAmount: 0,
    };
  // Liste utilisée pour le calcul de la commande (inclut la quantité libre choisie sur la page)
  const offersForOrder = pageOffer && !quantityOffers.some((q) => q.id === pageOffer.id) ? [...quantityOffers, pageOffer] : quantityOffers;

  // RÈGLE ABSOLUE : La livraison est 100% GRATUITE pour le client
  const clientShippingFee = 0;
  const baseTotal = activeOffer.totalPrice || 0;
  const promoDiscount = promo?.discount || 0;
  const estimatedTotal = Math.max(baseTotal - promoDiscount, 0);

  const checkPromo = async (code: string, silent = false) => {
    const clean = code.trim();
    if (!clean || baseTotal <= 0) return;
    setPromoBusy(true);
    try {
      const res = await fetch("/api/promo/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ store: storeSlug, code: clean, productId: product.id, subtotal: baseTotal }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.success) {
        setPromo({ code: clean.toUpperCase(), discount: Number(d.discount) || 0 });
        setPromoMsg(null);
      } else {
        setPromo(null);
        setPromoMsg(d.error || tr("Ce code promo est invalide ou expiré."));
      }
    } catch {
      if (!silent) setPromoMsg(tr("Vérification impossible. Réessayez."));
    } finally {
      setPromoBusy(false);
    }
  };

  // Si le client change de formule, la remise est recalculée sur le nouveau montant
  const appliedPromoCode = promo?.code;
  useEffect(() => {
    if (appliedPromoCode) void checkPromo(appliedPromoCode, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseTotal]);

  // Le pays du formulaire doit toujours faire partie des pays où la boutique livre.
  // Sinon (pays d'origine de la boutique non livré, réglages chargés après l'affichage), on prend le premier pays proposé
  // : son indicatif et son numéro WhatsApp de contact s'appliquent alors à la commande.
  // Pays du visiteur (détecté automatiquement) : si la boutique livre chez lui, la commande se fait dans ce pays uniquement.
  const visitorCode = useVisitorCountry();
  const visitorServed = !!visitorCode && ALL_COUNTRIES_LIST.some((c) => c.code === visitorCode);
  const visitorBlocked = !!visitorCode && !visitorServed;
  useEffect(() => {
    let target: string | null = null;
    if (visitorServed && visitorCode) target = visitorCode;
    else if (ALL_COUNTRIES_LIST.length && !ALL_COUNTRIES_LIST.some((c) => c.code === countryCode)) target = ALL_COUNTRIES_LIST[0].code;
    if (target && target !== countryCode) handleCountryChange(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shopBrand.formConfig, shopBrand.shippingCountries, countryCode, visitorCode, visitorServed]);

  const handleCountryChange = (cCode: string) => {
    setCountryCode(cCode);
    const found = getCountryByCode(cCode);
    if (found) {
      setPhonePrefix(found.dialCode);
      if (found.majorCities && found.majorCities.length > 0) {
        setCity(found.majorCities[0]);
      }
    }
  };

  // Le champ « Pays » du formulaire suit toujours le pays retenu (indicatif et commande identiques)
  useEffect(() => {
    const countryField = extraFields.find((f) => f.kind === "country");
    const name = getCountryByCode(countryCode)?.name;
    if (countryField && name) setExtras((x) => (x[countryField.id] === name ? x : { ...x, [countryField.id]: name }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countryCode]);

  const fullPhoneE164 = `${phonePrefix}${phoneLocal.replace(/\D/g, "")}`;

  // Panier abandonné : le numéro saisi est mémorisé (sans bloquer le client) pour relance WhatsApp
  useEffect(() => {
    const digits = phoneLocal.replace(/\D/g, "");
    if (digits.length < 8 || successOrder || honeypot) return;
    const t = setTimeout(() => {
      fetch("/api/carts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ store: storeSlug, phone: fullPhoneE164, name: customerName, city, productId: product.id, productName: product.name }),
        keepalive: true,
      }).catch(() => {});
    }, 2000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phoneLocal, customerName, city]);

  // Meta Pixel : « ViewContent » une fois par produit affiché
  useEffect(() => {
    if (typeof window === "undefined" || !product?.id) return;
    window.dispatchEvent(
      new CustomEvent("novika:view_content", {
        detail: { productId: product.id, productName: product.name, amount: Number(product.price) || 0, currency: storeCurrency },
      })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id]);

  // Notification d'engagement formulaire pour Meta Pixel (InitiateCheckout)
  const [hasTriggeredInitiateCheckout, setHasTriggeredInitiateCheckout] = useState(false);
  const notifyInitiateCheckout = () => {
    if (!hasTriggeredInitiateCheckout) {
      setHasTriggeredInitiateCheckout(true);
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("novika:initiate_checkout", {
            detail: {
              productId: product.id,
              productName: product.name,
              amount: estimatedTotal,
              currency: storeCurrency,
            },
          })
        );
      }
    }
  };

  // Soumission du formulaire de commande
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (effectiveOutOfStock) {
      setErrorMessage(tr("Ce produit est actuellement en rupture de stock. Les commandes sont temporairement désactivées."));
      return;
    }

    if (isNotServed) {
      setErrorMessage(tr("Désolé, la livraison est actuellement indisponible dans cette ville."));
      return;
    }

    if (!customerName.trim()) {
      setErrorMessage(tr("Veuillez renseigner votre nom et prénom."));
      return;
    }
    if (phoneLocal.replace(/\D/g, "").length < 8) {
      setErrorMessage(tr("Veuillez saisir un numéro de téléphone valide d'au moins 8 chiffres."));
      return;
    }
    if (showAddress && (!fAddress || fAddress.required) && !address.trim()) {
      setErrorMessage(tr("Veuillez indiquer votre adresse ou un point de repère précis."));
      return;
    }
    for (const f of extraFields) {
      if (f.required && !(extras[f.id] || "").trim()) {
        setErrorMessage((lang === "en" ? `Please fill in: ${f.label}.` : `Veuillez renseigner : ${f.label}.`));
        return;
      }
    }

    // Détection de doublon 24h
    if (!confirmedDuplicateBypass) {
      const dup = checkOrder24hDuplicate(fullPhoneE164, product.id);
      if (dup.isDuplicate) {
        setDuplicateWarning(dup.warningMessage || tr("Une commande similaire existe déjà."));
        return;
      }
    }

    setIsSubmitting(true);

    try {
      await new Promise((res) => setTimeout(res, 400));

      const result = recalculateOrderOnServer(
        {
          storeSlug,
          country: countryCode,
          productId: product.id,
          quantityOfferId: activeOffer.id,
          variantId: selectedVariantId || undefined,
          customerName,
          customerPhone: fullPhoneE164,
          isWhatsApp,
          city,
          district: district.trim() || undefined,
          address: address.trim() || city,
          deliveryPrecision: deliveryPrecision.trim() || undefined,
          email: email.trim() || undefined,
          commitmentChecked,
          honeypot,
          idempotencyKey,
        },
        product,
        settings,
        offersForOrder
      );

      if (!result.success || !result.recalculatedOrder) {
        setErrorMessage(result.error || tr("Une erreur est survenue lors de la validation."));
        setIsSubmitting(false);
        return;
      }

      const extrasSuffix = extraFields
        .filter((f) => (extras[f.id] || "").trim())
        .map((f) => ` | ${f.label}: ${(extras[f.id] || "").trim().slice(0, 200)}`)
        .join("");

      // Enregistrement RÉEL de la commande dans la base : la confirmation n'est affichée que si elle est bien reçue
      let closerWhatsapp: string | null = null;
      let serverTotal: number | null = null;
      let serverDiscount = 0;
      try {
        const saveRes = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderNumber: result.recalculatedOrder.orderNumber,
            customerName: result.recalculatedOrder.customerName,
            customerPhone: result.recalculatedOrder.customerPhone,
            city: result.recalculatedOrder.city,
            deliveryAddress: (result.recalculatedOrder.address + extrasSuffix).slice(0, 480),
            subtotal: result.recalculatedOrder.subtotal,
            storeSlug,
            customerEmail: email.trim() || extraFields.filter((f) => f.kind === "email").map((f) => (extras[f.id] || "").trim()).find(Boolean) || undefined,
            productId: product.id,
            quantity: activeOffer.quantity || 1,
            country: countryCode || undefined,
            promoCode: promo?.code,
            // Pour l'envoi serveur à Meta (API Conversions)
            meta: (() => {
              if (typeof window === "undefined") return undefined;
              const ck = (n: string) => document.cookie.split("; ").find((c) => c.startsWith(n + "="))?.split("=")[1];
              return {
                consent: true,
                fbp: ck("_fbp"),
                fbc: ck("_fbc"),
                url: window.location.href.split("#")[0],
                // Achat direct (payé avant l'envoi) ou paiement à la livraison : décide des événements envoyés à Meta
                paymentMode: cityZone.zoneType === "expedition" ? "prepaid" : "cod",
              };
            })(),
            variantLabel: (() => { const n = product.variants?.find((v) => v.id === selectedVariantId)?.name; return n && n !== "Standard" ? n : undefined; })(),
            hp: (typeof document !== "undefined" ? (document.getElementById(`${formId}-hp`) as HTMLInputElement | null)?.value : "") || undefined,
          }),
        });
        const saveData = await saveRes.json().catch(() => ({}));
        if (!saveRes.ok || !saveData.success) {
          setErrorMessage(
            saveData.error || tr("Votre commande n'a pas pu être enregistrée. Vérifiez votre connexion et réessayez.")
          );
          setIsSubmitting(false);
          return;
        }
        closerWhatsapp = typeof saveData.closerWhatsapp === "string" ? saveData.closerWhatsapp : null;
        // Le montant et la remise définitifs sont ceux calculés par le serveur
        serverTotal = Number(saveData.order?.total_amount) > 0 ? Number(saveData.order.total_amount) : null;
        serverDiscount = Number(saveData.order?.discount) > 0 ? Number(saveData.order.discount) : 0;
      } catch {
        setErrorMessage(tr("Votre commande n'a pas pu être enregistrée. Vérifiez votre connexion et réessayez."));
        setIsSubmitting(false);
        return;
      }

      // Enregistrement de la commande pour affichage immédiat dans le tableau de bord
      if (typeof window !== "undefined") {
        try {
          const storageKey = `novika_store_orders_${storeSlug}`;
          const existingRaw = localStorage.getItem(storageKey);
          const existingOrders = existingRaw ? JSON.parse(existingRaw) : [];
          const newOrder = {
            id: result.recalculatedOrder.orderNumber,
            orderNumber: result.recalculatedOrder.orderNumber,
            customerName: result.recalculatedOrder.customerName,
            customerPhone: result.recalculatedOrder.customerPhone,
            city: result.recalculatedOrder.city,
            district: district.trim() || "",
            country: countryCode || "TG",
            currency: storeCurrency,
            deliveryAddress: result.recalculatedOrder.address,
            subtotal: result.recalculatedOrder.subtotal,
            shippingFee: 0,
            totalAmount: result.recalculatedOrder.totalAmount,
            status: "pending",
            statusReason: null,
            createdAt: new Date().toISOString(),
            trackingToken: result.recalculatedOrder.trackingToken,
            items: [
              {
                id: product.id,
                productName: product.name,
                quantity: activeOffer.quantity || 1,
                unitPrice: activeOffer.unitPrice || product.price,
                totalPrice: result.recalculatedOrder.totalAmount,
                image: (product.images && product.images[0]) || (product as any).image,
              },
            ],
          };
          localStorage.setItem(storageKey, JSON.stringify([newOrder, ...existingOrders]));

          // (envoi vers la base effectué avant l'affichage de la confirmation)
        } catch (e) {
          console.warn("[Order Form] Erreur sauvegarde locale commande:", e);
        }
      }

      // Numéro WhatsApp : closeuse du pays de commande, sinon numéro de la boutique, sinon aucun bouton
      const waDigits =
        closerWhatsapp ||
        normalizeWhatsAppNumber(shopBrand.whatsapp, getCountryByCode(countryCode || "")?.dialCode) ||
        null;
      setWhatsAppDismissed(false);
      setSuccessOrder({
        ...result.recalculatedOrder,
        totalAmount: serverTotal ?? result.recalculatedOrder.totalAmount,
        promoDiscount: serverDiscount,
        whatsAppUrl: waDigits ? `https://wa.me/${waDigits}?text=${result.recalculatedOrder.whatsAppMessage}` : null,
        zoneType: cityZone.zoneType,
        paymentMode: cityZone.paymentMode,
      });

      // Émission d'événement de commande terminée pour les Pixels Meta (Purchase / Lead avec event_id pour déduplication)
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("novika:order_completed", {
            detail: {
              orderNumber: result.recalculatedOrder.orderNumber,
              productId: product.id,
              productName: product.name,
              amount: result.recalculatedOrder.totalAmount,
              eventId: `evt_order_${result.recalculatedOrder.orderNumber}`,
              currency: storeCurrency,
              paymentMode: cityZone.zoneType === "expedition" ? "prepaid" : "cod",
            },
          })
        );
      }

      if (onOrderSuccess) {
        onOrderSuccess(result.recalculatedOrder);
      }
    } catch {
      setErrorMessage(tr("Erreur réseau. Veuillez réessayer."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const primaryColor = fc?.buttonColor || themePalette?.primary || "#121212";
  const contrastTextColor = fc?.buttonColor ? readableTextColor(fc.buttonColor) : themePalette?.contrastText || "#FFFFFF";

  // ========================================================
  // ÉCRAN DE CONFIRMATION SUCCÈS
  // ========================================================
  if (successOrder) {
    const isOrderPrepaid = successOrder.paymentMode === "prepaid" || successOrder.zoneType === "expedition";
    const money = (n: number) => `${n.toLocaleString(numLocale)} ${currencyLabel(successOrder.currency)}`;
    const steps = isOrderPrepaid
      ? [
          { title: tr("Nous vous appelons"), text: lang === "en" ? `We call ${successOrder.customerPhone} to confirm the order and explain how to pay ${money(successOrder.totalAmount)}.` : `Au ${successOrder.customerPhone}, pour confirmer la commande et vous indiquer comment régler ${money(successOrder.totalAmount)}.` },
          { title: tr("Vous réglez avant l'envoi"), text: lang === "en" ? `The parcel leaves for ${successOrder.city} once payment is received.` : `Le colis part pour ${successOrder.city} une fois le paiement reçu.` },
          { title: tr("Vous récupérez le colis"), text: tr("Il vous attend au point relais de votre ville.") },
        ]
      : [
          { title: tr("Nous vous appelons"), text: lang === "en" ? `We call ${successOrder.customerPhone} to confirm the order and the delivery. Keep your phone nearby.` : `Au ${successOrder.customerPhone}, pour confirmer la commande et la livraison. Gardez votre téléphone à portée de main.` },
          { title: tr("Nous vous livrons"), text: lang === "en" ? `The rider brings your parcel to ${successOrder.city}.` : `Le livreur apporte votre colis à ${successOrder.city}.` },
          { title: tr("Vous payez à la réception"), text: lang === "en" ? `You pay ${money(successOrder.totalAmount)} to the rider after seeing the product.` : `Vous réglez ${money(successOrder.totalAmount)} au livreur, après avoir vu le produit.` },
        ];

    const thankYouCard = (
      <div id={formId} className="rounded-2xl border border-[var(--sf-line,#B9D6BE)] bg-white p-6 text-[var(--sf-ink,#0A0A0A)] sm:p-8 space-y-6">
        <div className="space-y-3">
          <span
            className="flex h-12 w-12 items-center justify-center rounded-full text-[var(--sf-on-primary,#fff)]"
            style={{ backgroundColor: "var(--sf-primary, #0B4A14)" }}
          >
            <Check className="h-6 w-6" strokeWidth={2.5} aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h3 className="text-2xl font-bold tracking-[-0.02em]">Merci {successOrder.customerName}, votre commande est enregistrée</h3>
            <p className="text-[15px] text-[var(--sf-ink,#0A0A0A)]/70">
              Commande n° <span className="num font-semibold text-[var(--sf-ink,#0A0A0A)]">{successOrder.orderNumber}</span>
            </p>
          </div>
        </div>

        <div>
          <h4 className="text-lg font-bold">{tr("Et maintenant ?")}</h4>
          <ol className="mt-3 space-y-4">
            {steps.map((st, i) => (
              <li key={st.title} className="flex gap-3">
                <span
                  aria-hidden="true"
                  className="num mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--sf-line,#B9D6BE)] text-sm font-semibold"
                >
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold">{st.title}</p>
                  <p className="mt-0.5 text-[15px] leading-snug text-[var(--sf-ink,#0A0A0A)]/75">{st.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="rounded-xl bg-[var(--sf-soft2,#F7FAF8)] p-4 text-[15px] space-y-2">
          <div className="flex justify-between gap-4">
            <span className="min-w-0 break-words text-[var(--sf-ink,#0A0A0A)]/75">{successOrder.productTitle} × {successOrder.quantity}</span>
            <span className="num shrink-0 font-semibold">{money(successOrder.subtotal)}</span>
          </div>
          {successOrder.savingsAmount > 0 && (
            <div className="flex justify-between gap-4">
              <span className="text-[var(--sf-ink,#0A0A0A)]/75">{tr("Économie sur la formule")}</span>
              <span className="num shrink-0 font-semibold">-{money(successOrder.savingsAmount)}</span>
            </div>
          )}
          {(successOrder.promoDiscount || 0) > 0 && (
            <div className="flex justify-between gap-4">
              <span className="text-[var(--sf-ink,#0A0A0A)]/75">{tr("Code promo")}</span>
              <span className="num shrink-0 font-semibold">-{money(successOrder.promoDiscount || 0)}</span>
            </div>
          )}
          <div className="flex justify-between gap-4">
            <span className="text-[var(--sf-ink,#0A0A0A)]/75">Livraison à {successOrder.city}</span>
            <span className="num shrink-0 font-semibold">{successOrder.shippingFee > 0 ? money(successOrder.shippingFee) : "Offerte"}</span>
          </div>
          <div className="flex items-baseline justify-between gap-4 border-t border-[var(--sf-line,#B9D6BE)] pt-3">
            <span className="font-bold">{isOrderPrepaid ? tr("Total à régler avant l'envoi") : tr("Total à payer à la livraison")}</span>
            <span className="num text-xl font-bold" style={{ color: "#0A0A0A" }}>{money(successOrder.totalAmount)}</span>
          </div>
        </div>

      </div>
    );
    // Après la commande, le client ne voit QUE la page de remerciement (plein écran, au-dessus de la fiche produit)
    if (typeof document === "undefined") return thankYouCard;
    return createPortal(
      <div className="fixed inset-0 z-[1000] overflow-y-auto bg-[var(--sf-soft,#F6F5F2)]" role="dialog" aria-modal="true" aria-label={tr("Merci pour votre commande")}>
        <div className="min-h-full flex items-start sm:items-center justify-center px-4 py-8 sm:py-12">
          <div className="w-full max-w-lg">{thankYouCard}</div>
        </div>
      </div>,
      document.body
    );
  }

  // ========================================================
  // FORMULAIRE DE COMMANDE
  // ========================================================
  const GREEN = "#0A0A0A";
  const fieldCls =
    "w-full h-[52px] pl-12 pr-4 rounded-xl border border-[var(--sf-line,#B9D6BE)] bg-[var(--sf-soft2,#F7FAF8)] text-base text-[var(--sf-ink,#0A0A0A)] placeholder:text-[var(--sf-ink,#0A0A0A)]/45 focus:outline-none focus:border-[var(--sf-primary,#0B4A14)] focus:ring-2 focus:ring-[var(--sf-primary,#0B4A14)]/30";
  const selectedVariantName = product.variants?.find((v) => v.id === selectedVariantId)?.name;
  const summaryName = selectedVariantName && selectedVariantName !== "Standard" ? `${product.name} — ${selectedVariantName}` : product.name;
  const summaryQty = activeOffer.quantity || 1;

  return (
    <div className="space-y-4">
      {/* Résumé de la commande */}
      {!compact && (
        <div className="sf-order-card overflow-hidden rounded-2xl border border-[var(--sf-line,#B9D6BE)] bg-white px-5 py-4 text-[var(--sf-ink,#0A0A0A)]">
          <p className="text-sm font-semibold">{tr("Résumé de la commande")}</p>
          <div className="mt-2 flex items-start justify-between gap-4 border-b border-[var(--sf-line,#B9D6BE)] pb-3 text-sm">
            <span className="min-w-0 flex-1 break-words text-[var(--sf-ink,#0A0A0A)]/80">{summaryName}</span>
            <span className="shrink-0 text-[var(--sf-ink,#0A0A0A)]/80">
              {summaryQty} × {Math.round((activeOffer.totalPrice || 0) / summaryQty).toLocaleString(numLocale)} {curLabel}
            </span>
          </div>
          {promoDiscount > 0 && (
            <div className="mt-2 flex items-center justify-between text-sm text-[var(--sf-ink,#0A0A0A)]/80">
              <span>Code {promo?.code}</span>
              <span className="num">-{promoDiscount.toLocaleString(numLocale)} {curLabel}</span>
            </div>
          )}
          <div className="mt-3 flex items-center justify-between font-semibold" style={{ color: GREEN }}>
            <span className="text-base">Total</span>
            <span className="text-lg">{estimatedTotal.toLocaleString(numLocale)} {curLabel}</span>
          </div>
        </div>
      )}
    <div
      id={formId}
      className={cn(
        "text-[var(--sf-ink,#0A0A0A)]",
        compact
          ? "p-1 space-y-4 bg-white"
          : "sf-order-card overflow-hidden rounded-2xl border border-[var(--sf-line,#B9D6BE)] bg-white p-5 sm:p-6 space-y-5"
      )}
    >
      {/* 1. Titre & Avertissement optionnel */}
      <div className={cn("space-y-1.5", compact && "hidden")}>
        <h3 className="text-xl sm:text-2xl font-semibold leading-snug text-[var(--sf-ink,#0A0A0A)]">
          Remplissez ce formulaire pour commander
        </h3>
        {settings.isWarningEnabled && settings.warningText && (
          <div className="p-3 rounded-md bg-amber-50/80 border border-amber-200 text-sm text-amber-950 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="leading-snug">{settings.warningText}</p>
          </div>
        )}
      </div>

      {/* 2. Variantes du produit (Prompt 05-V : Taille, Couleur, Pointure, etc.) */}
      {!isVariantControlled && product.variants && product.variants.length > 0 && (
        <div className="space-y-2">
          <label className="block text-sm font-bold text-[var(--sf-ink,#0A0A0A)]">
            Choisissez votre variante
          </label>
          <div className="flex flex-wrap gap-2">
            {product.variants.map((variant) => {
              const isSelected = selectedVariantId === variant.id;
              const isOutOfStock = false;
              return (
                <button
                  key={variant.id}
                  type="button"
                  disabled={isOutOfStock}
                  onClick={() => setSelectedVariantId(variant.id)}
                  className={cn(
                    "px-3.5 py-2 rounded-md text-sm font-bold transition-colors border flex items-center gap-1.5 cursor-pointer min-h-[40px]",
                    isSelected
                      ? "border-2 border-[#121212] bg-[#121212] text-[#FAF8F5]"
                      : isOutOfStock
                        ? "border-black/[0.08] bg-black/[0.03] text-[var(--sf-ink,#0A0A0A)] cursor-not-allowed opacity-60 line-through"
                        : "border-black/[0.1] bg-white text-[var(--sf-ink,#0A0A0A)] hover:border-black/30"
                  )}
                >
                  <span>{variant.name}</span>
                  {variant.price && variant.price !== product.price ? (
                    <span className="text-[13px] opacity-80">
                      ({variant.price.toLocaleString(numLocale)} {curLabel})
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Offres de quantité (si configurées) */}
      {!isOfferControlled && quantityOffers.length > 1 && (
        <div className="space-y-2">
          <label className="block text-sm font-bold text-[var(--sf-ink,#0A0A0A)]">
            Sélectionnez votre formule :
          </label>
          <div className="grid grid-cols-1 gap-2">
            {quantityOffers.map((offer) => {
              const isSelected = offer.id === selectedOfferId;
              return (
                <label
                  key={offer.id}
                  onClick={() => setSelectedOfferId(offer.id)}
                  className={cn(
                    "flex items-center justify-between p-3 rounded-md border text-sm cursor-pointer select-none transition-colors",
                    isSelected
                      ? "border-2 border-[#121212] bg-black/[0.02] font-bold"
                      : "border-black/[0.08] hover:border-black/20 bg-white"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="quantity_offer_choice"
                      checked={isSelected}
                      onChange={() => setSelectedOfferId(offer.id)}
                      className="h-4 w-4 accent-[#121212] text-[var(--sf-ink,#0A0A0A)] cursor-pointer"
                    />
                    <div>
                      <span className="text-[var(--sf-ink,#0A0A0A)] block font-extrabold">{offer.label}</span>
                      {offer.savingsAmount > 0 && (
                        <span className="text-[13px] text-[var(--sf-ink,#0A0A0A)] font-bold">
                          Économisez {offer.savingsAmount.toLocaleString(numLocale)} {curLabel}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-semibold text-[var(--sf-ink,#0A0A0A)]">
                      {offer.totalPrice.toLocaleString(numLocale)} {curLabel}
                    </span>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* Avertissement anti-doublon 24h si détecté */}
      {duplicateWarning && (
        <div className="p-4 rounded-md bg-amber-50 border border-amber-300 text-sm text-amber-950 space-y-2.5">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">{tr("Commande similaire déjà enregistrée aujourd'hui")}</p>
              <p className="text-[13px] mt-0.5 leading-relaxed">{duplicateWarning}</p>
            </div>
          </div>
          <div className="flex gap-2 justify-end pt-1">
            <button
              type="button"
              onClick={() => setDuplicateWarning(null)}
              className="px-3 py-1.5 rounded-md border border-black/[0.1] bg-white text-[13px] font-bold text-[var(--sf-ink,#0A0A0A)]"
            >
              Modifier mes informations
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmedDuplicateBypass(true);
                setDuplicateWarning(null);
              }}
              className="px-3 py-1.5 rounded-md bg-amber-700 text-white text-[13px] font-bold"
            >
              Confirmer ce 2ème colis
            </button>
          </div>
        </div>
      )}

      {/* Formulaire de coordonnées */}
      <form onSubmit={handleSubmit} onFocusCapture={notifyInitiateCheckout} className="flex flex-col gap-4">
        <input id={`${formId}-hp`} name="website" type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" defaultValue="" className="absolute -left-[9999px] h-0 w-0 opacity-0" />
        {/* Champ anti-robot Honeypot invisible */}
        <input
          type="text"
          name="website_url_check"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
          tabIndex={-1}
          autoComplete="off"
          className="hidden"
          aria-hidden="true"
        />

        {/* Nom & Prénom */}
        <div style={{ order: ordOf(fName?.id, 10) }}>
          <label className="block text-sm font-semibold text-[var(--sf-ink,#0A0A0A)] mb-1.5">
            {fName?.label || tr("Nom complet")} <span className="text-rose-600">*</span>
          </label>
          <div className="relative">
            <User className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: GREEN }} />
            <input
              type="text"
              required
              autoComplete="name"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={fName?.placeholder || tr("Ex. : Awa Koné")}
              className={fieldCls}
            />
          </div>
        </div>

        {/* Téléphone avec indicatif pays dans un conteneur unique arrondi (Prompt 05-F) */}
        <div className="space-y-1.5" style={{ order: ordOf(fPhone?.id, 20) }}>
          <label className="block text-sm font-semibold text-[var(--sf-ink,#0A0A0A)]">
            {fPhone?.label || tr("Téléphone")} <span className="text-rose-600">*</span>
          </label>
          <div className="flex items-center rounded-xl border border-[var(--sf-line,#B9D6BE)] bg-[var(--sf-soft2,#F7FAF8)] overflow-hidden focus-within:border-[var(--sf-primary,#0B4A14)] focus-within:ring-2 focus-within:ring-[var(--sf-primary,#0B4A14)]/30 h-[52px]">
            {/* Sélecteur de pays compact ~96px avec drapeau SVG + indicatif */}
            <div className="relative flex items-center shrink-0 w-[104px] bg-[#D5E8D9] pl-4 pr-2.5 h-[52px]">
              <CountryFlag code={countryCode} width={18} height={12} className="shrink-0" />
              <span className="text-sm font-mono font-bold text-[var(--sf-ink,#0A0A0A)] ml-1.5">{phonePrefix}</span>
              <ChevronDown className="h-3 w-3 text-[var(--sf-ink,#0A0A0A)] ml-auto shrink-0 pointer-events-none" />
              <select
                value={countryCode}
                onChange={(e) => handleCountryChange(e.target.value)}
                disabled={visitorServed}
                className="absolute inset-0 opacity-0 w-full h-full cursor-pointer disabled:cursor-default"
                aria-label={tr("Sélectionner le pays")}
              >
                {ALL_COUNTRIES_LIST.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name} ({c.dialCode})
                  </option>
                ))}
              </select>
            </div>

            {/* Saisie du numéro de téléphone */}
            <input
              type="tel"
              inputMode="tel"
              required
              autoComplete="tel"
              value={phoneLocal}
              onChange={(e) => setPhoneLocal(cleanLocalPhone(e.target.value, phonePrefix))}
              placeholder={fPhone?.placeholder || "Ex. : 90 12 34 56"}
              className="flex-1 min-w-0 h-[52px] px-4 text-base text-[var(--sf-ink,#0A0A0A)] placeholder:text-[var(--sf-ink,#0A0A0A)]/45 focus:outline-none bg-transparent"
            />
          </div>

          {/* Règle Prompt 05-P #3 : Si pays désactivé pour la boutique */}
          {visitorBlocked && (
            <div className="p-3 mt-2 rounded-md bg-rose-500/10 border border-rose-500/30 text-sm text-rose-950 flex items-start gap-2" role="alert">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>
                Cette boutique ne livre pas en {getCountryByCode(visitorCode || "")?.name || visitorCode} : la commande n'est pas possible depuis ce pays.
              </span>
            </div>
          )}
          {!shopEnabledCountries.some((c) => c.code === countryCode) && (
            <div className="p-3 mt-2 rounded-md bg-amber-500/10 border border-amber-500/30 text-sm text-amber-950 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Cette boutique ne livre pas encore dans ce pays ({getCountryByCode(countryCode)?.name || countryCode}).</span>
              </div>
              {shopBrand.whatsapp && (              <a
                href={`https://wa.me/${(shopBrand.whatsapp || "").replace(/\D/g, "")}?text=${encodeURIComponent(
                  `Bonjour, je souhaite commander depuis ${getCountryByCode(countryCode)?.name || countryCode} : ${product.name}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-lg bg-[#25D366] text-white font-bold text-[13px] shrink-0 hover:bg-[#1EBE5D] flex items-center gap-1"
              >
                <MessageCircle className="w-3.5 h-3.5 fill-white" />
                <span>WhatsApp</span>
              </a>
              )}
            </div>
          )}

        </div>

        {/* Ville ou quartier saisie librement avec détection de zone par signaux */}
        <div className="space-y-1.5" style={{ order: ordOf(fCity?.id, 30) }}>
          <label className="block text-sm font-semibold text-[var(--sf-ink,#0A0A0A)]">
            {fCity?.label || tr("Ville de livraison")} <span className="text-rose-600">*</span>
          </label>
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: GREEN }} />
            <input
              type="text"
              required
              maxLength={80}
              autoComplete="address-level2"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder={fCity?.placeholder || tr("Votre ville de livraison")}
              className={fieldCls}
            />
            {isCheckingZone && (
              <span className="absolute right-4 top-4 text-[13px] text-[var(--sf-ink,#0A0A0A)]/50">
                Vérification...
              </span>
            )}
          </div>

        </div>
        {/* Bannière informative spécifique selon la zone de livraison */}
        {isExpedition && (
          <div style={{ order: ordOf(fCity?.id, 30) + 1 }} className="p-3.5 rounded-md bg-amber-50 border border-amber-200 text-sm text-amber-950 flex items-start gap-2.5">
            <Truck className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong className="block font-bold">{tr("Zone d'expédition interurbaine (3 à 5 jours)")}</strong>
              <p className="text-[13px] text-amber-900 mt-0.5 leading-snug">
                Livraison <strong>GRATUITE</strong> en point relais sécurisé. Un paiement préalable par Mobile Money est requis avant l'expédition du colis.
              </p>
            </div>
          </div>
        )}

        {isNotServed && (
          <div style={{ order: ordOf(fCity?.id, 30) + 1 }} className="p-3.5 rounded-md bg-rose-50 border border-rose-200 text-sm text-rose-950 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-rose-700 shrink-0 mt-0.5" />
            <div>
              <strong className="block font-bold text-rose-900">{tr("Livraison indisponible dans cette ville")}</strong>
              <p className="text-[13px] text-rose-800 mt-0.5 leading-snug">
                {tr("Nous ne desservons pas encore cette localité. Veuillez sélectionner une ville voisine ou nous contacter directement sur WhatsApp.")}
              </p>
            </div>
          </div>
        )}

        {/* Adresse ou point de repère précis */}
        {showAddress && (
        <div style={{ order: ordOf(fAddress?.id, 50) }}>
          <label className="block text-sm font-bold text-[var(--sf-ink,#0A0A0A)] mb-1">
            {fAddress?.label || tr("Adresse exacte ou point de repère")} {(!fAddress || fAddress.required) && <span className="text-rose-600">*</span>}
          </label>
          <input
            type="text"
            required={!fAddress || fAddress.required}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder={fAddress?.placeholder || tr("Ex: Près de la Pharmacie de la Paix, maison clôturée...")}
            className="w-full min-h-[44px] px-3.5 py-2.5 text-base sm:text-sm rounded-md border border-black/[0.1] bg-white text-[var(--sf-ink,#0A0A0A)] placeholder:text-[var(--sf-ink,#0A0A0A)] focus:outline-none focus:ring-2 focus:ring-black/[0.15]"
          />
        </div>
        )}

        {/* Champs ajoutés par le vendeur (Formulaire de commande) */}
        {extraFields.map((f) => {
          const common = "w-full px-4 text-base rounded-xl border border-[var(--sf-line,#B9D6BE)] bg-[var(--sf-soft2,#F7FAF8)] text-[var(--sf-ink,#0A0A0A)] placeholder:text-[var(--sf-ink,#0A0A0A)]/45 focus:outline-none focus:border-[var(--sf-primary,#0B4A14)] focus:ring-2 focus:ring-[var(--sf-primary,#0B4A14)]/30";
          const val = extras[f.id] || "";
          const set = (v: string) => setExtras((x) => ({ ...x, [f.id]: v }));
          return (
            <div key={f.id} style={{ order: ordOf(f.id, 60) }}>
              <label className="block text-sm font-semibold text-[var(--sf-ink,#0A0A0A)] mb-1.5">
                {f.label} {f.required && <span className="text-rose-600">*</span>}
              </label>
              {f.kind === "textarea" ? (
                <textarea rows={2} required={f.required} value={val} onChange={(e) => set(e.target.value)} placeholder={f.placeholder || tr("Informations complémentaires")} className={`${common} min-h-[64px] py-3`} />
              ) : f.kind === "select" || f.kind === "country" ? (
                <select
                  required={f.required}
                  value={val}
                  disabled={f.kind === "country" && visitorServed}
                  onChange={(e) => {
                    set(e.target.value);
                    // Le pays choisi ici commande aussi l'indicatif téléphonique et le pays de la commande
                    if (f.kind === "country") {
                      const picked = ALL_COUNTRIES_LIST.find((c) => c.name === e.target.value);
                      if (picked) handleCountryChange(picked.code);
                    }
                  }}
                  className={`${common} min-h-[44px]`}
                >
                  <option value="">{f.placeholder || "Choisissez…"}</option>
                  {(f.kind === "country" ? ALL_COUNTRIES_LIST.map((c) => c.name) : f.options || []).map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              ) : (
                <input
                  type={f.kind === "email" ? "email" : f.kind === "phone" ? "tel" : "text"}
                  inputMode={f.kind === "phone" ? "tel" : undefined}
                  required={f.required}
                  value={val}
                  onChange={(e) => set(e.target.value)}
                  placeholder={f.placeholder}
                  className={`${common} min-h-[44px] py-2.5`}
                />
              )}
            </div>
          );
        })}

        {/* Note */}
        {!hasNoteExtra && (
        <div style={{ order: 70 }}>
          <label className="block text-sm font-semibold text-[var(--sf-ink,#0A0A0A)] mb-1.5">{tr("Précisions pour la livraison")}</label>
          <div className="relative">
            <FileText className="pointer-events-none absolute left-4 top-4 h-4 w-4" style={{ color: GREEN }} />
            <textarea
              rows={2}
              value={deliveryPrecision}
              onChange={(e) => setDeliveryPrecision(e.target.value)}
              placeholder={tr("Informations complémentaires")}
              className="w-full min-h-[64px] pl-12 pr-4 py-3 rounded-xl border border-[var(--sf-line,#B9D6BE)] bg-[var(--sf-soft2,#F7FAF8)] text-base text-[var(--sf-ink,#0A0A0A)] placeholder:text-[var(--sf-ink,#0A0A0A)]/45 focus:outline-none focus:border-[var(--sf-primary,#0B4A14)] focus:ring-2 focus:ring-[var(--sf-primary,#0B4A14)]/30"
            />
          </div>
        </div>
        )}
        {/* E-mail optionnel */}
        {settings.showEmailField && (
          <div style={{ order: 80 }}>
            <label className="block text-sm font-bold text-[var(--sf-ink,#0A0A0A)] mb-1">
              Adresse e-mail (Facultatif)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={tr("Pour recevoir votre reçu par e-mail")}
              className="w-full min-h-[40px] px-3 py-2 text-sm rounded-md border border-black/[0.08] bg-white text-[var(--sf-ink,#0A0A0A)] placeholder:text-[var(--sf-ink,#0A0A0A)] focus:outline-none"
            />
          </div>
        )}

        {/* Case d'engagement (S'adapte dynamiquement si expédition prépayée) */}
        {settings.requireCommitmentCheckbox && !isNotServed && (
          <label style={{ order: 900 }} className="flex items-start gap-2.5 p-3 rounded-md bg-[var(--sf-soft2,#FAFAF9)] border border-black/[0.06] cursor-pointer select-none">
            <input
              type="checkbox"
              required
              checked={commitmentChecked}
              onChange={(e) => setCommitmentChecked(e.target.checked)}
              className="h-4 w-4 mt-0.5 rounded text-emerald-600 focus:ring-emerald-500 accent-emerald-600 cursor-pointer shrink-0"
            />
            <span className="text-sm font-semibold text-[var(--sf-ink,#0A0A0A)] leading-relaxed">
              {isExpedition
                ? tr("Je confirme ma commande et je m'engage à payer sous 24h par Mobile Money pour que mon colis soit expédié.")
                : settings.commitmentCheckboxText}
            </span>
          </label>
        )}

        {/* Code promo */}
        <div style={{ order: 910 }} className="text-sm">
          {promo ? (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[var(--sf-ink,#0A0A0A)]">
              <span>Code {promo.code} appliqué, vous économisez {promo.discount.toLocaleString(numLocale)} {curLabel}.</span>
              <button
                type="button"
                onClick={() => { setPromo(null); setPromoInput(""); setPromoMsg(null); }}
                className="min-h-[44px] cursor-pointer font-semibold underline underline-offset-4"
              >
                Retirer
              </button>
            </p>
          ) : promoOpen ? (
            <div className="space-y-1.5">
              <label htmlFor={`${formId}-promo`} className="font-semibold text-[var(--sf-ink,#0A0A0A)]">{tr("Code promo")}</label>
              <div className="flex gap-2">
                <input
                  id={`${formId}-promo`}
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void checkPromo(promoInput); } }}
                  autoComplete="off"
                  maxLength={30}
                  className="h-12 min-w-0 flex-1 rounded-xl border border-[var(--sf-line,#B9D6BE)] bg-white px-3 text-base"
                />
                <button
                  type="button"
                  onClick={() => void checkPromo(promoInput)}
                  disabled={promoBusy || promoInput.length < 3}
                  className="h-12 shrink-0 cursor-pointer rounded-xl border border-[var(--sf-primary,#0B4A14)] px-4 font-semibold text-[var(--sf-ink,#0A0A0A)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {promoBusy ? tr("Vérification") : tr("Appliquer")}
                </button>
              </div>
              {promoMsg && <p role="alert" className="text-rose-800">{promoMsg}</p>}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setPromoOpen(true)}
              className="min-h-[44px] cursor-pointer font-semibold text-[var(--sf-ink,#0A0A0A)] underline underline-offset-4"
            >
              {tr("J'ai un code promo")}
            </button>
          )}
        </div>

        {/* Message d'erreur serveur */}
        {errorMessage && (
          <div style={{ order: 920 }} className="p-3 rounded-md bg-rose-50 border border-rose-200 text-sm text-rose-800 font-medium">
            {errorMessage}
          </div>
        )}

        {/* Bouton Principal de commande */}
        <button
          type="submit"
          disabled={isSubmitting || isNotServed || effectiveOutOfStock || visitorBlocked}
          style={{
            order: 930,
            // La couleur principale de la boutique prime sur la couleur du bouton du modèle de formulaire
            backgroundColor: effectiveOutOfStock || isNotServed ? "#888880" : `var(--sf-primary, ${fc?.buttonColor || "#0B4A14"})`,
            color: `var(--sf-on-primary, ${fc?.buttonColor ? readableTextColor(fc.buttonColor) : "#FFFFFF"})`,
          }}
          className={cn("sf-order-btn w-full min-h-[52px] py-3 px-4 rounded-xl font-bold text-base flex items-center justify-center gap-2 hover:opacity-95 active:translate-y-px transition-[opacity,transform] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer")}
        >
          {isSubmitting ? (
            <span className="flex items-center gap-2">
              <span className="h-4 w-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
              Envoi de la commande
            </span>
          ) : isNotServed ? (
            <span>{tr("Livraison indisponible dans cette ville")}</span>
          ) : (
            <>
              <ShoppingCart className="h-4 w-4 shrink-0" />
              <span>{isExpedition ? tr("Commander et payer avant expédition") : (lang === "en" ? `Order, pay on delivery (${estimatedTotal.toLocaleString(numLocale)} ${curLabel})` : `Commander, payer à la livraison (${estimatedTotal.toLocaleString(numLocale)} ${curLabel})`)}</span>
            </>
          )}
        </button>

        {/* Réassurance */}
        <p style={{ order: 940 }} className="flex items-center justify-center gap-1.5 text-center text-sm text-[var(--sf-ink,#0A0A0A)]/70">
          <Lock className="h-3.5 w-3.5 shrink-0" />
          <span>{tr("Utilisées uniquement pour votre livraison.")}</span>
        </p>
      </form>
    </div>
    </div>
  );
}

// Barre d'action mobile collante
export function StickyMobileOrderBar({
  storeSlug = "",
  productPrice,
  formTargetId = "standard-cod-order-form",
  primaryColor = "#121212",
  contrastTextColor = "#FFFFFF",
}: {
  storeSlug?: string;
  productPrice: number;
  formTargetId?: string;
  primaryColor?: string;
  contrastTextColor?: string;
}) {
  const lang = normalizeLang(useShopBrand(storeSlug).lang);
  const tr = makeTr(lang);
  const numLocale = lang === "en" ? "en-US" : "fr-FR";
  const curLabel = useCurrencyLabel();
  const storeCurrency = useStoreCurrency();
  const handleScrollToForm = () => {
    const el = document.getElementById(formTargetId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <aside
      aria-label={tr("Commander rapidement")}
      className="fixed bottom-0 inset-x-0 z-40 p-3 bg-white/95 backdrop-blur-md border-t border-black/[0.08] lg:hidden shadow-2xl flex items-center justify-between gap-3 pb-[calc(12px+env(safe-area-inset-bottom))]"
    >
      <div>
        <span className="text-sm font-bold text-[var(--sf-ink,#0A0A0A)] block">{tr("Paiement à la livraison")}</span>
        <span className="text-base font-semibold text-[var(--sf-ink,#0A0A0A)]">
          {productPrice.toLocaleString(numLocale)} {curLabel}
        </span>
      </div>
      <button
        type="button"
        onClick={handleScrollToForm}
        style={{
          backgroundColor: `var(--sf-primary, ${primaryColor})`,
          color: `var(--sf-on-primary, ${contrastTextColor})`,
        }}
        className="min-h-[46px] px-6 py-2.5 rounded-md font-semibold text-sm tracking-wide flex items-center gap-2 cursor-pointer"
      >
        <ShoppingBag className="h-4 w-4" />
        <span>{lang === "en" ? "Order" : "Commander"}, {productPrice.toLocaleString(numLocale)} {curLabel}</span>
      </button>
    </aside>
  );
}
