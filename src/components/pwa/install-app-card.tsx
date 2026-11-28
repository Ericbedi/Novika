"use client";

import React from "react";
import { Download, CheckCircle2 } from "lucide-react";
import { PWAInstallProvider, usePWAInstall } from "@/lib/pwa-install-context";

function InstallInner() {
  const { isInstalled, promptInstall } = usePWAInstall();

  if (isInstalled) {
    return (
      <p className="flex items-center justify-center gap-2 text-[11px] text-[#777770]">
        <CheckCircle2 className="h-3.5 w-3.5" /> Application installée sur cet appareil
      </p>
    );
  }

  return (
    <div className="rounded-2xl border border-black/[0.06] bg-[#FAF8F5] p-3 text-center space-y-2">
      <p className="text-[11px] text-[#777770]">
        Installez l'application sur votre téléphone ou votre ordinateur pour y accéder en un geste.
      </p>
      <button
        type="button"
        onClick={() => void promptInstall()}
        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1F3A26] px-4 py-2 text-xs font-bold text-white hover:opacity-90 transition-opacity"
      >
        <Download className="h-4 w-4" />
        Installer l'application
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
