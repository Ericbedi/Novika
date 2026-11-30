"use client";

import React from "react";
import { Download } from "lucide-react";
import { PWAInstallProvider, usePWAInstall } from "@/lib/pwa-install-context";

function InstallInner() {
  const { isInstalled, promptInstall } = usePWAInstall();

  if (isInstalled) {
    return <p className="text-[13px] text-[color:var(--nv-ink-soft)]">L&apos;application est installée sur cet appareil.</p>;
  }

  return (
    <div className="flex items-center justify-between gap-4">
      <p className="text-[13px] leading-snug text-[color:var(--nv-ink-soft)]">Ouvrez l&apos;application en un geste depuis votre écran d&apos;accueil.</p>
      <button
        type="button"
        onClick={() => void promptInstall()}
        className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-[color:var(--nv-line)] bg-white px-3.5 text-[13px] font-semibold text-[color:var(--nv-ink)] transition-colors hover:border-[#1F3A26]/40 active:translate-y-px"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        Installer
      </button>
    </div>
  );
}

/** Bouton d'installation PWA autonome (pages publiques : connexion, invitation). */
export function InstallAppCard() {
  return (
    <PWAInstallProvider>
      <InstallInner />
    </PWAInstallProvider>
  );
}
