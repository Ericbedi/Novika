"use client";

import { isStatusAllowedForRole, isStatusLockedForRole } from "@/config/order-status-rights";
import React, { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Edit2,
  FileText,
  MapPin,
  MessageCircle,
  Phone,
  Radio,
  Share2,
  Trash2,
  Truck,
  User,
  Users,
  AlertTriangle,
  X,
  ShieldCheck,
  Copy,
  ExternalLink,
  Navigation,
} from "lucide-react";
import { OrderProductBrief } from "@/components/app/order-product-brief";
import { Order, OrderStatus, ORDER_STATUSES, ORDER_STATUS_LABELS, StatusHistoryEntry } from "@/server/data/types";
import { StatusBadge } from "@/components/app/status-badge";
import { Money } from "@/components/app/money";
import { CountryChip, CountryFlagSvg, InitialsAvatar, ProductThumb } from "@/components/app/bits";
import { PhoneActions } from "@/components/app/phone-actions";
import { reviewRequestMessage } from "@/lib/review-links";
import { ScrollReveal } from "@/components/ui/scroll-reveal";
import { useApp } from "@/components/layout/app-shell";
import { cn } from "@/lib/utils";
import { useShopBrand } from "@/lib/use-shop-brand";
import { orderWaVars, renderWaTemplate, resolveWaTemplates, templateKeyForStatus } from "@/lib/wa-templates";
import { generatePendingStockWhatsAppUrl } from "@/lib/stock-settings-store";
import { notificationSound } from "@/lib/notification-sound";
import { assignOrderCloser, assignOrderRider, persistOrderStatus, type CloserRow, type RiderRow } from "@/lib/orders-api";

interface OrderDetailClientProps {
  storeSlug: string;
  orderNumber: string;
  initialOrder: Order;
}

export function OrderDetailClient({ storeSlug, orderNumber, initialOrder: providedOrder }: OrderDetailClientProps) {
  const shopBrand = useShopBrand(storeSlug);
  const shopName = shopBrand.name || "notre boutique";
  const router = useRouter();
  const { activeRole } = useApp();

  const [order, setOrder] = useState<Order>(providedOrder);
  const [internalNotes, setInternalNotes] = useState(order.notes || "");
  const [noteBusy, setNoteBusy] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const isDirection = activeRole !== "closer" && activeRole !== "rider" && activeRole !== "agency";

  const formatWhen = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
  };

  // Historique : la réception de la commande, puis les événements réellement enregistrés en base
  const [history, setHistory] = useState<StatusHistoryEntry[]>([
    { status: "pending", changedAt: formatWhen(order.createdAt), changedBy: "", reason: "Commande reçue depuis la boutique" },
  ]);
  useEffect(() => {
    if (activeRole !== "owner" && activeRole !== "admin" && activeRole !== "manager") return;
    let alive = true;
    fetch(`/api/orders/detail?store=${encodeURIComponent(storeSlug)}&number=${encodeURIComponent(orderNumber)}`)
      .then((r) => r.json())
      .then((d) => {
        if (!alive || !d?.success || !Array.isArray(d.events)) return;
        const rows: StatusHistoryEntry[] = d.events.map((e: { status: string; note?: string | null; at: string }) => {
          const parts = (e.note || "").split(" — ");
          const hasActor = parts.length > 1;
          return {
            status: e.status as OrderStatus,
            changedAt: formatWhen(e.at),
            changedBy: hasActor ? parts[0] : "",
            reason: hasActor ? parts.slice(1).join(" — ") : e.note || undefined,
          };
        });
        setHistory([...rows, { status: "pending", changedAt: formatWhen(order.createdAt), changedBy: "", reason: "Commande reçue depuis la boutique" }]);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeSlug, orderNumber, activeRole]);

  // Modales d'état
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [selectedNewStatus, setSelectedNewStatus] = useState<OrderStatus>(order.status);
  const [statusReason, setStatusReason] = useState("");
  const [scheduledDateInput, setScheduledDateInput] = useState("");
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isTrackingModalOpen, setIsTrackingModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [failureReason, setFailureReason] = useState("Client absent au rendez-vous");

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Jeton de suivi : seulement celui de la commande elle-même (jamais un jeton de démonstration)
  const trackingToken: string | undefined = (order as { trackingToken?: string }).trackingToken || undefined;
  const trackingUrl = trackingToken
    ? `${typeof window !== "undefined" ? window.location.origin : ""}/suivi/${trackingToken}`
    : "";

  // Message WhatsApp : modèle de la boutique (Réglages > WhatsApp) choisi selon le statut de la commande
  const waTemplates = resolveWaTemplates(shopBrand.waTemplates);
  const interpolatedMessage = renderWaTemplate(
    waTemplates[templateKeyForStatus(order.status)],
    orderWaVars({ ...order, trackingToken }, typeof window !== "undefined" ? window.location.origin : "")
  );

  const handleCopyTrackingMessage = () => {
    navigator.clipboard.writeText(interpolatedMessage);
    showToast("Message de suivi WhatsApp copié dans le presse-papier !");
  };

  const handleSaveStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (activeRole === "closer" && selectedNewStatus === "delivered") {
      setFormError("Une closeuse ne peut pas marquer une commande Livrée. Seul le livreur ou l'administrateur le fait, une fois l'argent encaissé.");
      return;
    }
    if ((selectedNewStatus === "rejected" || selectedNewStatus === "cancelled") && !statusReason.trim()) {
      setFormError("Choisissez un motif pour une commande rejetée ou annulée.");
      return;
    }
    if ((selectedNewStatus === "scheduled" || selectedNewStatus === "postponed") && !scheduledDateInput.trim()) {
      setFormError("Indiquez la date et le créneau de la livraison.");
      return;
    }

    const changedByName =
      activeRole === "closer"
        ? "Closeuse en charge"
        : activeRole === "rider"
          ? "Livreur en tournée"
          : activeRole === "agency"
            ? "Agence de livraison"
            : "Administrateur";

    let reasonText = statusReason;
    if (selectedNewStatus === "delivered") {
      reasonText = "Espèces encaissées à la livraison";
    } else if (selectedNewStatus === "scheduled" || selectedNewStatus === "postponed") {
      reasonText = `Programmée pour : ${scheduledDateInput}`;
    }

    // Enregistrement en base : en cas d'échec, rien ne change à l'écran
    const persistErr = await persistOrderStatus(storeSlug, order.orderNumber, selectedNewStatus, reasonText || undefined);
    if (persistErr) {
      setFormError(persistErr);
      return;
    }

    setOrder((prev) => ({
      ...prev,
      status: selectedNewStatus,
      scheduledDate: selectedNewStatus === "scheduled" || selectedNewStatus === "postponed" ? scheduledDateInput : prev.scheduledDate,
      updatedAt: new Date().toISOString(),
    }));
    setHistory((prev) => [
      { status: selectedNewStatus, changedAt: formatWhen(new Date().toISOString()), changedBy: changedByName, reason: reasonText },
      ...prev,
    ]);
    setIsStatusModalOpen(false);
    showToast(`Statut mis à jour : ${ORDER_STATUS_LABELS[selectedNewStatus]}`);
  };

  const handleSaveNote = async () => {
    setNoteBusy(true);
    try {
      const res = await fetch("/api/orders/detail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ store: storeSlug, orderNumber: order.orderNumber, note: internalNotes }),
      });
      const data = await res.json().catch(() => ({}));
      showToast(res.ok && data?.success ? "Note enregistrée" : data?.error || "La note n'a pas pu être enregistrée.");
    } catch {
      showToast("Connexion impossible : la note n'a pas été enregistrée.");
    } finally {
      setNoteBusy(false);
    }
  };

  const handleDeleteOrder = async () => {
    setDeleteBusy(true);
    try {
      const res = await fetch(
        `/api/orders/detail?store=${encodeURIComponent(storeSlug)}&number=${encodeURIComponent(order.orderNumber)}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        setIsDeleteModalOpen(false);
        showToast(data?.error || "La commande n'a pas pu être supprimée.");
        return;
      }
      router.push(`/app/${storeSlug}/commandes`);
    } catch {
      setIsDeleteModalOpen(false);
      showToast("Connexion impossible : la commande n'a pas été supprimée.");
    } finally {
      setDeleteBusy(false);
    }
  };

  // Closeuses et livreurs réels de la boutique (direction : les deux ; closeuse : les livreurs seulement)
  const [teamClosers, setTeamClosers] = useState<CloserRow[]>([]);
  const [teamRiders, setTeamRiders] = useState<RiderRow[]>([]);
  useEffect(() => {
    if (activeRole === "rider" || activeRole === "agency") return;
    // La closeuse ne charge que la liste des livreurs (pour en affecter un à sa commande)
    if (activeRole !== "closer") {
      fetch(`/api/closers?store=${encodeURIComponent(storeSlug)}`).then((r) => r.json()).then((d) => d?.success && setTeamClosers(d.closers)).catch(() => {});
    }
    fetch(`/api/riders?store=${encodeURIComponent(storeSlug)}`).then((r) => r.json()).then((d) => d?.success && setTeamRiders(d.riders)).catch(() => {});
  }, [storeSlug, activeRole]);

  const handleAssignCloser = async (closerId: string, closerName: string) => {
    const err = await assignOrderCloser(storeSlug, order.orderNumber, closerId || null);
    if (err) return showToast(err);
    setOrder((prev) => ({ ...prev, assignedCloser: closerId ? { id: closerId, name: closerName } : undefined }));
    showToast(closerId ? `Closeuse assignée : ${closerName}` : "Closeuse retirée");
  };

  const handleAssignRider = async (riderId: string, riderName: string, riderPhone: string) => {
    const err = await assignOrderRider(storeSlug, order.orderNumber, riderId || null);
    if (err) return showToast(err);
    setOrder((prev) => ({ ...prev, assignedRider: riderId ? { id: riderId, name: riderName, phone: riderPhone } : undefined }));
    showToast(riderId ? `Livreur assigné : ${riderName}` : "Livreur retiré");
  };

  const mountedOnClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const openStatusModal = () => {
    setSelectedNewStatus(order.status);
    setStatusReason("");
    setScheduledDateInput("");
    setFormError(null);
    setIsStatusModalOpen(true);
  };

  return (
    <div className="space-y-6 pb-20 max-w-[1200px] mx-auto">
      {/* Toast Alert */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 rounded-2xl bg-[#0B0B0F] text-[#FAF8F5] px-4 py-2.5 text-xs font-semibold shadow-2xl flex items-center gap-2 animate-in fade-in">
          <Check className="h-4 w-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Barre supérieure : Bouton retour & Actions de commande */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href={`/app/${storeSlug}/commandes`}
            className="p-2 rounded-xl border border-black/[0.08] bg-[#FAF8F5] text-[#111111] hover:bg-white transition-colors shadow-2xs"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold text-[#111111]">
                Commande #{order.orderNumber}
              </h1>
              <StatusBadge status={order.status} size="md" />
            </div>
            <p className="text-xs text-[#666660] mt-0.5">
              Reçue le {order.createdAt} · Dernière modification : {order.updatedAt}
            </p>
          </div>
        </div>

        {/* Boutons d'action droite */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            id="order-send-tracking-btn"
            aria-label="Lien de suivi client"
            onClick={() => setIsTrackingModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/20 transition-colors shadow-2xs cursor-pointer"
          >
            <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
            <span>Lien de suivi client</span>
          </button>
          {isStatusLockedForRole(activeRole, order.status) ? (
            <span className="px-3.5 py-2 rounded-xl bg-black/[0.05] text-[#666660] text-xs font-bold">
              Statut définitif (livrée)
            </span>
          ) : (
          <button
            type="button"
            id="order-change-status-btn"
            onClick={openStatusModal}
            className="px-3.5 py-2 rounded-xl bg-[#0B0B0F] text-[#FAF8F5] text-xs font-bold hover:bg-[#162B1C] transition-colors shadow-2xs cursor-pointer"
          >
            Changer le statut
          </button>
          )}
          {(activeRole === "owner" || activeRole === "admin") && (
          <button
            type="button"
            onClick={() => setIsDeleteModalOpen(true)}
            className="p-2 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer"
            title="Supprimer la commande"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          )}
        </div>
      </div>

      {/* Bannière Commande en attente de stock (Prompt 16-b) */}
      {order.status === "pending_stock" && (
        <div className="p-4 rounded-2xl bg-amber-50 border-2 border-amber-300 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm animate-in fade-in">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <h3 className="text-xs font-bold text-amber-900">
                Commande en attente de stock prioritaire
              </h3>
              <p className="text-xs text-amber-800 leading-relaxed">
                Le stock disponible était insuffisant au moment de la confirmation. Vous pouvez contacter le client sur WhatsApp en 1 clic pour lui proposer une alternative ou maintenir sa commande prioritaire.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={generatePendingStockWhatsAppUrl({
                customerPhone: order.customerPhone,
                customerName: order.customerName,
                orderNumber: order.orderNumber,
                productName: order.items?.[0]?.productName || (order.items?.[0] as any)?.name || "votre produit",
                storeName: shopName,
              })}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="btn-whatsapp-pending-stock"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#25D366] hover:bg-[#20ba5a] text-white text-xs font-bold shadow-xs transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp client en 1 clic</span>
            </a>
            <Link
              href={`/app/${storeSlug}/produits/stock`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-black/[0.1] text-xs font-bold text-[#111111] hover:bg-[#FAF8F5]"
            >
              Alerte réappro
            </Link>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Colonne Gauche (8 cols) : Produits, Finances & Historique */}
        <div className="lg:col-span-8 space-y-6">
          {/* 0. Fiche du produit commandé : pour présenter le produit et ses avantages au client */}
          {activeRole !== "rider" && activeRole !== "courier" && order.items.length > 0 && (
            <OrderProductBrief storeSlug={storeSlug} items={order.items} />
          )}

          {/* 1. Lignes de commande & Total à encaisser */}
          <div className="rounded-[20px] border border-black/[0.08] bg-[#FAF8F5] p-5 shadow-2xs space-y-4">
            <h3 className="text-sm font-bold text-[#111111]">
              Articles commandés ({order.items.length})
            </h3>

            <div className="divide-y divide-black/[0.06]">
              {order.items.map((item) => (
                <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <ProductThumb src={item.image} alt={item.productName} size={48} />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#111111] truncate">{item.productName}</p>
                      {item.variant && (
                        <p className="text-xs text-[#666660]">Variante : {item.variant}</p>
                      )}
                      <p className="text-xs text-[#888880]">
                        Prix unitaire : <Money value={item.unitPrice} /> × {item.quantity}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-bold text-[#111111]">
                      <Money value={item.totalPrice} />
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Récapitulatif financier COD */}
            <div className="pt-3 border-t border-black/[0.08] space-y-2 text-xs">
              <div className="flex justify-between text-[#666660]">
                <span>Sous-total articles</span>
                <span className="font-semibold text-[#111111]"><Money value={order.subtotal} /></span>
              </div>
              <div className="flex justify-between text-[#666660]">
                <span>Frais de livraison facturés au client</span>
                <span className="font-semibold text-[#111111]"><Money value={order.shippingFee} /></span>
              </div>
              <div className="flex justify-between pt-2 border-t border-black/[0.06] text-sm font-bold text-[#111111]">
                <span>TOTAL À ENCAISSER (COD)</span>
                <span className="text-base text-[#111111]"><Money value={order.totalAmount} /></span>
              </div>
            </div>
          </div>

          {/* 2. Historique des statuts horodaté (Audit Trail) */}
          <div className="rounded-[20px] border border-black/[0.08] bg-[#FAF8F5] p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#111111] flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#666660]" />
                Historique des statuts horodaté
              </h3>
              <span className="text-xs text-[#666660]">{history.length} entrées</span>
            </div>

            <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-black/[0.08]">
              {history.map((entry, idx) => (
                <div key={idx} className="relative">
                  <div className="absolute -left-6 top-1 h-3 w-3 rounded-full border-2 border-[#FAF8F5] bg-[#0B0B0F]" />
                  <div className="bg-white border border-black/[0.06] rounded-xl p-3 shadow-2xs text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge status={entry.status} size="sm" />
                      <span className="text-xs text-[#888880] tabular-nums">{entry.changedAt}</span>
                    </div>
                    {entry.changedBy && <p className="font-semibold text-[#111111]">Par : {entry.changedBy}</p>}
                    {entry.reason && (
                      <p className="text-xs text-[#666660] italic">Motif / Note : « {entry.reason} »</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 3. Notes internes */}
          <div className="rounded-[20px] border border-black/[0.08] bg-[#FAF8F5] p-5 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#111111] flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#666660]" />
                Notes Internes de Closing
              </h3>
              <span className="text-xs text-[#888880]">Visible uniquement par l'équipe</span>
            </div>
            <textarea
              rows={3}
              value={internalNotes}
              readOnly={!isDirection}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder="Ajouter une consigne pour le livreur ou un retour de closing..."
              className="w-full p-3 text-xs rounded-xl border border-black/[0.08] bg-white text-[#111111] focus:outline-none focus:ring-2 focus:ring-black/[0.12]"
            />
            {isDirection && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveNote}
                disabled={noteBusy}
                className="px-3.5 py-1.5 rounded-xl bg-white border border-black/[0.08] text-xs font-bold text-[#111111] hover:bg-[#FAF8F5] transition-colors cursor-pointer shadow-2xs"
              >
                Enregistrer la note
              </button>
            </div>
            )}
          </div>
        </div>

        {/* Colonne Droite (4 cols) : Client, Assignation, UTM */}
        <div className="lg:col-span-4 space-y-6">
          {/* A. Fiche Client */}
          <div className="rounded-[20px] border border-black/[0.08] bg-[#FAF8F5] p-5 shadow-2xs space-y-4">
            <h3 className="text-sm font-bold text-[#111111] flex items-center gap-2">
              <User className="h-4 w-4 text-[#666660]" />
              Client & Contact
            </h3>

            <div className="flex items-center gap-3">
              <InitialsAvatar name={order.customerName} size="md" />
              <div>
                <p className="font-bold text-sm text-[#111111]">{order.customerName}</p>
                <p className="num text-sm text-[#55555F]">{order.customerPhone}</p>
              </div>
            </div>

            {/* Actions d'appel et WhatsApp direct */}
            <div className="pt-2 border-t border-black/[0.06]">
              <PhoneActions
                phoneE164={order.customerPhone}
                name={order.customerName}
                orderNumber={order.orderNumber}
                storeSlug={storeSlug}
                waOrder={order}
                size="lg"
                className="w-full flex"
              />
            </div>

            <div className="space-y-2 pt-2 border-t border-black/[0.06] text-xs">
              <div>
                <p className="text-xs font-bold text-[#666660]">Pays & Ville</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <CountryChip code={order.country} />
                  <span className="font-semibold text-[#111111]">{order.city}</span>
                </div>
              </div>

              <div>
                <p className="text-xs font-bold text-[#666660]">Adresse de livraison</p>
                <p className="text-xs text-[#111111] font-medium mt-0.5 leading-relaxed bg-white p-2.5 rounded-xl border border-black/[0.06]">
                  <MapPin className="h-3.5 w-3.5 inline mr-1 text-[#666660]" />
                  {order.deliveryAddress}
                </p>
              </div>
            </div>
          </div>

          {/* B. Assignation de l'équipe (Closeuse & Livreur) */}
          <div className="rounded-[20px] border border-black/[0.08] bg-[#FAF8F5] p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#111111] flex items-center gap-2">
                <Users className="h-4 w-4 text-[#666660]" />
                Assignation Équipe
              </h3>
              {(activeRole === "closer" || activeRole === "rider") && (
                <span className="text-xs font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                  Lecture seule (RLS)
                </span>
              )}
              {activeRole === "agency" && (
                <span className="text-xs font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded-full">
                  Livreurs agence
                </span>
              )}
            </div>

            {/* Select Closeuse */}
            <div>
              <label className="block text-xs font-bold text-[#666660] mb-1">
                Closeuse responsable
              </label>
              {activeRole === "closer" || activeRole === "rider" || activeRole === "agency" ? (
                <div className="p-2.5 text-xs rounded-xl border border-black/[0.08] bg-black/[0.03] text-[#333333] font-medium flex items-center justify-between">
                  <span>{order.assignedCloser?.name || "Non assignée"}</span>
                  <span className="text-xs text-[#888880] italic">
                    {activeRole === "agency" ? "Assigné par propriétaire" : "Verrouillé"}
                  </span>
                </div>
              ) : (
                <select
                  value={order.assignedCloser?.id || ""}
                  onChange={(e) => {
                    const name = e.target.options[e.target.selectedIndex].text;
                    handleAssignCloser(e.target.value, name);
                  }}
                  className="w-full p-2.5 text-xs rounded-xl border border-black/[0.08] bg-white text-[#111111] focus:outline-none"
                >
                  <option value="">Sélectionner une closeuse</option>
                  {teamClosers.filter((c) => c.active).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              )}
            </div>

            {/* Select Livreur */}
            <div>
              <label className="block text-xs font-bold text-[#666660] mb-1">
                Livreur assigné
              </label>
              {activeRole === "rider" ? (
                <div className="p-2.5 text-xs rounded-xl border border-black/[0.08] bg-black/[0.03] text-[#333333] font-medium flex items-center justify-between">
                  <span>{order.assignedRider?.name || "Non assigné"}</span>
                  <span className="text-xs text-[#888880] italic">Verrouillé</span>
                </div>
              ) : (
                <select
                  value={order.assignedRider?.id || ""}
                  onChange={(e) => {
                    const r = teamRiders.find((x) => x.id === e.target.value);
                    handleAssignRider(e.target.value, r?.name || "", r?.phone || "");
                  }}
                  className="w-full p-3 text-base font-bold rounded-xl border border-black/[0.08] bg-white text-[#111111] focus:outline-none"
                >
                  <option value="" className="text-base font-normal">Sélectionner un livreur</option>
                  {teamRiders.filter((r) => r.active).map((r) => (
                    <option key={r.id} value={r.id} className="text-base font-bold">{r.name}{r.city ? ` (${r.city})` : ""}</option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* C. Origine de la commande : seulement ce qui est réellement enregistré */}
          {isDirection && (
            <div className="rounded-[20px] border border-black/[0.08] bg-[#FAF8F5] p-5 shadow-2xs space-y-3">
              <h3 className="text-sm font-bold text-[#111111] flex items-center gap-2">
                <Share2 className="h-4 w-4 text-[#666660]" />
                Origine de la commande
              </h3>
              <div className="flex justify-between py-1 text-xs">
                <span className="text-[#666660]">Source</span>
                <span className="font-bold text-[#111111]">{order.utm?.source || "Non renseignée"}</span>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Accès direct au statut sur téléphone, sans défiler : rendu dans <body> pour rester fixé à l'écran */}
      {mountedOnClient && !isStatusLockedForRole(activeRole, order.status) &&
        createPortal(
          <div className="sm:hidden fixed inset-x-0 bottom-[calc(72px+env(safe-area-inset-bottom))] z-50 border-t border-black/[0.08] bg-[#FAF8F5]/95 backdrop-blur-md p-3">
            <button
              type="button"
              id="order-change-status-bottom-btn"
              onClick={openStatusModal}
              className="w-full py-3.5 rounded-xl bg-[#0B0B0F] text-[#FAF8F5] text-base font-bold hover:bg-[#162B1C] transition-colors"
            >
              Changer le statut
            </button>
          </div>,
          document.body
        )}

      {/* MODALE : Changer le statut avec motif ou date obligatoire */}
      {isStatusModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl border border-black/[0.1] bg-[#FAF8F5] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-black/[0.06] pb-3">
              <h3 className="text-base font-bold text-[#111111]">Modifier le statut</h3>
              <button
                type="button"
                onClick={() => setIsStatusModalOpen(false)}
                className="p-1.5 text-[#666660] hover:text-[#111111]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStatus} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#111111] mb-1.5">
                  Nouveau statut :
                </label>
                <select
                  id="status-select"
                  value={selectedNewStatus}
                  onChange={(e) => setSelectedNewStatus(e.target.value as OrderStatus)}
                  className="w-full p-2.5 text-xs rounded-xl border border-black/[0.08] bg-white text-[#111111] font-semibold focus:outline-none"
                >
                  {ORDER_STATUSES.filter((st) => {
                    return isStatusAllowedForRole(activeRole, st) && (!["prepared", "pending_stock"].includes(st) || st === order.status);
                  }).map((st) => (
                    <option key={st} value={st}>
                      {ORDER_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
                {activeRole === "closer" && (
                  <p className="text-xs text-amber-800 mt-1">
                    * Règle de sécurité : Le statut &laquo; Livrée &raquo; ne peut être validé que par le livreur ou l'administrateur après encaissement effectif des espèces.
                  </p>
                )}
              </div>

              {selectedNewStatus === "delivered" && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
                  <p className="text-sm text-emerald-950">
                    Confirmez que le colis est remis et que les espèces sont encaissées. Une commande livrée ne se modifie plus.
                  </p>
                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-emerald-200">
                    <span className="text-xs text-emerald-900">Le client n'a pas pu recevoir le colis ?</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedNewStatus("rejected");
                        setStatusReason("Client absent au rendez-vous");
                      }}
                      className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
                    >
                      Déclarer un échec
                    </button>
                  </div>
                </div>
              )}

              {/* Champ obligatoire pour Rejetée ou Annulée */}
              {(selectedNewStatus === "rejected" || selectedNewStatus === "cancelled") && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 space-y-2">
                  <label className="block text-xs font-bold text-rose-800">
                    Motif obligatoire de l'échec / rejet :
                  </label>
                  <select
                    value={statusReason || failureReason}
                    onChange={(e) => {
                      setStatusReason(e.target.value);
                      setFailureReason(e.target.value);
                    }}
                    className="w-full p-2 text-xs rounded-lg border border-rose-300 bg-white text-[#111111] focus:outline-none"
                  >
                    <option value="Client absent au rendez-vous">Client absent au rendez-vous</option>
                    <option value="Refus du colis à la porte">Refus du colis à la porte</option>
                    <option value="Client injoignable après multiples tentatives">Client injoignable après multiples tentatives</option>
                    <option value="Adresse introuvable ou zone inaccessible">Adresse introuvable ou zone inaccessible</option>
                    <option value="Manque de liquidités pour le paiement">Manque de liquidités pour le paiement</option>
                  </select>
                </div>
              )}

              {/* Champ obligatoire pour Programmée ou Reportée */}
              {(selectedNewStatus === "scheduled" || selectedNewStatus === "postponed") && (
                <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 space-y-1.5">
                  <label className="block text-xs font-bold text-purple-900">
                    Date & créneau obligatoire :
                  </label>
                  <input
                    type="text"
                    required
                    value={scheduledDateInput}
                    onChange={(e) => setScheduledDateInput(e.target.value)}
                    placeholder="Ex: Demain 16/11 entre 14h et 17h"
                    className="w-full p-2 text-xs rounded-lg border border-purple-300 bg-white text-[#111111] focus:outline-none"
                  />
                </div>
              )}

              {formError && (
                <p role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.06]">
                <button
                  type="button"
                  onClick={() => setIsStatusModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-black/[0.08] bg-white text-xs font-bold text-[#666660] hover:text-[#111111]"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#0B0B0F] text-xs font-bold text-[#FAF8F5] hover:bg-[#162B1C] shadow-2xs"
                >
                  Mettre à jour
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODALE DE CONFIRMATION DE SUPPRESSION */}
      {isDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl border border-black/[0.1] bg-[#FAF8F5] p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-rose-700">
              <div className="h-10 w-10 rounded-2xl bg-rose-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#111111]">Supprimer la commande ?</h3>
                <p className="text-xs text-[#666660]">Cette action est irréversible.</p>
              </div>
            </div>
            <p className="text-xs text-[#666660] leading-relaxed">
              Êtes-vous sûr de vouloir supprimer la commande <strong>#{order.orderNumber}</strong> de <strong>{order.customerName}</strong> ?
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-black/[0.06]">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-black/[0.08] bg-white text-xs font-bold text-[#666660] hover:text-[#111111]"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleDeleteOrder}
                disabled={deleteBusy}
                className="px-4 py-2 rounded-xl bg-rose-600 text-xs font-bold text-white hover:bg-rose-700 shadow-2xs disabled:opacity-60"
              >
                {deleteBusy ? "Suppression…" : "Supprimer définitivement"}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODALE : PARTAGER LE LIEN DE SUIVI CLIENT (K1) */}
      {isTrackingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-lg rounded-3xl border border-black/[0.1] bg-[#FAF8F5] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-black/[0.06] pb-3">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center">
                  <Share2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#111111]">Lien de suivi client (K1)</h3>
                  <p className="text-xs text-[#666660]">Lien public unique, non devinable et sécurisé</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsTrackingModalOpen(false)}
                className="p-1.5 text-[#666660] hover:text-[#111111]"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* URL de suivi (seulement si un lien existe pour cette commande) */}
            {trackingUrl && (
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[#666660]">
                  Lien public de suivi (Expire après 30 jours)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={trackingUrl}
                    className="flex-1 px-3 py-2 text-xs font-mono rounded-xl border border-black/[0.08] bg-white text-[#111111] select-all focus:outline-none"
                  />
                  <a
                    href={trackingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-xl border border-black/[0.08] bg-white text-[#111111] hover:bg-[#162B1C] hover:text-[#FAF8F5] transition-colors"
                    title="Ouvrir la page de suivi client"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              </div>
            )}

            {/* Message WhatsApp personnalisé */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#666660]">
                Message prêt à envoyer au client
              </label>
              <div className="p-3.5 rounded-2xl bg-white border border-black/[0.08] text-xs text-[#111111] leading-relaxed whitespace-pre-wrap font-sans">
                {interpolatedMessage}
              </div>
            </div>

            {/* Réassurance confidentialité */}
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>
                <strong>Confidentialité garantie :</strong> Le nom complet, le numéro complet et l&apos;adresse précise sont masqués sur la page publique.
              </span>
            </div>

            {/* Avis client après livraison : lien à usage unique, envoyé par WhatsApp */}
            {order.status === "delivered" && (
              <div className="flex flex-col sm:flex-row justify-end gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const r = await fetch("/api/reviews/link", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ store: storeSlug, orderNumber: order.orderNumber }),
                      });
                      const d = await r.json();
                      if (!r.ok || !d.success) { showToast(d.error || "Lien d'avis impossible."); return; }
                      const first = String(order.customerName || "").split(" ")[0] || "";
                      const product = order.items?.[0]?.productName || "votre commande";
                      const msg = reviewRequestMessage(first, product, d.url);
                      window.open(`https://wa.me/${order.customerPhone.replace(/\D/g, "")}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
                    } catch {
                      showToast("Lien d'avis impossible. Réessayez.");
                    }
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-black/[0.08] bg-white text-xs font-bold text-[#111111] hover:bg-[#FAF8F5] transition-colors cursor-pointer shadow-2xs"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Demander un avis (WhatsApp)</span>
                </button>
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2 border-t border-black/[0.06]">
              <button
                type="button"
                onClick={handleCopyTrackingMessage}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-black/[0.08] bg-white text-xs font-bold text-[#111111] hover:bg-[#FAF8F5] transition-colors cursor-pointer shadow-2xs"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copier le message</span>
              </button>
              <a
                href={`https://wa.me/${order.customerPhone.replace(/\D/g, "")}?text=${encodeURIComponent(
                  interpolatedMessage
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#25D366] text-white text-xs font-bold hover:bg-[#1EBE5D] transition-colors shadow-md cursor-pointer"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Envoyer sur WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
