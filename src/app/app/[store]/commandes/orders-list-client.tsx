"use client";

import React, { useState, useMemo, useEffect } from "react";
import { downloadCsv } from "@/lib/csv";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Download,
  Filter,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  X,
  ChevronDown,
  Check,
  Eye,
  Calendar,
  Users,
  Truck,
  RotateCcw,
  Sparkles,
  Receipt as ReceiptIcon,
  MessageCircle,
  AlertTriangle,
  CalendarDays,
} from "lucide-react";
import { generatePendingStockWhatsAppUrl } from "@/lib/stock-settings-store";
import { Order, OrderStatus, ORDER_STATUSES, ORDER_STATUS_LABELS } from "@/server/data/types";

// Statuts retirés du choix manuel (« En attente de stock » reste posé automatiquement par le système)
// Date lisible (ex. 28 nov. 2026, 23:58) à partir d'un horodatage ISO ou d'un texte déjà formaté
function formatOrderDate(raw: string): string {
  if (!raw || raw.includes(" à ")) return raw;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

const HIDDEN_MANUAL_STATUSES: OrderStatus[] = ["prepared", "pending_stock"];
import { SheetsFeedButton } from "@/components/orders/sheets-feed-button";
import { mapApiOrder, persistOrderStatus } from "@/lib/orders-api";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { Money } from "@/components/app/money";
import { CountryChip, CountryFlagSvg, InitialsAvatar, ProductThumb } from "@/components/app/bits";
import { PhoneActions } from "@/components/app/phone-actions";
import { DataTable, Column } from "@/components/app/data-table";
import { ScrollReveal } from "@/components/ui/scroll-reveal";
import { useApp } from "@/components/layout/app-shell";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import {
  PeriodPreset,
  DateRange,
  presetRange,
  getRangeDisplayLabel,
} from "@/lib/dates";
import { cn } from "@/lib/utils";
import { useShopBrand } from "@/lib/use-shop-brand";

interface OrdersListClientProps {
  storeSlug: string;
}

type TabStatus = "all" | OrderStatus | "rejected_cancelled" | "loyal";

/** Client fidèle : à partir de ce nombre total de commandes (même numéro de téléphone) */
const LOYAL_MIN_ORDERS = 10;
/** Toutes les informations utiles d'une commande, en texte, pour le bouton copier */
const orderCopyText = (o: Order) =>
  [
    `Commande ${o.orderNumber}`,
    `Date : ${new Date(o.createdAt).toLocaleString("fr-FR")}`,
    `Client : ${o.customerName}`,
    `Téléphone : ${o.customerPhone}`,
    `Pays : ${o.country || "-"}`,
    `Ville : ${o.city || "-"}${o.district ? ` (${o.district})` : ""}`,
    `Adresse : ${o.deliveryAddress || "-"}`,
    ...o.items.map(
      (i) => `Produit : ${i.productName}${i.variant ? ` (${i.variant})` : ""} × ${i.quantity}`,
    ),
    `Sous-total : ${o.subtotal} ${o.currency || ""}`.trim(),
    `Livraison : ${o.shippingFee} ${o.currency || ""}`.trim(),
    `Total : ${o.totalAmount} ${o.currency || ""}`.trim(),
    `Statut : ${o.status}`,
    o.assignedCloser ? `Closeuse : ${o.assignedCloser.name}` : null,
    o.assignedRider ? `Livreur : ${o.assignedRider.name}` : null,
    o.notes ? `Notes : ${o.notes}` : null,
  ]
    .filter(Boolean)
    .join("\n");

const phoneKey = (o: Order) => String(o.customerPhone || "").replace(/\D/g, "");

/** Badge « Client fidèle » affiché à côté du nom */
function LoyalBadge() {
  return (
    <span className="my-0.5 inline-flex w-fit items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
      <Sparkles className="h-3 w-3" aria-hidden="true" />
      Client fidèle
    </span>
  );
}

export function OrdersListClient({ storeSlug }: OrdersListClientProps) {
  const shopName = useShopBrand(storeSlug).name || "notre boutique";
  const router = useRouter();
  const { activeRole } = useApp();

  const [orders, setOrders] = useState<Order[]>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem(`novika_store_orders_${storeSlug}`);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) return parsed;
        } catch (err) {
          console.warn("[Orders List] Erreur lecture initial localStorage:", err);
        }
      }
    }
    return [];
  });

  useEffect(() => {
    let isMounted = true;
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem(`novika_store_orders_${storeSlug}`);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setOrders(parsed);
          }
        } catch (err) {
          console.warn("[Orders List] Erreur parsing localStorage:", err);
        }
      }

      // La base de données fait foi : on remplace la liste locale par les commandes réelles
      const loadServerOrders = (notify: boolean) =>
        fetch(`/api/orders?store=${encodeURIComponent(storeSlug)}`)
          .then((res) => res.json())
          .then((data) => {
            if (!isMounted || !data?.success || !Array.isArray(data.orders)) return;
            const mapped: Order[] = data.orders.map(mapApiOrder);
            setOrders((prev) => {
              if (notify && mapped.length > prev.length) {
                showToast(`Nouvelle commande reçue (${mapped.length - prev.length})`);
              }
              return mapped;
            });
            try {
              localStorage.setItem(`novika_store_orders_${storeSlug}`, JSON.stringify(mapped));
            } catch (err) {
              console.warn("[Orders List] Erreur sauvegarde localStorage:", err);
            }
          })
          .catch((err) => {
            console.warn("[Orders List] Erreur fetch API:", err);
          });
      loadServerOrders(false);
      const timer = setInterval(() => loadServerOrders(true), 30000);
      return () => {
        isMounted = false;
        clearInterval(timer);
      };
    }
    return () => {
      isMounted = false;
    };
  }, [storeSlug]);
  const [activeTab, setActiveTab] = useState<TabStatus>("pending");
  const [searchQuery, setSearchQuery] = useState("");
  // Rappels : commandes programmées / reportées dont l'heure est arrivée (relu chaque minute)
  const [nowTs, setNowTs] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowTs(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);
  const dueReminders = useMemo(
    () =>
      orders
        .filter((o) => (o.status === "scheduled" || o.status === "postponed") && o.scheduledAt && Date.parse(o.scheduledAt) <= nowTs)
        .sort((a, b) => Date.parse(a.scheduledAt || "") - Date.parse(b.scheduledAt || "")),
    [orders, nowTs]
  );
  const [selectedCountry, setSelectedCountry] = useState<string>("all");
  const [selectedCloser, setSelectedCloser] = useState<string>("all");
  const [selectedRider, setSelectedRider] = useState<string>("all");
  // Closeuses et livreurs réellement assignés dans les commandes de la boutique
  const closerOptions = React.useMemo(() => {
    const m = new Map<string, string>();
    orders.forEach((o) => o.assignedCloser?.id && m.set(o.assignedCloser.id, o.assignedCloser.name || "Closeuse"));
    return Array.from(m, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [orders]);
  const riderOptions = React.useMemo(() => {
    const m = new Map<string, string>();
    orders.forEach((o) => o.assignedRider?.id && m.set(o.assignedRider.id, o.assignedRider.name || "Livreur"));
    return Array.from(m, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [orders]);
  const [selectedProduct, setSelectedProduct] = useState<string>("all");
  const [selectedPreset, setSelectedPreset] = useState<PeriodPreset>("allTime");
  const [selectedRange, setSelectedRange] = useState<DateRange>(() =>
    presetRange("allTime", new Date())
  );
  const [showFilters, setShowFilters] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Compteurs par statut
  const loyalPhones = useMemo(() => {
    const total = new Map<string, number>();
    orders.forEach((o) => {
      const k = phoneKey(o);
      if (k) total.set(k, (total.get(k) || 0) + 1);
    });
    return new Set([...total.entries()].filter(([, n]) => n >= LOYAL_MIN_ORDERS).map(([k]) => k));
  }, [orders]);

  const counts = useMemo(() => {
    const res: Record<string, number> = {
      all: orders.length,
      loyal: 0,
      pending: 0,
      pending_stock: 0,
      unreachable: 0,
      no_answer: 0,
      duplicate: 0,
      variant_unavailable: 0,
      scheduled: 0,
      postponed: 0,
      delivered: 0,
      rejected_cancelled: 0,
    };
    orders.forEach((o) => {
      if (o.status === "pending") res.pending++;
      else if (o.status === "pending_stock") res.pending_stock++;
      else if (o.status === "unreachable") res.unreachable++;
      else if (o.status === "no_answer") res.no_answer++;
      else if (o.status === "duplicate") res.duplicate++;
      else if (o.status === "variant_unavailable") res.variant_unavailable++;
      else if (o.status === "scheduled") res.scheduled++;
      else if (o.status === "postponed") res.postponed++;
      else if (o.status === "delivered") res.delivered++;
      else if (o.status === "rejected" || o.status === "cancelled") res.rejected_cancelled++;
      if (loyalPhones.has(phoneKey(o))) res.loyal++;
    });
    return res;
  }, [orders, loyalPhones]);

  // Filtrage combiné (Statut + Recherche + Pays + Closeuse + Livreur + Produit + Calendrier + RLS Rôle)
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      // Les closeuses et livreurs ne reçoivent du serveur que leurs propres commandes : aucun filtre local.

      // 1. Filtre par onglet statut
      if (activeTab === "rejected_cancelled") {
        if (order.status !== "rejected" && order.status !== "cancelled") return false;
      } else if (activeTab === "loyal") {
        if (!loyalPhones.has(phoneKey(order))) return false;
      } else if (activeTab !== "all" && order.status !== activeTab) {
        return false;
      }

      // 2. Recherche textuelle
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesClient = order.customerName.toLowerCase().includes(q);
        const matchesPhone = order.customerPhone.includes(q);
        const matchesCity = order.city.toLowerCase().includes(q);
        const matchesNumber = order.orderNumber.toLowerCase().includes(q);
        const matchesProduct = order.items.some((it) => it.productName.toLowerCase().includes(q));
        if (!matchesClient && !matchesPhone && !matchesCity && !matchesNumber && !matchesProduct) {
          return false;
        }
      }

      // 3. Filtre Pays
      if (selectedCountry !== "all" && order.country !== selectedCountry) {
        return false;
      }

      // 4. Filtre Closeuse
      if (selectedCloser !== "all" && order.assignedCloser?.id !== selectedCloser) {
        return false;
      }

      // 5. Filtre Livreur
      if (selectedRider !== "all" && order.assignedRider?.id !== selectedRider) {
        return false;
      }

      // 6. Filtre Produit
      if (selectedProduct !== "all") {
        const hasProd = order.items.some((it) =>
          it.productName.toLowerCase().includes(selectedProduct.toLowerCase())
        );
        if (!hasProd) return false;
      }

      // 7. Filtre Date / Période Calendrier
      if (selectedPreset !== "allTime" && selectedRange?.from && selectedRange?.to) {
        let orderDate: Date | null = null;
        if (order.createdAt.includes(" à ")) {
          const datePart = order.createdAt.split(" à ")[0].trim();
          const [d, m, y] = datePart.split("/").map(Number);
          orderDate = new Date(y, m - 1, d);
        } else if (order.createdAt.includes("-")) {
          orderDate = new Date(order.createdAt);
          orderDate.setHours(0, 0, 0, 0);
        }

        if (orderDate) {
          const fromTime = new Date(selectedRange.from).setHours(0, 0, 0, 0);
          const toTime = new Date(selectedRange.to).getTime();
          const orderTime = orderDate.getTime();
          if (orderTime < fromTime || orderTime >= toTime) {
            return false;
          }
        }
      }

      return true;
    });
  }, [
    orders,
    loyalPhones,
    activeTab,
    searchQuery,
    selectedCountry,
    selectedCloser,
    selectedRider,
    selectedProduct,
    selectedPreset,
    selectedRange,
    activeRole,
  ]);

  const activePeriodLabel = useMemo(() => {
    if (selectedPreset === "allTime") return null;
    return getRangeDisplayLabel(selectedPreset, selectedRange);
  }, [selectedPreset, selectedRange]);

  const handleStatusChange = async (orderId: string, newStatus: OrderStatus) => {
    if (activeRole === "closer" && newStatus === "delivered") {
      showToast("Action interdite : Seul le livreur ou l'administrateur peut marquer une commande comme Livrée.");
      return;
    }
    const target = orders.find((o) => o.id === orderId);
    if (!target) return;
    const previousStatus = target.status;
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: newStatus, updatedAt: "À l'instant" } : o))
    );
    const err = await persistOrderStatus(storeSlug, target.orderNumber, newStatus);
    if (err) {
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status: previousStatus } : o)));
      showToast(err);
      return;
    }
    showToast(`Statut mis à jour : ${ORDER_STATUS_LABELS[newStatus]}`);
  };

  const handleResetAllFilters = () => {
    setSelectedCountry("all");
    setSelectedCloser("all");
    setSelectedRider("all");
    setSelectedProduct("all");
    setSelectedPreset("allTime");
    setSelectedRange(presetRange("allTime", new Date()));
    setSearchQuery("");
  };

  const hasActiveFilters =
    selectedCountry !== "all" ||
    selectedCloser !== "all" ||
    selectedRider !== "all" ||
    selectedProduct !== "all" ||
    selectedPreset !== "allTime" ||
    searchQuery.trim().length > 0;

  const handleExportCsv = () => {
    downloadCsv(
      `commandes_${storeSlug}_${new Date().toISOString().slice(0, 10)}.csv`,
      ["N° commande", "Date", "Client", "Téléphone", "Pays", "Ville", "Adresse", "Produits", "Montant", "Statut", "Closeuse", "Livreur"],
      filteredOrders.map((o) => [
        o.orderNumber,
        o.createdAt ? new Date(o.createdAt).toLocaleString("fr-FR") : "",
        o.customerName,
        o.customerPhone,
        o.country,
        o.city,
        o.deliveryAddress,
        (o.items || []).map((i) => `${i.quantity} x ${i.productName}${i.variant ? ` (${i.variant})` : ""}`).join(" ; "),
        o.totalAmount,
        ORDER_STATUS_LABELS[o.status],
        o.assignedCloser?.name || "",
        o.assignedRider?.name || "",
      ])
    );
    showToast(`${filteredOrders.length} commande${filteredOrders.length > 1 ? "s" : ""} exportée${filteredOrders.length > 1 ? "s" : ""}. Ouvrez le fichier dans Excel ou importez-le dans Google Sheets.`);
  };

  const tabs = [
    { key: "pending" as const, label: "À traiter", count: counts.pending },
    { key: "no_answer" as const, label: "Sans réponse", count: counts.no_answer },
    { key: "scheduled" as const, label: "Programmées", count: counts.scheduled },
    { key: "postponed" as const, label: "Reportées", count: counts.postponed },
    { key: "unreachable" as const, label: "Injoignables", count: counts.unreachable },
    { key: "pending_stock" as const, label: "En attente de stock", count: counts.pending_stock },
    { key: "variant_unavailable" as const, label: "Variante non disponible", count: counts.variant_unavailable },
    { key: "duplicate" as const, label: "Doubles commandes", count: counts.duplicate },
    { key: "loyal" as const, label: "Clients fidèles", count: counts.loyal },
    { key: "all" as const, label: "Toutes", count: counts.all },
    { key: "delivered" as const, label: "Livrées", count: counts.delivered },
    { key: "rejected_cancelled" as const, label: "Rejetées ou annulées", count: counts.rejected_cancelled },
  ];

  const columns: Column<Order>[] = [
    {
      key: "orderNumber",
      header: "Commande",
      className: "w-28",
      render: (order) => (
        <span className="num text-[13px] font-semibold text-[#111111]">
          {order.orderNumber}
        </span>
      ),
    },
    {
      key: "customer",
      header: "Client",
      render: (order) => (
        <div className="flex items-center gap-3">
          <InitialsAvatar name={order.customerName} size="sm" />
          <div className="min-w-0">
            <p className="font-bold text-xs text-[#111111] truncate">{order.customerName}</p>
            <p className="num text-xs text-[#55555F]">{order.customerPhone}</p>
            {loyalPhones.has(phoneKey(order)) && <LoyalBadge />}
          </div>
        </div>
      ),
    },
    {
      key: "location",
      header: "Ville",
      className: "w-36",
      render: (order) => (
        <div className="text-xs">
          <p className="font-medium text-[#111111] truncate">{order.city}</p>
          <div className="mt-0.5">
            <CountryChip code={order.country} />
          </div>
        </div>
      ),
    },
    {
      key: "products",
      header: "Produits",
      render: (order) => (
        <div className="flex items-center gap-2">
          <ProductThumb
            src={order.items[0]?.image}
            alt={order.items[0]?.productName}
            size={32}
          />
          <div className="text-xs min-w-0">
            <p className="font-medium text-[#111111] truncate max-w-[200px]">
              {order.items[0]?.productName}
            </p>
            <p className="text-[11px] text-[#888880]">
              {order.items[0]?.variant}, quantité {order.items[0]?.quantity}
              {order.items.length > 1 && ` (+${order.items.length - 1} autre)`}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "totalAmount",
      header: "Montant",
      className: "w-32",
      render: (order) => (
        <div className="text-xs">
          <p className="num font-bold text-[#111111]">
            <Money value={order.totalAmount} />
          </p>
          <p className="text-xs text-[#6B7A70]">
            Livraison : <Money value={order.shippingFee} />
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Statut",
      className: "w-36",
      render: (order) => {
        return (
          <div className="flex items-center gap-1.5">
            <StatusBadge status={order.status} size="sm" />

            {/* Action 1-clic WhatsApp pour les commandes en attente de stock (Prompt 16-b) */}
            {order.status === "pending_stock" && (
              <a
                href={generatePendingStockWhatsAppUrl({
                  customerPhone: order.customerPhone,
                  customerName: order.customerName,
                  orderNumber: order.orderNumber,
                  productName: (order as any).productName || "votre commande",
                  storeName: shopName,
                })}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="p-1.5 rounded-lg text-white bg-[#25D366] hover:bg-[#20ba5a] transition-colors shadow-2xs"
                title="Message WhatsApp client (En attente de stock)"
              >
                <MessageCircle className="w-3.5 h-3.5" />
              </a>
            )}

            {/* Menu rapide de changement de statut */}
            <select
              value={order.status}
              onChange={(e) => handleStatusChange(order.id, e.target.value as OrderStatus)}
              onClick={(e) => e.stopPropagation()}
              className="opacity-0 hover:opacity-100 focus:opacity-100 cursor-pointer text-base font-bold bg-white border border-black/10 rounded-lg px-2 py-1.5 text-[#111111]"
              title="Changer rapidement de statut"
            >
              {ORDER_STATUSES.filter((st) => (activeRole !== "closer" || st !== "delivered") && (!HIDDEN_MANUAL_STATUSES.includes(st) || st === order.status)).map((st) => (
                <option key={st} value={st}>
                  {ORDER_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>
        );
      },
    },
    {
      key: "assignments",
      header: "Équipe",
      className: "w-36",
      render: (order) => (
        <div className="text-[11px] text-[#666660] space-y-0.5">
          <p className="truncate">
            <span className="text-[#6B7A70]">Closeuse :</span> {order.assignedCloser?.name || "Non assigné"}
          </p>
          <p className="truncate">
            <span className="text-[#6B7A70]">Livreur :</span> {order.assignedRider?.name || "Non assigné"}
          </p>
        </div>
      ),
    },
    {
      key: "createdAt",
      header: "Date",
      className: "w-28",
      render: (order) => (
        <span className="text-xs text-[#666660] whitespace-nowrap">
          {formatOrderDate(order.createdAt)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      className: "w-52 text-right",
      render: (order) => (
        <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
          <PhoneActions
            phoneE164={order.customerPhone}
            name={order.customerName}
            orderNumber={order.orderNumber}
            storeSlug={storeSlug}
            waOrder={order}
            size="sm"
            copyText={orderCopyText(order)}
          />
          <Link
            href={`/app/${storeSlug}/commandes/${order.orderNumber}`}
            className="p-1.5 rounded-lg border border-black/[0.08] bg-white text-[#111111] hover:bg-[#162B1C] hover:text-[#FAF8F5] transition-colors"
            title="Voir le détail de la commande"
          >
            <Eye className="h-3.5 w-3.5" />
          </Link>
        </div>
      ),
    },
  ];

  const renderMobileCard = (order: Order) => (
    <div
      onClick={() => router.push(`/app/${storeSlug}/commandes/${order.orderNumber}`)}
      className="rounded-[20px] border border-black/[0.08] bg-white p-4 shadow-sm space-y-3 cursor-pointer hover:border-black/20 transition-colors"
    >
      {/* Ligne 1 : Numéro, Statut et Date */}
      <div className="flex items-center justify-between border-b border-black/[0.06] pb-2.5">
        <div className="flex items-center gap-2">
          <span className="num text-[13px] font-semibold text-[#111111]">{order.orderNumber}</span>
          <CountryChip code={order.country} showName={false} />
        </div>
        <StatusBadge status={order.status} size="sm" />
      </div>

      {/* Ligne 2 : Client & Ville & Montant */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <InitialsAvatar name={order.customerName} size="md" />
          <div>
            <p className="text-sm font-bold text-[#111111]">{order.customerName}</p>
            {loyalPhones.has(phoneKey(order)) && <LoyalBadge />}
            <p className="text-xs text-[#666660]">{order.city}</p>
            <p className="text-[11px] text-[#888880] mt-0.5">{formatOrderDate(order.createdAt)}</p>
          </div>
        </div>
        <div className="text-right">
          <div className="text-sm num font-bold text-[#111111]">
            <Money value={order.totalAmount} />
          </div>
          <span className="text-[10px] text-[#666660]">À encaisser</span>
        </div>
      </div>

      {/* Ligne 3 : Produit & Assignation */}
      <div className="bg-[#FAF8F5] border border-black/[0.06] rounded-xl p-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ProductThumb src={order.items[0]?.image} alt={order.items[0]?.productName} size={34} />
          <div className="min-w-0 text-xs">
            <p className="font-medium text-[#111111] truncate">{order.items[0]?.productName}</p>
            <p className="text-[11px] text-[#666660]">Qté : {order.items[0]?.quantity}</p>
          </div>
        </div>
        <div className="text-right text-[10px] text-[#666660] shrink-0">
          <p>Closeuse : {order.assignedCloser?.name?.split(" ")[0] || "—"}</p>
          <p>Livreur : {order.assignedRider?.name?.split(" ")[0] || "—"}</p>
        </div>
      </div>

      {/* Ligne 4 : Actions tactiles larges (> 44px) pour mobile */}
      <div className="pt-1 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
        <div className="flex-1 min-w-0">
          <PhoneActions
            phoneE164={order.customerPhone}
            name={order.customerName}
            orderNumber={order.orderNumber}
            storeSlug={storeSlug}
            waOrder={order}
            size="lg"
            copyText={orderCopyText(order)}
            className="w-full flex"
          />
        </div>
        <Link
          href={`/app/${storeSlug}/commandes/${order.orderNumber}`}
          className="h-11 min-h-[44px] px-3.5 rounded-xl border border-black/[0.08] bg-[#0B0B0F] flex items-center justify-center text-xs font-bold text-[#FAF8F5] hover:bg-[#162B1C] transition-colors shrink-0"
        >
          Détail
        </Link>
      </div>
    </div>
  );

  return (
    <div className="space-y-6 pb-16">
      {/* Toast Feedback */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 rounded-2xl bg-[#0B0B0F] text-[#FAF8F5] px-4 py-2.5 text-xs font-semibold shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-bottom-3">
          <Check className="h-4 w-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Rappels à traiter : l'heure prévue par la closeuse est arrivée */}
      {dueReminders.length > 0 && (
        <div id="order-reminders-banner" className="rounded-2xl border border-purple-300 bg-purple-50 p-4 space-y-2">
          <p className="text-sm font-extrabold text-purple-900">
            Rappels à traiter ({dueReminders.length})
          </p>
          <ul className="space-y-1.5">
            {dueReminders.map((o) => (
              <li key={o.id}>
                <Link
                  href={`/app/${storeSlug}/commandes/${o.orderNumber}`}
                  className="block rounded-xl bg-white border border-purple-200 px-3 py-2 text-sm font-semibold text-[#111111] hover:bg-purple-100 transition-colors"
                >
                  #{o.orderNumber} · {o.customerName} · prévu le{" "}
                  {new Date(o.scheduledAt || "").toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* En-tête de la page */}
      <ScrollReveal delay={0}>
        <PageHeader
          title="Commandes"
          description="Confirmez les commandes, assignez les livreurs et suivez les livraisons."
          badge={
            <span className="num hidden sm:inline-flex items-center rounded-full border border-[color:var(--nv-line)] bg-white px-3 py-1 text-sm font-semibold text-[#0B0B0F]">
              {counts.all} commande{counts.all > 1 ? "s" : ""}
            </span>
          }
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/app/${storeSlug}/commandes/recus`}
                id="btn-goto-receipts"
                className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-[10px] border border-[color:var(--nv-line)] bg-white px-3.5 text-[14px] font-semibold text-[#0B0B0F] transition-colors hover:border-[#0B0B0F]/40 cursor-pointer"
              >
                <ReceiptIcon className="h-4 w-4 text-[#0B0B0F]" />
                <span>Reçus</span>
              </Link>
              <Link
                href={`/app/${storeSlug}/commandes/point-du-jour`}
                className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-[10px] border border-[color:var(--nv-line)] bg-white px-3.5 text-[14px] font-semibold text-[#0B0B0F] transition-colors hover:border-[#0B0B0F]/40 cursor-pointer"
              >
                <CalendarDays className="h-4 w-4 text-[#0B0B0F]" />
                <span>Point du jour</span>
              </Link>
              <Link href={`/app/${storeSlug}/commandes/statistiques`} className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-[10px] border border-[color:var(--nv-line)] bg-white px-3.5 text-[14px] font-semibold text-[#0B0B0F] transition-colors hover:border-[#0B0B0F]/40 cursor-pointer">
                <span>Statistiques</span>
              </Link>
              <Link href={`/app/${storeSlug}/commandes/equipe`} className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-[10px] border border-[color:var(--nv-line)] bg-white px-3.5 text-[14px] font-semibold text-[#0B0B0F] transition-colors hover:border-[#0B0B0F]/40 cursor-pointer">
                <span>Équipe</span>
              </Link>
              {activeRole !== "closer" && activeRole !== "rider" && activeRole !== "agency" && (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-[10px] border border-[color:var(--nv-line)] bg-white px-3.5 text-[14px] font-semibold text-[#0B0B0F] transition-colors hover:border-[#0B0B0F]/40 cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>Exporter</span>
                </button>
              )}
              {(activeRole === "owner" || activeRole === "admin") && <SheetsFeedButton storeSlug={storeSlug} />}
              {activeRole !== "closer" && activeRole !== "rider" && activeRole !== "agency" && (
              <>
              <Link
                href={`/app/${storeSlug}/commandes/nouvelle`}
                className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-[10px] bg-[#0B0B0F] px-4 text-[14px] font-semibold text-[#FAF8F5] transition-colors hover:bg-[#1F1F26] active:translate-y-px cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Nouvelle commande</span>
              </Link>
              </>
              )}
            </div>
          }
        />
      </ScrollReveal>

      {/* Bannière RLS Mode Closeuse */}
      {activeRole === "closer" && (
        <div className="p-3.5 rounded-2xl bg-blue-50/90 border border-blue-200 text-xs text-blue-950 flex items-center justify-between gap-3 shadow-2xs">
          <p className="text-sm">
            <strong>Vue closeuse.</strong> Vous voyez vos commandes et celles de votre pays ({filteredOrders.length} affichée{filteredOrders.length > 1 ? "s" : ""}). Le statut « Livrée » est réservé aux livreurs.
          </p>
        </div>
      )}

      {/* Statuts avec compteurs */}
      <ScrollReveal delay={50}>
        <div role="tablist" aria-label="Filtrer par statut" className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1 scrollbar-none">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.key)}
                className={cn(
                  "inline-flex h-10 shrink-0 cursor-pointer select-none items-center gap-2 whitespace-nowrap rounded-[10px] border px-3.5 text-[14px] font-semibold transition-colors",
                  isActive
                    ? "border-[#0B0B0F] bg-[#0B0B0F] text-[#FAF8F5]"
                    : "border-[color:var(--nv-line)] bg-white text-[#55555F] hover:border-[#0B0B0F]/40 hover:text-[#0B0B0F]"
                )}
              >
                <span>{tab.label}</span>
                <span className={cn("num rounded-full px-2 text-[13px]", isActive ? "bg-[#FAF8F5]/15 text-[#FAF8F5]" : "bg-[#0B0B0F]/[0.07] text-[#0B0B0F]")}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </ScrollReveal>

      {/* Barre de Recherche et Filtres avec Calendrier intégré au niveau du filtre */}
      <ScrollReveal delay={100} className="relative z-30">
        <div className="rounded-2xl border border-black/[0.08] bg-[#FAF8F5] p-3 shadow-2xs space-y-3 relative z-30">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {/* Barre de recherche */}
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#888880]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Nom, téléphone, ville, produit ou numéro de commande"
                className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-black/[0.08] bg-white text-[#111111] placeholder:text-[#888880] focus:outline-none focus:ring-2 focus:ring-black/[0.12] transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#888880] hover:text-[#111111]"
                  title="Effacer la recherche"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Option Calendrier universelle au niveau du filtre */}
            <div className="shrink-0">
              <DateRangePicker
                preset={selectedPreset}
                range={selectedRange}
                onChange={(preset, range) => {
                  setSelectedPreset(preset);
                  setSelectedRange(range);
                }}
                syncWithUrl={true}
                showPrefix={true}
                align="right"
              />
            </div>

            {/* Bouton Toggle Filtres avancés (masqué sur mobile) */}
            <button
              type="button"
              onClick={() => setShowFilters(!showFilters)}
              className={cn(
                "hidden md:inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap",
                showFilters || hasActiveFilters
                  ? "bg-[#0B0B0F] text-[#FAF8F5] border-[#111111]"
                  : "bg-white text-[#111111] border-black/[0.08] hover:bg-[#F3EFE6]"
              )}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filtres</span>
              {hasActiveFilters && (
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
              )}
            </button>
          </div>

          {/* Tiroir de filtres déroulant */}
          {showFilters && (
            <div className="pt-3 border-t border-black/[0.06] space-y-3 animate-in fade-in slide-in-from-top-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* Option Calendrier / Date dans le tiroir */}
                <div>
                  <label className="block text-xs font-bold text-[#666660] mb-1 flex items-center gap-1">
                    <Calendar className="h-3 w-3 text-[#111111]" />
                    <span>Période / Calendrier</span>
                  </label>
                  <select
                    value={selectedPreset}
                    onChange={(e) => {
                      const p = e.target.value as PeriodPreset;
                      setSelectedPreset(p);
                      setSelectedRange(presetRange(p, new Date()));
                    }}
                    className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-black/[0.08] bg-white text-[#111111] focus:outline-none"
                  >
                    <option value="allTime">Tout le temps (toutes les dates)</option>
                    <option value="today">Aujourd'hui</option>
                    <option value="yesterday">Hier</option>
                    <option value="thisWeek">Cette semaine</option>
                    <option value="lastWeek">Semaine dernière</option>
                    <option value="last7">7 derniers jours</option>
                    <option value="last30">30 derniers jours</option>
                    <option value="thisMonth">Ce mois-ci</option>
                    <option value="lastMonth">Le mois dernier</option>
                  </select>
                  <div className="flex flex-wrap items-center gap-1 mt-1.5">
                    {[
                      { id: "allTime" as const, label: "Toutes" },
                      { id: "today" as const, label: "Aujourd'hui" },
                      { id: "yesterday" as const, label: "Hier" },
                      { id: "last7" as const, label: "7j" },
                      { id: "thisMonth" as const, label: "Mois" },
                    ].map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setSelectedPreset(p.id);
                          setSelectedRange(presetRange(p.id, new Date()));
                        }}
                        className={cn(
                          "px-2 py-0.5 rounded-lg text-[10px] font-medium border transition-colors",
                          selectedPreset === p.id
                            ? "bg-[#0B0B0F] text-[#FAF8F5] border-[#111111]"
                            : "bg-white text-[#555550] border-black/[0.08] hover:bg-black/5"
                        )}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Filtre Pays */}
                <div>
                  <label className="block text-xs font-bold text-[#666660] mb-1">
                    Pays
                  </label>
                  <select
                    value={selectedCountry}
                    onChange={(e) => setSelectedCountry(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-black/[0.08] bg-white text-[#111111] focus:outline-none"
                  >
                    <option value="all">Tous les pays</option>
                    <option value="TG">🇹🇬 Togo</option>
                    <option value="CI">🇨🇮 Côte d'Ivoire</option>
                    <option value="SN">🇸🇳 Sénégal</option>
                    <option value="BJ">🇧🇯 Bénin</option>
                  </select>
                </div>

                {/* Filtre Closeuse */}
                <div>
                  <label className="block text-xs font-bold text-[#666660] mb-1">
                    Closeuse
                  </label>
                  <select
                    value={selectedCloser}
                    onChange={(e) => setSelectedCloser(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-black/[0.08] bg-white text-[#111111] focus:outline-none"
                  >
                    <option value="all">Toutes les closeuses</option>
                    {closerOptions.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>

                {/* Filtre Livreur */}
                <div>
                  <label className="block text-xs font-bold text-[#666660] mb-1">
                    Livreur
                  </label>
                  <select
                    value={selectedRider}
                    onChange={(e) => setSelectedRider(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-black/[0.08] bg-white text-[#111111] focus:outline-none"
                  >
                    <option value="all">Tous les livreurs</option>
                    {riderOptions.map((r) => (
                      <option key={r.id} value={r.id}>{r.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Bandeau des filtres actifs avec tags et bouton Réinitialiser */}
          {hasActiveFilters && (
            <div className="pt-2 border-t border-black/[0.06] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-[#666660]">Filtres appliqués :</span>
                {activePeriodLabel && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#0B0B0F] text-[#FAF8F5]">
                    <Calendar className="h-3 w-3 text-emerald-400" />
                    <span>Période : {activePeriodLabel}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPreset("allTime");
                        setSelectedRange(presetRange("allTime", new Date()));
                      }}
                      className="p-0.5 rounded-full hover:bg-white/20 text-[#FAF8F5]"
                      title="Effacer le filtre de date"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
                {selectedCountry !== "all" && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-white border border-black/[0.08] text-[#111111]">
                    <span>Pays : {selectedCountry}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedCountry("all")}
                      className="p-0.5 rounded-full hover:bg-black/10 text-[#666660]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
                {selectedCloser !== "all" && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-white border border-black/[0.08] text-[#111111]">
                    <span>Closeuse sélectionnée</span>
                    <button
                      type="button"
                      onClick={() => setSelectedCloser("all")}
                      className="p-0.5 rounded-full hover:bg-black/10 text-[#666660]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
                {selectedRider !== "all" && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-white border border-black/[0.08] text-[#111111]">
                    <span>Livreur sélectionné</span>
                    <button
                      type="button"
                      onClick={() => setSelectedRider("all")}
                      className="p-0.5 rounded-full hover:bg-black/10 text-[#666660]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
                {searchQuery.trim() && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-white border border-black/[0.08] text-[#111111]">
                    <span>Recherche : &ldquo;{searchQuery}&rdquo;</span>
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="p-0.5 rounded-full hover:bg-black/10 text-[#666660]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[11px] font-bold text-[#888880]">
                  {filteredOrders.length} commande(s) trouvée(s)
                </span>
                <button
                  type="button"
                  onClick={handleResetAllFilters}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Réinitialiser tout</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </ScrollReveal>

      {/* Tableau ou Cartes Mobile des Commandes */}
      <ScrollReveal delay={150}>
        <DataTable
          columns={columns}
          data={filteredOrders}
          keyExtractor={(item) => item.id}
          onRowClick={(item) => router.push(`/app/${storeSlug}/commandes/${item.orderNumber}`)}
          renderMobileCard={renderMobileCard}
          emptyTitle={orders.length === 0 ? "Aucune commande pour le moment" : "Aucune commande trouvée"}
          emptyDescription={
            orders.length === 0
              ? "Votre boutique n'a pas encore reçu de commande. Partagez le lien de votre vitrine ou créez votre première commande manuelle."
              : "Aucune commande ne correspond aux filtres ou à la recherche sélectionnés."
          }
        />
      </ScrollReveal>
    </div>
  );
}
