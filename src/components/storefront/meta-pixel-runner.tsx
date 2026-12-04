"use client";

import { useEffect, useRef, useState } from "react";
import { ShopPixel, StorePixelSettings, resolveOrderEvents, type PaymentMode } from "@/lib/meta-pixels";

declare global {
  interface Window {
    fbq?: any;
    _fbq?: any;
  }
}

interface MetaPixelRunnerProps {
  storeSlug: string;
}

/** Devise ISO 4217 valide, sinon franc CFA par défaut (Meta refuse une devise inconnue). */
const isoCurrency = (c: unknown) => (typeof c === "string" && /^[A-Z]{3}$/.test(c) ? c : "XOF");

/**
 * Suivi Meta de la vitrine (Pixel navigateur). Les événements envoyés à la commande suivent les réglages de la boutique
 * par mode de paiement (achat direct payé avant l'envoi / paiement à la livraison), avec le même event_id que l'API Conversions
 * du serveur : Meta compte l'événement une seule fois.
 * Actif sans demande de consentement (choix du propriétaire de la plateforme).
 */
export function MetaPixelRunner({ storeSlug }: MetaPixelRunnerProps) {
  const [pixels, setPixels] = useState<ShopPixel[]>([]);
  const [settings, setSettings] = useState<StorePixelSettings>({ storeSlug, orderEventToSend: "Purchase" });
  const [loaded, setLoaded] = useState(false);
  const initialised = useRef<Set<string>>(new Set());
  const pixelsRef = useRef<ShopPixel[]>([]);
  const settingsRef = useRef<StorePixelSettings>(settings);
  const ready = useRef(false);
  const queue = useRef<{ type: string; detail: any }[]>([]);
  const processRef = useRef<(type: string, detail: any) => void>(() => {});
  pixelsRef.current = pixels;
  settingsRef.current = settings;

  // Pixels et réglages de la boutique
  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const res = await fetch(`/api/pixels?store=${encodeURIComponent(storeSlug)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (isMounted && data.success) {
          setPixels(data.pixels || []);
          if (data.settings) setSettings(data.settings);
          setLoaded(true);
        }
      } catch {
        // Un échec réseau n'interrompt jamais l'expérience du visiteur
      }
    })();
    return () => {
      isMounted = false;
    };
  }, [storeSlug]);

  // SDK Meta + pixels valables pour toute la boutique + PageView
  useEffect(() => {
    if (!loaded) return;
    const global = pixels.filter((p) => p.isActive && p.applyToAllProducts);
    if (!pixels.some((p) => p.isActive)) return; // aucun pixel : aucun script Meta ni appel réseau

    if (!window.fbq) {
      const n: any = (window.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      });
      if (!window._fbq) window._fbq = n;
      n.push = n;
      n.loaded = true;
      n.version = "2.0";
      n.queue = [];
      const script = document.createElement("script");
      script.async = true;
      script.src = "https://connect.facebook.net/fr_FR/fbevents.js";
      document.head.appendChild(script);
    }
    for (const p of global) {
      if (!initialised.current.has(p.pixelId)) {
        window.fbq("init", p.pixelId);
        initialised.current.add(p.pixelId);
        window.fbq("trackSingle", p.pixelId, "PageView");
      }
    }
    // Événements arrivés avant la fin du chargement (ex. « ViewContent » à l'affichage de la fiche produit)
    ready.current = true;
    const waiting = queue.current.splice(0);
    for (const ev of waiting) processRef.current(ev.type, ev.detail);
  }, [loaded, pixels]);

  // Événements de la vitrine : fiche produit, début de commande, commande validée
  useEffect(() => {
    /** Pixels concernés par ce produit ; un pixel limité à certains produits est initialisé au premier événement utile. */
    const forProduct = (productId?: string) => {
      const list = pixelsRef.current.filter((p) => p.isActive && (p.applyToAllProducts || (productId && p.productIds?.includes(productId))));
      for (const p of list) {
        if (!initialised.current.has(p.pixelId) && window.fbq) {
          window.fbq("init", p.pixelId);
          initialised.current.add(p.pixelId);
          window.fbq("trackSingle", p.pixelId, "PageView");
        }
      }
      return list;
    };

    processRef.current = (type, d) => {
      if (!window.fbq) return;
      const productId = d.productId ? String(d.productId) : undefined;
      if (type === "view_content") {
        if (!productId) return;
        for (const p of forProduct(productId)) {
          window.fbq("trackSingle", p.pixelId, "ViewContent", {
            content_name: d.productName,
            content_ids: [productId],
            content_type: "product",
            value: Math.round(Number(d.amount) || 0),
            currency: isoCurrency(d.currency),
          });
        }
      } else if (type === "add_to_cart") {
        for (const p of forProduct(productId)) {
          window.fbq("trackSingle", p.pixelId, "AddToCart", {
            content_name: d.productName,
            content_ids: productId ? [productId] : [],
            content_type: "product",
            value: Math.round(Number(d.amount) || 0),
            currency: isoCurrency(d.currency),
          });
        }
      } else if (type === "initiate_checkout") {
        for (const p of forProduct(productId)) {
          window.fbq("trackSingle", p.pixelId, "InitiateCheckout", {
            content_name: d.productName,
            content_ids: productId ? [productId] : [],
            content_type: "product",
            value: Math.round(Number(d.amount) || 0),
            currency: isoCurrency(d.currency),
          });
        }
      } else if (type === "order_completed") {
        // « Purchase » ou « Lead » selon le mode de paiement (même event_id que le serveur → pas de doublon)
        const mode: PaymentMode = d.paymentMode === "prepaid" ? "prepaid" : "cod";
        const eventId = d.eventId || `evt_order_${d.orderNumber || Date.now()}`;
        const params = {
          content_name: d.productName,
          content_ids: productId ? [productId] : [],
          content_type: "product",
          value: Math.round(Number(d.amount) || 0),
          currency: isoCurrency(d.currency),
          order_id: d.orderNumber,
        };
        for (const p of forProduct(productId)) {
          const { orderEvent } = resolveOrderEvents(settingsRef.current, p, mode);
          window.fbq("trackSingle", p.pixelId, orderEvent, params, { eventID: eventId });
        }
      }
    };

    const handle = (type: string) => (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      if (!ready.current) {
        if (queue.current.length < 20) queue.current.push({ type, detail });
        return;
      }
      processRef.current(type, detail);
    };
    const onView = handle("view_content");
    const onInit = handle("initiate_checkout");
    const onAdd = handle("add_to_cart");
    const onOrder = handle("order_completed");
    window.addEventListener("novika:view_content", onView);
    window.addEventListener("novika:initiate_checkout", onInit);
    window.addEventListener("novika:add_to_cart", onAdd);
    window.addEventListener("novika:order_completed", onOrder);
    return () => {
      window.removeEventListener("novika:view_content", onView);
      window.removeEventListener("novika:initiate_checkout", onInit);
      window.removeEventListener("novika:add_to_cart", onAdd);
      window.removeEventListener("novika:order_completed", onOrder);
    };
  }, []);

  return null;
}
