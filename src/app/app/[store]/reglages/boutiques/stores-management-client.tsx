"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  Trash2,
  ShieldAlert,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  X,
  Search,
  Store as StoreIcon,
  Eye,
  Pencil,
  Globe2,
} from "lucide-react";
import { Store, UserRole, USER_ROLE_LABELS } from "@/server/data/types";
import { useApp } from "@/components/layout/app-shell";
import { CountryFlag } from "@/components/ui/country-flag";
import { CreateStoreModal } from "@/components/app/create-store-modal";
import { EditStoreDrawer } from "@/components/app/edit-store-drawer";
import { canEditStore, canDeleteStore } from "@/config/permissions";
import { cn } from "@/lib/utils";

interface StoresManagementClientProps {
  storeSlug: string;
}

export interface StoreItem extends Store {
  status: "active" | "archived" | "pending_deletion";
  deletionDate?: string;
  orderCount?: number;
  productCount?: number;
  todayOrders?: number;
  deliveredOrders?: number;
  deliveredRevenue?: number;
  description?: string;
  contactEmail?: string;
  logo?: string;
  version?: number;
}

export function StoresManagementClient({ storeSlug }: StoresManagementClientProps) {
  const router = useRouter();
  const { activeStore, setActiveStore, activeRole, stores, openCreateStoreModal } = useApp();

  // Plafond technique réglable par variable d'environnement (Prompt 19)
  const maxShopsLimit = parseInt(process.env.NEXT_PUBLIC_MAX_SHOPS_LIMIT || "20", 10);


  // Liste des boutiques synchronisée avec le magasin serveur
  const [storeList, setStoreList] = useState<StoreItem[]>(() => {
    return stores.map((s) => ({
      ...s,
      status: "active",
      orderCount: 0,
      productCount: 0,
      todayOrders: 0,
      deliveredOrders: 0,
      deliveredRevenue: 0,
      description: "",
      contactEmail: "",
      version: 1,
    }));
  });

  // Hydratation depuis l'API serveur
  useEffect(() => {
    fetch("/api/stores")
      .then((res) => res.json())
      .then((data) => {
        if (data.stores && Array.isArray(data.stores) && data.stores.length > 0) {
          setStoreList(data.stores);
        }
      })
      .catch(() => { });
  }, []);

  const [searchQuery, setSearchQuery] = useState("");
  

  // Panneau latéral d'édition (Prompt 05-M)
  const [editingStore, setEditingStore] = useState<StoreItem | null>(null);

  // Modales
  const [deleteTarget, setDeleteTarget] = useState<StoreItem | null>(null);
  const [deleteConfirmName, setDeleteConfirmName] = useState("");
  const [deleteError, setDeleteError] = useState("");

  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const showNotification = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  // VÉRIFICATION DES RÔLES : closer et rider sont interdits (403)
  const isAuthorized = activeRole === "owner" || activeRole === "admin";

  if (!isAuthorized) {
    return (
      <div className="max-w-2xl mx-auto py-12 px-4 text-center">
        <div className="p-8 rounded-3xl bg-white border border-rose-200 shadow-sm space-y-4">
          <div className="h-14 w-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <div>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-rose-100 text-rose-700">
              403 · Accès Refusé
            </span>
            <h1 className="text-xl font-black text-[#111111] mt-2">
              Gestion des boutiques non autorisée
            </h1>
            <p className="text-sm text-[#666660] mt-1 max-w-md mx-auto">
              Votre rôle actuel (<strong>{USER_ROLE_LABELS[activeRole]}</strong>) ne vous permet pas de consulter ni de modifier la structure des boutiques de l'organisation.
            </p>
          </div>
          <div className="pt-2">
            <Link
              href={`/app/${storeSlug}`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B0B0F] text-[#FAF8F5] text-xs font-bold hover:bg-[#162B1C] transition-colors"
            >
              <span>Retour au tableau de bord</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Filtrage
  const filteredStores = storeList.filter((s) => {
    const matchesSearch =
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.countryName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.slug.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSearch;
  });

  // Action : Mise à jour depuis le Drawer
  const handleStoreUpdated = (updatedStore: StoreItem) => {
    setStoreList((prev) =>
      prev.map((s) => (s.id === updatedStore.id ? { ...s, ...updatedStore } : s))
    );
    if (activeStore.id === updatedStore.id) {
      setActiveStore({ ...activeStore, ...updatedStore });
    }
    showNotification(`Boutique "${updatedStore.name}" mise à jour avec succès.`);
  };

  // Action : Supprimer définitivement (propriétaire uniquement, confirmation du nom exact)
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (!canDeleteStore(activeRole)) {
      setDeleteError("Action réservée au propriétaire de l'organisation.");
      return;
    }
    if (deleteConfirmName.trim() !== deleteTarget.name.trim()) {
      setDeleteError("Le nom saisi ne correspond pas exactement au nom de la boutique.");
      return;
    }
    try {
      const res = await fetch(`/api/stores/${deleteTarget.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmName: deleteConfirmName.trim() }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setDeleteError(errData.error || "Impossible de supprimer la boutique.");
        return;
      }
      setStoreList((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      showNotification(`Boutique "${deleteTarget.name}" supprimée définitivement.`);
      setDeleteTarget(null);
      setDeleteConfirmName("");
      setDeleteError("");
    } catch {
      setDeleteError("Erreur lors de la communication avec le serveur.");
    }
  };

  const activeCount = storeList.filter((s) => s.status === "active").length;

  return (
    <div className="space-y-6">
      {/* Toast de notification de succès */}
      {successMessage && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-[#0B0B0F] text-[#FAF8F5] text-xs font-bold shadow-2xl animate-in fade-in slide-in-from-bottom-3 duration-200 border border-white/10"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* En-tête de page standardisé */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <nav aria-label="Fil d'Ariane" className="flex items-center gap-1.5 text-xs text-[#666660] font-medium mb-1">
            <Link href={`/app/${storeSlug}/reglages`} className="hover:text-[#111111] transition-colors">
              Réglages
            </Link>
            <span>›</span>
            <span className="text-[#111111] font-bold">Boutiques</span>
          </nav>
          <h1 className="text-xl sm:text-2xl font-black text-[#111111] tracking-tight">
            Gérer mes boutiques
          </h1>
          <p className="text-xs sm:text-sm text-[#666660] mt-0.5">
            Vos boutiques COD : modifiez-les, basculez de l'une à l'autre ou supprimez celles dont vous n'avez plus besoin.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {storeList.length >= maxShopsLimit ? (
            <div className="text-right">
              <span className="text-[11px] font-bold text-amber-800 bg-amber-100 border border-amber-300 px-3 py-1.5 rounded-xl">
                Plafond atteint ({maxShopsLimit} boutiques)
              </span>
            </div>
          ) : (
            <button
              type="button"
              id="btn-create-store-management"
              onClick={openCreateStoreModal}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-bold shadow-xs transition-all cursor-pointer shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>+ Créer une boutique</span>
            </button>
          )}
        </div>
      </div>

      {/* Cartes de synthèse */}
      <div className="grid grid-cols-3 gap-3">
        <div className="p-3.5 rounded-2xl bg-white border border-black/[0.08] shadow-2xs">
          <p className="text-xs font-bold text-[#666660]">Total Boutiques</p>
          <p className="text-2xl font-black text-[#111111] mt-1">{storeList.length}</p>
        </div>
        <div className="p-3.5 rounded-2xl bg-white border border-black/[0.08] shadow-2xs">
          <p className="text-xs font-bold text-[#666660]">Actives</p>
          <p className="text-2xl font-black text-emerald-600 mt-1">{activeCount}</p>
        </div>
        <div className="p-3.5 rounded-2xl bg-white border border-black/[0.08] shadow-2xs">
          <p className="text-xs font-bold text-[#666660]">Pays Desservis</p>
          <div className="flex items-center gap-1.5 mt-1.5">
            {Array.from(new Set(storeList.map((s) => s.country))).map((c) => (
              <CountryFlag key={c} code={c} width={24} height={16} />
            ))}
          </div>
        </div>
      </div>

      {/* Barre de recherche et filtres */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 rounded-2xl bg-white border border-black/[0.08] shadow-2xs">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#888880]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher par nom, pays ou identifiant..."
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-black/[0.08] bg-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-black/15 transition-all placeholder:text-[#888880]"
          />
        </div>

      </div>

      <div className="space-y-3">
          {filteredStores.map((store) => {
            const isCurrentActive = store.id === activeStore.id;
            const canEdit = canEditStore(activeRole);
            const canDelete = canDeleteStore(activeRole);

            return (
              <div
                key={store.id}
                className={cn(
                  "p-4 rounded-2xl border bg-white transition-all shadow-2xs",
                  isCurrentActive
                    ? "border-[#111111] ring-1 ring-[#111111]/15"
                    : "border-black/[0.08] hover:border-black/20"
                )}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Informations de base */}
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className="h-11 w-11 rounded-xl bg-[#FAF8F5] border border-black/[0.08] flex items-center justify-center shrink-0">
                      <CountryFlag code={store.country} width={28} height={18} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Clic sur le nom de la boutique ouvre le tiroir Modifier (Prompt 05-M) */}
                        {canEdit ? (
                          <button
                            type="button"
                            id={`link-edit-store-${store.slug}`}
                            onClick={() => setEditingStore(store)}
                            className="text-sm font-black text-[#111111] hover:underline text-left cursor-pointer truncate"
                            title="Cliquer pour modifier cette boutique"
                          >
                            {store.name}
                          </button>
                        ) : (
                          <h2 className="text-sm font-black text-[#111111] truncate">{store.name}</h2>
                        )}

                        {isCurrentActive && (
                          <span className="px-2 py-0.5 rounded-full text-xs font-black bg-[#0B0B0F] text-[#FAF8F5]">
                            Boutique Active
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-[#666660]">
                        <span className="font-semibold text-[#111111]">
                          {store.countryName} · {store.currency}
                        </span>
                        <span>·</span>
                        <span className="font-mono text-[11px] text-[#888880]">/boutique/{store.slug}</span>
                        <span>·</span>
                        <span>WhatsApp : {store.whatsappNumber}</span>
                        <span>·</span>
                        <span>{store.productCount ?? 0} produits</span>
                        <span>·</span>
                        <span>{store.orderCount ?? 0} commandes</span>
                      </div>
                    </div>
                  </div>

                  {/* ======================================================== */}
                  {/* ACTIONS CONTEXTUELLES DE LA CARTE DE BOUTIQUE            */}
                  {/* ORDRE FINAL STRICT (Prompt 05-M) :                       */}
                  {/* 1. Basculer ici                                          */}
                  {/* 2. Aperçu (œil)                                          */}
                  {/* 3. Modifier                                              */}
                  {/* 4. Dupliquer                                             */}
                  {/* 5. Archiver                                              */}
                  {/* 6. Supprimer                                             */}
                  {/* ======================================================== */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-black/[0.06]">
                    {/* 1. Basculer ici (si non active) */}
                    {!isCurrentActive && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveStore(store);
                          router.push(`/app/${store.slug}`);
                        }}
                        className="px-3 py-1.5 rounded-xl border border-black/[0.1] bg-[#FAF8F5] hover:bg-black/[0.05] text-xs font-bold text-[#111111] transition-colors cursor-pointer"
                      >
                        Basculer ici
                      </button>
                    )}

                    {/* 2. Aperçu (œil) */}
                    <a
                      id={`btn-store-preview-${store.slug}`}
                      href={`/boutique/${store.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={store.status === "active" ? "Voir la boutique" : "Aperçu de la boutique (non publiée)"}
                      aria-label={`Voir la boutique ${store.name} (s'ouvre dans un nouvel onglet)`}
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl border border-black/[0.08] hover:border-black/20 text-[#666660] hover:text-[#111111] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/20"
                    >
                      <Eye className="h-4 w-4" />
                    </a>

                    {/* 2b. Domaines & DNS (Prompt 19) */}
                    <Link
                      href={`/app/${store.slug}/reglages/domaines`}
                      title="Gérer les domaines et DNS"
                      className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl border border-black/[0.08] hover:border-black/20 text-[#666660] hover:text-[#111111] transition-colors"
                    >
                      <Globe2 className="h-4 w-4" />
                    </Link>

                    {/* 3. Modifier (icône crayon + texte) - Réservé aux rôles autorisés */}
                    {canEdit && (
                      <button
                        type="button"
                        id={`btn-edit-store-${store.slug}`}
                        onClick={() => setEditingStore(store)}
                        title="Modifier les paramètres de la boutique"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-black/[0.08] hover:border-black/20 text-xs font-semibold text-[#111111] hover:bg-black/[0.03] transition-colors cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5 text-[#666660]" />
                        <span>Modifier</span>
                      </button>
                    )}

                    {/* Supprimer : propriétaire uniquement */}
                    {canDelete && (
                      <button
                        type="button"
                        id={`btn-delete-store-${store.slug}`}
                        onClick={() => {
                          setDeleteTarget(store);
                          setDeleteConfirmName("");
                          setDeleteError("");
                        }}
                        title="Supprimer la boutique (action propriétaire)"
                        className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {filteredStores.length === 0 && (
            <div className="p-8 text-center rounded-2xl bg-white border border-black/[0.08] text-xs text-[#666660]">
              Aucune boutique ne correspond à votre recherche.
            </div>
          )}
      </div>

      {/* ======================================================== */}
      {/* TIROIR LATÉRAL DE MODIFICATION (DRAWER PROMPT 05-M)     */}
      {/* ======================================================== */}
      <EditStoreDrawer
        isOpen={!!editingStore}
        store={editingStore}
        userRole={activeRole}
        onClose={() => setEditingStore(null)}
        onStoreUpdated={handleStoreUpdated}
      />

      {/* ======================================================== */}
      {/* MODALE DE SUPPRESSION DE HAUTE SÉCURITÉ                   */}
      {/* ======================================================== */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Suppression sécurisée de boutique"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200"
        >
          <div className="relative w-full max-w-lg rounded-3xl bg-[#FAF8F5] border border-rose-300 p-6 shadow-2xl text-[#111111] space-y-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-10 w-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
                  <ShieldAlert className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-black tracking-tight text-rose-900">
                    Suppression sécurisée de boutique
                  </h3>
                  <p className="text-xs text-rose-700">
                    Suppression définitive, sans retour possible
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="p-1 rounded-lg text-[#888880] hover:text-[#111111]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-950">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-rose-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">Cette action est irréversible.</p>
                  <p className="text-[11px] text-rose-800 mt-1 leading-relaxed">
                    La boutique, ses {deleteTarget.productCount ?? 0} produits, ses {deleteTarget.orderCount ?? 0} commandes, son équipe et ses réglages seront supprimés immédiatement.
                  </p>
                </div>
              </div>
            </div>

            {deleteError && (
              <div className="p-2.5 rounded-xl bg-rose-100 border border-rose-300 text-[11px] font-bold text-rose-800">
                {deleteError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#111111] mb-1">
                  Saisissez exactement le nom de la boutique pour confirmer :{" "}
                  <span className="font-mono text-rose-700 select-all font-black">{deleteTarget.name}</span>
                </label>
                <input
                  type="text"
                  id="input-delete-store-confirm-name"
                  value={deleteConfirmName}
                  onChange={(e) => {
                    setDeleteConfirmName(e.target.value);
                    setDeleteError("");
                  }}
                  placeholder={deleteTarget.name}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-black/[0.1] bg-white text-[#111111] focus:outline-none focus:ring-2 focus:ring-rose-500 font-mono"
                />
              </div>

            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-black/[0.08]">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-[#666660] hover:text-[#111111] hover:bg-black/[0.04]"
              >
                Annuler
              </button>
              <button
                type="button"
                id="btn-confirm-delete-store"
                onClick={handleConfirmDelete}
                disabled={deleteConfirmName !== deleteTarget.name}
                className={cn(
                  "px-4 py-2 rounded-xl text-xs font-bold text-white transition-all shadow-xs",
                  deleteConfirmName === deleteTarget.name
                    ? "bg-rose-600 hover:bg-rose-700 cursor-pointer"
                    : "bg-rose-300 cursor-not-allowed opacity-60"
                )}
              >
                Confirmer la suppression
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
