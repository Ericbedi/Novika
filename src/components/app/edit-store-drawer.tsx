"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  X,
  Lock,
  AlertTriangle,
  Building2,
  Copy,
  ExternalLink,
  Paintbrush,
  ShieldAlert,
  Loader2,
  Globe2,
  Phone,
} from "lucide-react";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { UserRole } from "@/server/data/types";
import { canEditStore, canChangeStoreCountry } from "@/config/permissions";
import { ALL_54_AFRICAN_COUNTRIES, getCountryByCode } from "@/config/countries";
import { CountryFlag } from "@/components/ui/country-flag";
import { cn } from "@/lib/utils";

export interface EditStoreDrawerProps {
  isOpen: boolean;
  store: {
    id: string;
    name: string;
    slug: string;
    country: string;
    countryName: string;
    currency: string;
    fxRateXof?: number | null;
    flag?: string;
    whatsappNumber: string;
    contactEmail?: string;
    description?: string;
    logo?: string;
    status: "active" | "archived" | "pending_deletion";
    orderCount?: number;
    productCount?: number;
    deletionDate?: string;
    version?: number;
  } | null;
  userRole: UserRole;
  onClose: () => void;
  onStoreUpdated: (updatedStore: any) => void;
  onDuplicateRequest?: (store: any) => void;
  onRestoreRequest?: (store: any) => void;
}

export function EditStoreDrawer({
  isOpen,
  store,
  userRole,
  onClose,
  onStoreUpdated,
  onDuplicateRequest,
  onRestoreRequest,
}: EditStoreDrawerProps) {
  // État local des champs du formulaire
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [country, setCountry] = useState("TG");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [fxRate, setFxRate] = useState("");

  // Contrôles de validation et d'état
  const [whatsappError, setWhatsappError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [conflictError, setConflictError] = useState(false);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);

  // Synchronisation avec la boutique sélectionnée
  useEffect(() => {
    if (store) {
      setName(store.name || "");
      setDescription(store.description || "");
      setCountry(store.country || "TG");
      setWhatsappNumber(store.whatsappNumber || "");
      setFxRate(store.fxRateXof ? String(store.fxRateXof) : "");
      setWhatsappError("");
      setErrorMessage(null);
      setConflictError(false);
      setShowUnsavedModal(false);
    }
  }, [store]);

  // Détection de modifications non enregistrées (dirty check)
  const isDirty = Boolean(
    store &&
      (name !== (store.name || "") ||
        description !== (store.description || "") ||
        country !== (store.country || "TG") ||
        whatsappNumber !== (store.whatsappNumber || "") ||
        fxRate !== (store.fxRateXof ? String(store.fxRateXof) : ""))
  );


  // Validation du numéro WhatsApp avec libphonenumber-js
  const validatePhone = (phoneStr: string) => {
    const trimmed = phoneStr.trim();
    if (!trimmed) {
      setWhatsappError("Le numéro WhatsApp est obligatoire.");
      return false;
    }

    // Préfixe + automatique si oublié
    const formattedInput = trimmed.startsWith("+") ? trimmed : `+${trimmed}`;
    const parsed = parsePhoneNumberFromString(formattedInput);

    if (!parsed || !parsed.isValid()) {
      setWhatsappError("Numéro WhatsApp invalide. Utilisez le format international (ex: +22890123456).");
      return false;
    }

    setWhatsappError("");
    return true;
  };

  const handlePhoneChange = (val: string) => {
    setWhatsappNumber(val);
    if (val.length >= 8) {
      validatePhone(val);
    } else {
      setWhatsappError("");
    }
  };


  // Fermeture sécurisée (avec avertissement en cas de modifications non enregistrées)
  const handleAttemptClose = () => {
    if (isDirty) {
      setShowUnsavedModal(true);
    } else {
      onClose();
    }
  };

  // Soumission du formulaire
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store) return;

    // Validation préalable
    if (!name.trim() || name.trim().length < 2) {
      setErrorMessage("Le nom de la boutique doit comporter au moins 2 caractères.");
      return;
    }

    if (!validatePhone(whatsappNumber)) {
      setErrorMessage("Veuillez renseigner un numéro WhatsApp valide.");
      return;
    }


    setIsSubmitting(true);
    setErrorMessage(null);
    setConflictError(false);

    try {
      const payload = {
        clientVersion: store.version ?? 1,
        name: name.trim(),
        description: description.trim(),
        whatsappNumber: whatsappNumber.trim().startsWith("+") ? whatsappNumber.trim() : `+${whatsappNumber.trim()}`,
        country: country !== store.country ? country : undefined,
        fxRateXof: !["XOF", "XAF"].includes(store.currency) ? (Number(fxRate.replace(",", ".")) || null) : undefined,
      };

      const res = await fetch(`/api/stores/${store.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        if (res.status === 409) {
          setConflictError(true);
          setErrorMessage("Cette boutique a été modifiée par quelqu'un d'autre, rechargez.");
        } else {
          setErrorMessage(data.error || "Une erreur est survenue lors de la mise à jour.");
        }
        setIsSubmitting(false);
        return;
      }

      onStoreUpdated(data.store);
      onClose();
    } catch {
      setErrorMessage("Erreur réseau. Impossible d'enregistrer les modifications.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen || !store) return null;

  const isArchived = store.status === "archived";
  const isPendingDelete = store.status === "pending_deletion";
  const orderCount = store.orderCount ?? 0;
  const isCountryLocked = orderCount > 0;
    const isReadOnly = isArchived || isPendingDelete;

  const selectedCountryObj = getCountryByCode(country) || {
    code: country,
    name: store.countryName || country,
    currency: store.currency || "XOF",
    dialCode: "+228",
  };

  return (
    <>
      {/* Arrière-plan sombre avec effet de flou */}
      <div
        className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs transition-opacity duration-200"
        onClick={handleAttemptClose}
        aria-hidden="true"
      />

      {/* Panneau latéral (Drawer) : Plein écran sur mobile, tiroir latéral sur bureau */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-edit-store-title"
        className={cn(
          "fixed inset-y-0 right-0 z-50 w-full sm:max-w-xl md:max-w-2xl bg-white shadow-2xl border-l border-black/[0.08] flex flex-col overflow-x-hidden transform transition-transform duration-300 ease-in-out",
          "animate-in slide-in-from-right"
        )}
      >
        {/* ======================================================== */}
        {/* EN-TÊTE DU DRAWER */}
        {/* ======================================================== */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-black/[0.08] bg-[#FAF8F5] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-white border border-black/[0.08] flex items-center justify-center shrink-0 shadow-2xs">
              <CountryFlag code={country} width={26} height={18} />
            </div>
            <div className="min-w-0">
              <h2 id="drawer-edit-store-title" className="text-base font-black text-[#111111] truncate tracking-tight">
                {isReadOnly ? "Détails de la boutique" : "Modifier la boutique"}
              </h2>
              <div className="flex items-center gap-2 text-xs text-[#666660]">
                <span className="font-semibold text-[#111111] truncate">{store.name}</span>
                <span>·</span>
                <span className="font-mono text-[11px]">/boutique/{store.slug}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAttemptClose}
            aria-label="Fermer le panneau"
            className="p-2 rounded-xl text-[#666660] hover:text-[#111111] hover:bg-black/[0.05] transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* ======================================================== */}
        {/* BANNIÈRES D'ÉTAT PARTICULIER */}
        {/* ======================================================== */}
        {isArchived && (
          <div className="px-6 py-3 bg-amber-50 border-b border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
              <span className="truncate">
                Cette boutique est <strong>archivée</strong> (lecture seule). Elle ne reçoit plus de commandes COD.
              </span>
            </div>
            {onRestoreRequest && (
              <button
                type="button"
                onClick={() => onRestoreRequest(store)}
                className="px-3 py-1 bg-amber-700 hover:bg-amber-800 text-white rounded-lg font-bold text-xs shrink-0 cursor-pointer shadow-2xs"
              >
                Restaurer
              </button>
            )}
          </div>
        )}

        {isPendingDelete && (
          <div className="px-6 py-3 bg-rose-50 border-b border-rose-200 text-rose-900 text-xs flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldAlert className="h-4 w-4 text-rose-700 shrink-0" />
              <span className="truncate">
                Suppression définitive programmée le <strong>{store.deletionDate}</strong>.
              </span>
            </div>
          </div>
        )}

        {/* Message d'erreur global / Conflit de version */}
        {errorMessage && (
          <div className="px-6 py-3 bg-rose-50 border-b border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            {conflictError && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-2.5 py-1 bg-rose-800 text-white rounded-lg text-xs font-bold hover:bg-rose-900 cursor-pointer"
              >
                Recharger
              </button>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* FORMULAIRE DÉROULANT DU DRAWER */}
        {/* ======================================================== */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* SECTION 1 : INFORMATIONS GÉNÉRALES */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-black/[0.06] pb-2">
              <Building2 className="h-4 w-4 text-[#C2410C]" />
              <h3 className="text-xs font-bold text-[#111111]">
                1. Informations Générales
              </h3>
            </div>

            {/* Nom de la boutique */}
            <div>
              <label className="block text-xs font-bold text-[#111111] mb-1">
                Nom de la boutique <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                disabled={isReadOnly}
                onChange={(e) => setName(e.target.value)}
                maxLength={60}
                required
                placeholder="Ex : Ma Boutique"
                className="w-full px-3 py-2 text-xs rounded-xl border border-black/[0.1] bg-[#FAF8F5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-black/15 transition-all font-bold text-[#111111] disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>

            {/* Description courte */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-[#111111]">
                  Description courte
                </label>
                <span className="text-[10px] text-[#888880]">
                  {description.length} / 250
                </span>
              </div>
              <textarea
                value={description}
                disabled={isReadOnly}
                onChange={(e) => setDescription(e.target.value.slice(0, 250))}
                rows={2}
                placeholder="Décrivez votre boutique en quelques mots pour vos clients et les moteurs de recherche..."
                className="w-full px-3 py-2 text-xs rounded-xl border border-black/[0.1] bg-[#FAF8F5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-black/15 transition-all text-[#111111] resize-none disabled:opacity-60 disabled:cursor-not-allowed"
              />
            </div>
          </div>

          {/* SECTION 3 : CONTACT (WHATSAPP & EMAIL) */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-black/[0.06] pb-2">
              <Phone className="h-4 w-4 text-[#C2410C]" />
              <h3 className="text-xs font-bold text-[#111111]">
                2. Contact et Commandes COD
              </h3>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#111111] mb-1">
                Numéro WhatsApp de la boutique <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  type="tel"
                  value={whatsappNumber}
                  disabled={isReadOnly}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                  placeholder="+22890123456"
                  required
                  className="w-full px-3 py-2 text-xs rounded-xl border border-black/[0.1] bg-[#FAF8F5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-black/15 transition-all font-mono font-bold text-[#111111] disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>
              {whatsappError ? (
                <p className="text-[11px] font-semibold text-rose-600 mt-1 flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  <span>{whatsappError}</span>
                </p>
              ) : (
                <p className="text-[11px] text-[#888880] mt-1">
                  Numéro officiel recevant les confirmations de commande COD et les relances clients.
                </p>
              )}
            </div>

            {store && !(["XOF", "XAF"] as string[]).includes(store.currency) && (
              <div>
                <label className="block text-xs font-bold text-[#111111] mb-1">
                  Taux de change vers le FCFA <span className="text-[#888880] font-normal">(1 {store.currency} = ? FCFA)</span>
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={fxRate}
                  disabled={isReadOnly}
                  onChange={(e) => setFxRate(e.target.value)}
                  placeholder="Ex : 0.071"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-black/[0.1] bg-[#FAF8F5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-black/15 transition-all font-mono font-bold text-[#111111] disabled:opacity-60 disabled:cursor-not-allowed"
                />
                <p className="text-[11px] text-[#888880] mt-1">
                  Utilisé pour convertir les prix quand tu copies un produit vers une autre boutique. Mets-le à jour à la main.
                </p>
              </div>
            )}
          </div>

          {/* SECTION 4 : PAYS ET DEVISE (RÈGLES STRICTES D'INTÉGRITÉ) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-black/[0.06] pb-2">
              <div className="flex items-center gap-2">
                <CountryFlag code={country} width={20} height={14} />
                <h3 className="text-xs font-bold text-[#111111]">
                  3. Pays d'Opération et Devise
                </h3>
              </div>
              {isCountryLocked && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                  <Lock className="h-3 w-3" />
                  <span>Verrouillé ({orderCount} commandes)</span>
                </span>
              )}
            </div>

            {isCountryLocked ? (
              <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <div className="h-8 w-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                    <Lock className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-black text-amber-950">
                      {store.countryName} · Devise officielle : {store.currency}
                    </p>
                    <p className="text-[11px] text-amber-900 mt-0.5 leading-relaxed">
                      Cette boutique compte déjà <strong>{orderCount} commandes</strong> enregistrées. Le pays et la devise sont strictement non modifiables afin de préserver l'intégrité comptable et fiscale.
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-amber-200/60 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-amber-950">
                    Pour vendre dans un autre pays :
                  </span>
                  {onDuplicateRequest && (
                    <button
                      type="button"
                      onClick={() => onDuplicateRequest(store)}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white border border-amber-300 text-amber-900 text-xs font-bold hover:bg-amber-100 transition-colors cursor-pointer shadow-2xs"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>Dupliquer la boutique</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-[#111111]">
                  Pays d'opération (Boutique sans commande)
                </label>
                <select
                  value={country}
                  disabled={isReadOnly}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-black/[0.1] bg-[#FAF8F5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-black/15 font-bold text-[#111111] transition-all disabled:opacity-60"
                >
                  {ALL_54_AFRICAN_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} ({c.currency})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-emerald-700 font-medium">
                  Cette boutique n'a pas encore de commande : vous pouvez ajuster le pays et la devise librement.
                </p>
              </div>
            )}
          </div>

          {/* SECTION 6 : LIEN VITRINE & THÈME */}
          <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-black/[0.08] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-white border border-black/[0.08] flex items-center justify-center text-[#C2410C] shrink-0">
                <Paintbrush className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-xs font-black text-[#111111]">
                  Vitrine en ligne & Thème
                </h4>
                <p className="text-[11px] text-[#666660]">
                  Personnalisez la palette, les polices, bannières et sections de cette boutique.
                </p>
              </div>
            </div>

            <Link
              href={`/app/${store.slug}/reglages/theme`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-black/[0.1] hover:border-black/30 text-xs font-bold text-[#111111] hover:bg-black/[0.02] transition-colors shrink-0 shadow-2xs"
            >
              <span>Personnaliser</span>
              <ExternalLink className="h-3.5 w-3.5 text-[#666660]" />
            </Link>
          </div>
        </form>

        {/* ======================================================== */}
        {/* PIED DE PAGE ET ACTIONS DU DRAWER */}
        {/* ======================================================== */}
        <div className="px-6 py-4 border-t border-black/[0.08] bg-[#FAF8F5] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={handleAttemptClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-[#666660] hover:text-[#111111] hover:bg-black/[0.04] transition-colors cursor-pointer"
          >
            Annuler
          </button>

          <div className="flex items-center gap-2">
            {isArchived ? (
              onRestoreRequest && (
                <button
                  type="button"
                  onClick={() => onRestoreRequest(store)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-[#0B0B0F] text-white hover:bg-[#162B1C] transition-colors cursor-pointer shadow-xs"
                >
                  Restaurer cette boutique
                </button>
              )
            ) : (
              <button
                type="button"
                id="btn-save-store-edits"
                onClick={handleSubmit}
                disabled={!isDirty || isSubmitting || !!whatsappError}
                className={cn(
                  "px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-2 cursor-pointer",
                  !isDirty || isSubmitting || !!whatsappError
                    ? "bg-black/20 text-white/70 cursor-not-allowed"
                    : "bg-[#0B0B0F] text-[#FAF8F5] hover:bg-[#162B1C]"
                )}
              >
                {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Enregistrer les modifications</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ======================================================== */}
      {/* MODALE D'AVERTISSEMENT : MODIFICATIONS NON ENREGISTRÉES */}
      {/* ======================================================== */}
      {showUnsavedModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
        >
          <div className="relative w-full max-w-sm rounded-3xl bg-[#FAF8F5] border border-black/10 p-5 shadow-2xl text-[#111111] space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-black tracking-tight">Modifications non enregistrées</h4>
                <p className="text-xs text-[#666660]">Voulez-vous vraiment quitter ?</p>
              </div>
            </div>

            <p className="text-xs text-[#666660] leading-relaxed">
              Vous avez des modifications en cours pour la boutique <strong>{store.name}</strong>. Si vous fermez le panneau maintenant, vos changements seront perdus.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-black/[0.08]">
              <button
                type="button"
                onClick={() => setShowUnsavedModal(false)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold text-[#666660] hover:text-[#111111] hover:bg-black/[0.04] cursor-pointer"
              >
                Continuer l'édition
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUnsavedModal(false);
                  onClose();
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer shadow-2xs"
              >
                Abandonner les modifications
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
