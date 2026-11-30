"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, MessageCircle, RefreshCw, SearchX } from "lucide-react";
import type { TrackingView } from "@/lib/order-tracking";

const REFRESH_MS = 30_000;

const UI = {
  fr: {
    hello: "Bonjour",
    order: "Commande",
    items: "Votre commande",
    refresh: "Actualiser",
    updated: "Mis à jour",
    whatsapp: "Écrire sur WhatsApp",
    help: "Une question sur votre livraison ?",
    notFoundTitle: "Lien de suivi introuvable",
    notFoundText: "Ce lien est incorrect ou a expiré. Vérifiez le message reçu de la boutique.",
    delivery: "Livraison à",
  },
  en: {
    hello: "Hello",
    order: "Order",
    items: "Your order",
    refresh: "Refresh",
    updated: "Updated",
    whatsapp: "Message on WhatsApp",
    help: "A question about your delivery?",
    notFoundTitle: "Tracking link not found",
    notFoundText: "This link is incorrect or has expired. Check the message you received from the shop.",
    delivery: "Delivery to",
  },
} as const;

function fmt(iso: string | null, lang: "fr" | "en") {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(lang === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function TrackingClient({ token, initial }: { token: string; initial: TrackingView | null }) {
  const [view, setView] = useState<TrackingView | null>(initial);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/tracking/${token}`, { cache: "no-store" });
      if (res.status === 404) setView(null);
      else if (res.ok) {
        const j = await res.json();
        if (j?.tracking) setView(j.tracking as TrackingView);
      }
    } catch {
      /* réseau lent : on garde l'affichage actuel */
    } finally {
      setBusy(false);
    }
  }, [token]);

  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [refresh]);

  const lang = view?.lang ?? "fr";
  const t = UI[lang];
  const primary = view?.color || "#1F3A26";
  const style = { ["--sf-primary" as string]: primary } as React.CSSProperties;

  if (!view) {
    return (
      <main style={style} className="min-h-screen bg-[#FAF8F5] text-[#10261A] flex items-center justify-center px-4">
        <div className="max-w-sm text-center">
          <SearchX className="mx-auto mb-4 h-10 w-10 text-[#4A5A4F]" aria-hidden />
          <h1 className="text-xl font-extrabold">{UI.fr.notFoundTitle}</h1>
          <p className="mt-2 text-sm text-[#4A5A4F]">{UI.fr.notFoundText}</p>
        </div>
      </main>
    );
  }

  const tone = view.tone;
  const badge =
    tone === "alert" ? "bg-amber-100 text-amber-900" : tone === "done" ? "bg-[var(--sf-primary)] text-white" : "bg-[var(--sf-primary)]/10 text-[var(--sf-primary)]";

  return (
    <main style={style} className="min-h-screen bg-[#FAF8F5] text-[#10261A]">
      <div className="mx-auto max-w-lg px-4 py-8 sm:py-12">
        <p className="text-sm font-bold text-[var(--sf-primary)]">{view.shopName}</p>

        <section className="mt-4 rounded-2xl border border-[#10261A]/10 bg-white p-5 shadow-sm">
          <p className="text-sm text-[#4A5A4F]">
            {view.firstName ? `${t.hello} ${view.firstName}` : t.hello}, {t.order.toLowerCase()} <span className="num font-semibold text-[#10261A]">{view.orderNumber}</span>
          </p>
          <h1 className="mt-2 text-2xl font-extrabold leading-tight">{view.headline}</h1>
          <p className={`mt-3 inline-block rounded-lg px-3 py-2 text-sm font-medium ${badge}`}>{view.detail}</p>
          {view.city && (
            <p className="mt-3 text-sm text-[#4A5A4F]">
              {t.delivery} {view.city}
            </p>
          )}
        </section>

        <section className="mt-4 rounded-2xl border border-[#10261A]/10 bg-white p-5" aria-label="Suivi">
          <ol className="relative">
            {view.steps.map((s, i) => {
              const last = i === view.steps.length - 1;
              return (
                <li key={s.key} className="relative flex gap-4 pb-6 last:pb-0" aria-current={s.current ? "step" : undefined}>
                  {!last && (
                    <span aria-hidden className={`absolute left-[13px] top-7 h-[calc(100%-1.75rem)] w-0.5 ${s.done ? "bg-[var(--sf-primary)]" : "bg-[#10261A]/10"}`} />
                  )}
                  <span
                    className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 ${
                      s.done ? "border-[var(--sf-primary)] bg-[var(--sf-primary)] text-white" : s.current ? "border-[var(--sf-primary)] bg-white" : "border-[#10261A]/15 bg-white"
                    }`}
                  >
                    {s.done ? <Check className="h-4 w-4" aria-hidden /> : s.current ? <span className="h-2.5 w-2.5 rounded-full bg-[var(--sf-primary)]" /> : null}
                  </span>
                  <div className="min-w-0 pt-0.5">
                    <p className={`text-sm ${s.done || s.current ? "font-bold" : "text-[#4A5A4F]"}`}>{s.label}</p>
                    {s.at && (s.done || s.current) && (
                      <p className="num text-xs text-[#4A5A4F]" suppressHydrationWarning>
                        {fmt(s.at, lang)}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {view.items.length > 0 && (
          <section className="mt-4 rounded-2xl border border-[#10261A]/10 bg-white p-5">
            <h2 className="text-sm font-bold">{t.items}</h2>
            <ul className="mt-2 space-y-1 text-sm">
              {view.items.map((it, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span className="min-w-0 break-words">{it.name}</span>
                  <span className="num shrink-0 text-[#4A5A4F]">× {it.quantity}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {view.whatsapp && (
          <section className="mt-4 rounded-2xl border border-[#10261A]/10 bg-white p-5">
            <p className="text-sm text-[#4A5A4F]">{t.help}</p>
            <a
              href={`https://wa.me/${view.whatsapp}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--sf-primary)] px-4 text-sm font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sf-primary)]"
            >
              <MessageCircle className="h-4 w-4" aria-hidden />
              {t.whatsapp}
            </a>
          </section>
        )}

        <div className="mt-5 flex items-center justify-between text-xs text-[#4A5A4F]">
          <span className="num" suppressHydrationWarning>
            {t.updated} {fmt(view.updatedAt, lang)}
          </span>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={busy}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 font-semibold text-[var(--sf-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--sf-primary)] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? "motion-safe:animate-spin" : ""}`} aria-hidden />
            {t.refresh}
          </button>
        </div>
      </div>
    </main>
  );
}
