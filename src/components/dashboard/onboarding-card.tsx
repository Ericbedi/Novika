"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Check, X } from "lucide-react";
import { useApp } from "@/components/layout/app-shell";

interface OnboardingCardProps {
  storeSlug: string;
}

type Step = {
  key: string;
  title: string;
  detail: string;
  done: boolean;
  actionLabel: string;
  href: string;
  external?: boolean;
};

/**
 * Guide de démarrage : chaque étape se coche à partir des données réelles de la boutique
 * (pays et devise, catalogue, numéro WhatsApp, commandes reçues). Rien n'est simulé.
 */
export function OnboardingCard({ storeSlug }: OnboardingCardProps) {
  const { activeStore } = useApp();
  const [dismissed, setDismissed] = useState(false);
  const [productCount, setProductCount] = useState<number | null>(null);
  const [orderCount, setOrderCount] = useState<number | null>(null);

  const dismissKey = `novika_onboarding_dismissed_${storeSlug}`;

  useEffect(() => {
    try {
      const legacy = localStorage.getItem(`afribuilder_onboarding_dismissed_${storeSlug}`);
      setDismissed(localStorage.getItem(dismissKey) === "true" || legacy === "true");
    } catch {
      /* stockage indisponible : la carte reste visible */
    }
  }, [storeSlug, dismissKey]);

  useEffect(() => {
    let alive = true;
    const q = encodeURIComponent(storeSlug);
    fetch(`/api/products?store=${q}`)
      .then((r) => r.json())
      .then((d) => {
        // Seul le catalogue de la base fait foi : un repli local ne dit rien de la vraie boutique
        if (alive && d?.source === "supabase" && Array.isArray(d.products)) setProductCount(d.products.length);
      })
      .catch(() => {});
    fetch(`/api/orders?store=${q}`)
      .then((r) => r.json())
      .then((d) => {
        if (alive && d?.success && Array.isArray(d.orders)) setOrderCount(d.orders.length);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [storeSlug]);

  // Tant que le catalogue et les commandes ne sont pas connus, on n'affiche rien plutôt que des étapes fausses
  if (productCount === null || orderCount === null) return null;

  const base = `/app/${storeSlug}`;
  const hasCountry = Boolean(activeStore?.country && activeStore?.currency);
  const hasWhatsapp = Boolean(activeStore?.whatsappNumber && activeStore.whatsappNumber.replace(/\D/g, "").length >= 6);

  const steps: Step[] = [
    {
      key: "country",
      title: "Pays et devise",
      detail: hasCountry
        ? `${activeStore.countryName || activeStore.country}, prix en ${activeStore.currency}.`
        : "Choisissez le pays où vous livrez et la devise de vos prix.",
      done: hasCountry,
      actionLabel: hasCountry ? "Modifier" : "Choisir",
      href: `${base}/reglages`,
    },
    {
      key: "product",
      title: "Premier produit",
      detail: productCount > 0 ? `${productCount} produit${productCount > 1 ? "s" : ""} dans le catalogue.` : "Ajoutez un produit : il est publié dès son enregistrement.",
      done: productCount > 0,
      actionLabel: productCount > 0 ? "Gérer les produits" : "Ajouter un produit",
      href: productCount > 0 ? `${base}/produits` : `${base}/produits?action=new`,
    },
    {
      key: "whatsapp",
      title: "Numéro WhatsApp de la boutique",
      detail: hasWhatsapp ? `Vos clients vous joignent au ${activeStore.whatsappNumber}.` : "Vos clients s'en servent pour vous écrire depuis la boutique.",
      done: hasWhatsapp,
      actionLabel: hasWhatsapp ? "Modifier" : "Renseigner",
      href: `${base}/reglages`,
    },
    {
      key: "order",
      title: "Première commande",
      detail:
        orderCount > 0
          ? `${orderCount} commande${orderCount > 1 ? "s" : ""} reçue${orderCount > 1 ? "s" : ""}.`
          : "Partagez le lien de votre boutique : les commandes arrivent dans l'onglet Commandes.",
      done: orderCount > 0,
      actionLabel: orderCount > 0 ? "Voir les commandes" : "Ouvrir la boutique",
      href: orderCount > 0 ? `${base}/commandes` : `/boutique/${storeSlug}`,
      external: orderCount === 0,
    },
  ];

  const doneCount = steps.filter((s) => s.done).length;
  if (doneCount === steps.length) return null;

  const setDismiss = (value: boolean) => {
    setDismissed(value);
    try {
      if (value) localStorage.setItem(dismissKey, "true");
      else {
        localStorage.removeItem(dismissKey);
        localStorage.removeItem(`afribuilder_onboarding_dismissed_${storeSlug}`);
      }
    } catch {
      /* ignoré */
    }
  };

  if (dismissed) {
    return (
      <button
        type="button"
        onClick={() => setDismiss(false)}
        className="text-[14px] font-medium text-[color:var(--nv-ink-soft)] underline decoration-[#0B0B0F]/30 underline-offset-4 transition-colors hover:text-[color:var(--nv-ink)] hover:decoration-[#0B0B0F]"
      >
        Revoir le guide de démarrage ({doneCount} sur {steps.length})
      </button>
    );
  }

  return (
    <section aria-labelledby="onboarding-title" className="rounded-2xl border border-[color:var(--nv-line)] bg-white p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="onboarding-title" className="text-xl font-bold tracking-[-0.02em] text-[color:var(--nv-ink)]">
            Démarrez votre boutique
          </h2>
          <p className="num mt-1 text-[14px] text-[color:var(--nv-ink-soft)]">
            {doneCount} étape{doneCount > 1 ? "s" : ""} sur {steps.length} terminée{doneCount > 1 ? "s" : ""}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDismiss(true)}
          aria-label="Masquer le guide de démarrage"
          className="-mr-1.5 -mt-1.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[color:var(--nv-ink-soft)] transition-colors hover:bg-black/[0.05] hover:text-[color:var(--nv-ink)]"
        >
          <X className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-4 grid grid-cols-4 gap-1.5" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={doneCount} aria-label="Progression du guide">
        {steps.map((s) => (
          <span key={s.key} className={`h-1.5 rounded-full ${s.done ? "bg-[#0B0B0F]" : "bg-[#0B0B0F]/12"}`} />
        ))}
      </div>

      <ul className="mt-2 divide-y divide-[color:var(--nv-line)]">
        {steps.map((s) => (
          <li key={s.key} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span
                aria-hidden="true"
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                  s.done ? "border-[#0B0B0F] bg-[#0B0B0F] text-[#FAF8F5]" : "border-[#0B0B0F]/30 bg-white"
                }`}
              >
                {s.done && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
              </span>
              <div className="min-w-0">
                <h3 className="text-[15px] font-semibold text-[color:var(--nv-ink)]">
                  {s.title}
                  <span className="sr-only">{s.done ? " : terminé" : " : à faire"}</span>
                </h3>
                <p className="mt-0.5 text-[14px] leading-snug text-[color:var(--nv-ink-soft)]">{s.detail}</p>
              </div>
            </div>
            <Link
              href={s.href}
              {...(s.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className={`inline-flex h-10 shrink-0 items-center justify-center rounded-[10px] px-4 text-[14px] font-semibold transition-[background-color,transform] active:translate-y-px sm:self-center ${
                s.done
                  ? "border border-[color:var(--nv-line)] bg-white text-[color:var(--nv-ink)] hover:border-[#0B0B0F]/40"
                  : "bg-[#0B0B0F] text-[#FAF8F5] hover:bg-[#1F1F26]"
              }`}
            >
              {s.actionLabel}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
