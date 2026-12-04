"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Settings,
  User,
  Store,
  MessageCircle,
  Activity,
  Bell,
  Users,
  Save,
  CheckCircle2,
  UploadCloud,
  Plus,
  Trash2,
  Shield,
  Smartphone,
  Sparkles,
  Copy,
  Check,
  Building2,
  Bike,
  Search,
  Link as LinkIcon,
  RotateCcw,
  CreditCard,
  Clock,
  Volume2,
  VolumeX,
  Play,
  Globe2,
  ChevronDown,
  ArrowRight,
  AlertTriangle,
  Download,
  KeyRound,
  ShieldAlert,
  LogOut,
  X,
  Lock,
  ExternalLink,
  Edit2,
  AlertCircle,
  HelpCircle,
  Boxes,
} from "lucide-react";
import { canDeleteAccount, canManagePixels, canViewPixels } from "@/config/permissions";
import { getOwnerEmail, isOwnerEmail } from "@/config/owner";
import {
  ShopPixel,
  StorePixelSettings,
  resolveOrderEvents,
  type PurchaseWhen,
  validatePixelId,
  canAddPixel,
  metaPixelsStore,
} from "@/lib/meta-pixels";
import { TeamMember, UserRole, USER_ROLE_LABELS } from "@/server/data/types";
import { CountryChip } from "@/components/app/bits";
import { cn } from "@/lib/utils";
import { DEFAULT_WA_TEMPLATES, WA_TEMPLATE_KEYS, WA_TEMPLATE_LABELS, WA_TEMPLATE_MAX, WA_VARIABLES, resolveWaTemplates, type WaTemplates } from "@/lib/wa-templates";
import { ALL_AFRICAN_COUNTRIES } from "@/lib/countries";
import { testOrderSound, notificationSound } from "@/lib/notification-sound";
import { sendTestAlert } from "@/components/layout/order-alerts-banner";

interface SettingsClientProps {
  storeSlug: string;
  initialSection?: string;
}

export function SettingsClient({ storeSlug, initialSection = "general" }: SettingsClientProps) {
  const normalizeSection = (
    sec?: string
  ): "profile" | "general" | "whatsapp" | "pixels" | "notifications" | "team" => {
    if (!sec) return "general";
    if (sec === "equipe" || sec === "team") return "team";
    if (sec === "profil" || sec === "profile") return "profile";
    if (sec === "whatsapp") return "whatsapp";
    if (sec === "notifications") return "notifications";
    if (sec === "pixels") return "pixels";
    return "general";
  };

  const [activeTab, setActiveTab] = useState<
    "profile" | "general" | "whatsapp" | "pixels" | "notifications" | "team"
  >(normalizeSection(initialSection));
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  React.useEffect(() => {
    if (initialSection) {
      setActiveTab(normalizeSection(initialSection));
    }
  }, [initialSection]);

  // Profil : identité réelle de la session
  const [currentUserRole, setCurrentUserRole] = useState<UserRole>("owner");
  const [sessionEmail, setSessionEmail] = useState("");
  const [sessionRole, setSessionRole] = useState("");
  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.success) {
          setSessionEmail(String(j.email || ""));
          setSessionRole(String(j.role || ""));
          if (j.role && j.role in USER_ROLE_LABELS) setCurrentUserRole(j.role as UserRole);
        }
      })
      .catch(() => undefined);
  }, []);

  // WhatsApp : numéro réel de la boutique (brand.whatsapp)
  const [waNumber, setWaNumber] = useState("");
  const [waTemplates, setWaTemplates] = useState<WaTemplates>({ ...DEFAULT_WA_TEMPLATES });
  const [waLoading, setWaLoading] = useState(true);
  const [waSaving, setWaSaving] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch(`/api/shop-brand?store=${encodeURIComponent(storeSlug)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        setWaNumber(String(d?.brand?.whatsapp || ""));
        setWaTemplates(resolveWaTemplates(d?.brand?.waTemplates));
      })
      .catch(() => undefined)
      .finally(() => alive && setWaLoading(false));
    return () => {
      alive = false;
    };
  }, [storeSlug]);

  // Pixels & Analytics
  // Prompt 05-Px : Jusqu'à 3 pixels Facebook (Meta) par boutique
  const [shopPixels, setShopPixels] = useState<ShopPixel[]>(() =>
    metaPixelsStore.getPixels(storeSlug, true)
  );
  const [pixelSettings, setPixelSettings] = useState<StorePixelSettings>(() =>
    metaPixelsStore.getSettings(storeSlug)
  );
  const [isPixelModalOpen, setIsPixelModalOpen] = useState(false);
  const [pixelSaving, setPixelSaving] = useState(false);
  const [orderEventDraft, setOrderEventDraft] = useState<"Purchase" | "Lead">("Purchase");
  const [prepaidWhenDraft, setPrepaidWhenDraft] = useState<PurchaseWhen>("on_order");
  const [codWhenDraft, setCodWhenDraft] = useState<PurchaseWhen>("on_order");
  const [editingPixelInternalId, setEditingPixelInternalId] = useState<string | null>(null);
  const [pixelFormName, setPixelFormName] = useState("");
  const [pixelFormId, setPixelFormId] = useState("");
  const [pixelFormApplyAll, setPixelFormApplyAll] = useState(true);
  const [pixelFormProductIds, setPixelFormProductIds] = useState<string[]>([]);
  const [pixelFormCapiEnabled, setPixelFormCapiEnabled] = useState(false);
  const [pixelFormCapiToken, setPixelFormCapiToken] = useState("");
  const [pixelFormCapiTrigger, setPixelFormCapiTrigger] = useState<"on_order" | "on_delivery">("on_order");
  const [pixelFormTestCode, setPixelFormTestCode] = useState("");
  const [pixelFormError, setPixelFormError] = useState<string | null>(null);
  const [pixelDeletingId, setPixelDeletingId] = useState<string | null>(null);
  const [pixelTestFeedbacks, setPixelTestFeedbacks] = useState<
    Record<string, { success: boolean; message: string; fbTraceId?: string; testUrl?: string }>
  >({});
  const [isTestingPixelId, setIsTestingPixelId] = useState<string | null>(null);


  // Notifications
  const [soundOnNewOrder, setSoundOnNewOrder] = useState(true);
  useEffect(() => {
    setSoundOnNewOrder(notificationSound.isEnabled());
  }, []);

  // Équipe & Rôles
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [shopProducts, setShopProducts] = useState<{ id: string; title: string }[]>([]);
  useEffect(() => {
    fetch(`/api/products?store=${encodeURIComponent(storeSlug)}`)
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.products)) {
          setShopProducts(d.products.filter((p: any) => p?.id).map((p: any) => ({ id: String(p.id), title: String(p.title || p.name || "Produit") })));
        }
      })
      .catch(() => undefined);
  }, [storeSlug]);
  const [teamFilterRole, setTeamFilterRole] = useState<"all" | UserRole>("all");
  const [teamSearch, setTeamSearch] = useState("");
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberEmail, setNewMemberEmail] = useState("");
  const [newMemberPhone, setNewMemberPhone] = useState("");
  const [newMemberRole, setNewMemberRole] = useState<UserRole>("closer");
  const [newMemberCountry, setNewMemberCountry] = useState<string>("TG");
  const [newMemberAgency, setNewMemberAgency] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  // Boutiques de l'admin : une invitation peut donner accès à une ou plusieurs d'entre elles
  const [myShops, setMyShops] = useState<{ slug: string; name: string }[]>([]);
  const [inviteShops, setInviteShops] = useState<string[]>([storeSlug]);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/team/stores", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (!cancelled && j?.success && Array.isArray(j.stores)) setMyShops(j.stores); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);
  const [inviteResult, setInviteResult] = useState<{ link: string; email: string; name: string; phone: string; emailSent: boolean } | null>(null);

  // Synchronisation stricte de l'équipe du marchand connecté (AUCUNE donnée du fondateur démo)
  useEffect(() => {
    if (typeof window !== "undefined") {
      const userEmail = localStorage.getItem("novika_user_email");
      const userFullName = localStorage.getItem("novika_user_fullname") || (userEmail ? userEmail.split("@")[0] : null);

      if (userEmail && userEmail !== "demo@novika.com") {
        const teamStorageKey = `novika_custom_team_${userEmail}`;
        const savedCustomTeam = localStorage.getItem(teamStorageKey);

        const myOwnerMember: TeamMember = {
          id: `tm_owner_${userEmail.replace(/[^a-zA-Z0-9]/g, "_")}`,
          name: userFullName || "Mon Compte Marchand",
          email: userEmail,
          phone: "",
          role: "owner",
          country: "TG",
          active: true,
          joinedAt: new Date().toLocaleDateString("fr-FR"),
        };

        if (savedCustomTeam) {
          try {
            const parsed = JSON.parse(savedCustomTeam);
            if (Array.isArray(parsed) && parsed.length > 0) {
              // Filtrer tout résidu de membre démo
              const sanitized = parsed.filter(
                (m: any) =>
                  !m.id?.startsWith("tm_0") &&
                  !m.email?.includes("afribuilder.com") &&
                  !m.name?.includes("Promises")
              );
              const hasOwner = sanitized.some((m: any) => m.email === userEmail);
              const finalTeam = hasOwner ? sanitized : [myOwnerMember, ...sanitized];
              setTeam(finalTeam);
              return;
            }
          } catch {}
        }

        // Première visite du marchand : équipe propre contenant UNIQUEMENT lui-même
        setTeam([myOwnerMember]);
        localStorage.setItem(teamStorageKey, JSON.stringify([myOwnerMember]));
      }
    }
  }, []);

  // Équipe réelle : membres ayant activé leur compte + invitations en attente (lus en base)
  const loadServerTeam = React.useCallback(async () => {
    try {
      const r = await fetch(`/api/team/invitations?store=${encodeURIComponent(storeSlug)}`, { cache: "no-store" });
      const j = await r.json();
      if (!j.success) return;
      const fromServer: TeamMember[] = [
        ...(j.members || []).map((m: any) => ({
          id: `srv_m_${m.email}`, name: m.name, email: m.email, phone: m.phone || "", role: m.role, country: m.country || undefined,
          active: !!m.active, joinedAt: new Date(m.joined_at).toLocaleDateString("fr-FR"),
        })),
        ...(j.invitations || []).filter((i: any) => i.status === "pending").map((i: any) => ({
          id: `srv_i_${i.id}`, name: `Invitation en attente`, email: i.email, phone: "", role: i.role, country: i.country || undefined,
          active: false, joinedAt: `expire le ${new Date(i.expires_at).toLocaleDateString("fr-FR")}`,
        })),
      ];
      setTeam((prev) => [...prev.filter((m) => m.role === "owner" || isOwnerEmail(m.email)), ...fromServer]);
    } catch {}
  }, [storeSlug]);
  useEffect(() => { loadServerTeam(); }, [loadServerTeam]);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleLogoutAllSessions = async () => {
    try {
      const res = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ allDevices: true, reason: "settings_profile" }),
      });
      if (!res.ok) throw new Error("logout");
      window.location.href = "/connexion";
    } catch {
      showToast("Déconnexion impossible pour le moment. Réessayez.");
    }
  };

  const handleSaveWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = waNumber.trim();
    const digits = raw.replace(/\D/g, "");
    if (raw && (digits.length < 8 || digits.length > 15)) {
      showToast("Numéro invalide : ajoutez l'indicatif du pays, par exemple +228 90 00 00 00.");
      return;
    }
    setWaSaving(true);
    try {
      const res = await fetch("/api/stores/brand", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: storeSlug, brand: { whatsapp: raw ? `+${digits}` : "", waTemplates } }),
      });
      const j = await res.json().catch(() => ({}));
      if (j?.success) {
        if (raw) setWaNumber(`+${digits}`);
        showToast("Numéro et modèles WhatsApp enregistrés.");
      } else {
        showToast(j?.error || "Enregistrement impossible. Réessayez.");
      }
    } catch {
      showToast("Erreur réseau : numéro non enregistré.");
    } finally {
      setWaSaving(false);
    }
  };

  const handleSaveNotifications = (e: React.FormEvent) => {
    e.preventDefault();
    notificationSound.setEnabled(soundOnNewOrder);
    showToast(soundOnNewOrder ? "Son de nouvelle commande activé sur cet appareil." : "Son de nouvelle commande coupé sur cet appareil.");
  };

  // Gestion des Pixels Meta (Prompt 05-Px)
  const handleOpenAddPixel = () => {
    if (!canManagePixels(currentUserRole)) {
      showToast("Action refusée : Seuls les administrateurs peuvent ajouter un pixel.");
      return;
    }
    if (shopPixels.length >= 3) {
      showToast("Maximum 3 pixels par boutique atteint.");
      return;
    }
    setEditingPixelInternalId(null);
    setPixelFormName("");
    setPixelFormId("");
    setPixelFormApplyAll(true);
    setPixelFormProductIds([]);
    setPixelFormCapiEnabled(false);
    setPixelFormCapiToken("");
    setPixelFormCapiTrigger("on_order");
    setPixelFormTestCode("");
    setPixelFormError(null);
    setIsPixelModalOpen(true);
  };

  const handleOpenEditPixel = (pixel: ShopPixel) => {
    if (!canManagePixels(currentUserRole)) {
      showToast("Action refusée : Seuls les administrateurs peuvent modifier un pixel.");
      return;
    }
    setEditingPixelInternalId(pixel.id);
    setPixelFormName(pixel.name);
    setPixelFormId(pixel.pixelId);
    setPixelFormApplyAll(pixel.applyToAllProducts);
    setPixelFormProductIds(pixel.productIds || []);
    setPixelFormCapiEnabled(pixel.capiEnabled);
    setPixelFormCapiToken("");
    setPixelFormCapiTrigger(pixel.capiTrigger || "on_order");
    setPixelFormTestCode(pixel.testEventCode || "");
    setPixelFormError(null);
    setIsPixelModalOpen(true);
  };

  /** Appel à l'API des pixels (la base fait foi). Renvoie un message d'erreur, ou null si tout va bien. */
  const pixelApi = async (method: "POST" | "PUT" | "DELETE", body?: Record<string, unknown>, query?: string): Promise<string | null> => {
    try {
      const res = await fetch(`/api/pixels${query || ""}`, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify({ storeSlug, ...body }) : undefined,
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || j?.error) return j?.error || "Action impossible. Réessayez.";
      return null;
    } catch {
      return "Erreur réseau : rien n'a été enregistré.";
    }
  };

  const reloadPixels = async () => {
    try {
      const res = await fetch(`/api/pixels?store=${encodeURIComponent(storeSlug)}`, { cache: "no-store" });
      const d = await res.json();
      if (d?.success) {
        metaPixelsStore.hydrate(storeSlug, { pixels: d.pixels, settings: d.settings, audit: d.auditLogs });
        setShopPixels(d.pixels);
        setPixelSettings(d.settings);
        setOrderEventDraft(d.settings?.orderEventToSend === "Lead" ? "Lead" : "Purchase");
        const firstPixel = (d.pixels || [])[0];
        setPrepaidWhenDraft(resolveOrderEvents(d.settings, firstPixel, "prepaid").when);
        setCodWhenDraft(resolveOrderEvents(d.settings, firstPixel, "cod").when);
      }
    } catch {
      /* on garde l'affichage actuel */
    }
  };

  useEffect(() => {
    void reloadPixels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeSlug]);

  const handleSavePixelModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setPixelFormError(null);

    if (!pixelFormName.trim()) {
      setPixelFormError("Veuillez donner un nom interne au pixel (ex: Pixel Togo – Montres).");
      return;
    }

    const val = validatePixelId(pixelFormId);
    if (!val.isValid) {
      setPixelFormError(val.error || "ID invalide.");
      return;
    }

    const check = canAddPixel(shopPixels, pixelFormId, editingPixelInternalId || undefined);
    if (!check.allowed) {
      setPixelFormError(check.error || "Action impossible.");
      return;
    }

    const fields = {
      name: pixelFormName.trim(),
      pixelId: pixelFormId.trim(),
      applyToAllProducts: pixelFormApplyAll,
      productIds: pixelFormApplyAll ? [] : pixelFormProductIds,
      capiEnabled: pixelFormCapiEnabled,
      capiToken: pixelFormCapiToken.trim() || undefined,
      capiTrigger: pixelFormCapiTrigger,
      testEventCode: pixelFormTestCode.trim() || undefined,
    };
    setPixelSaving(true);
    const err = editingPixelInternalId
      ? await pixelApi("PUT", { id: editingPixelInternalId, updates: fields })
      : await pixelApi("POST", { ...fields, isActive: true });
    setPixelSaving(false);
    if (err) {
      setPixelFormError(err);
      return;
    }
    await reloadPixels();
    showToast(editingPixelInternalId ? `Pixel « ${pixelFormName} » mis à jour.` : `Pixel « ${pixelFormName} » ajouté.`);
    setIsPixelModalOpen(false);
  };

  const handleTogglePixelActive = async (pixel: ShopPixel) => {
    if (!canManagePixels(currentUserRole)) {
      showToast("Action refusée : Seuls les administrateurs peuvent modifier le statut d'un pixel.");
      return;
    }
    const err = await pixelApi("PUT", { id: pixel.id, updates: { isActive: !pixel.isActive } });
    if (err) {
      showToast(err);
      return;
    }
    await reloadPixels();
    showToast(`Pixel « ${pixel.name} » ${!pixel.isActive ? "activé" : "désactivé"}.`);
  };

  const handleDeletePixel = async (pixelId: string) => {
    if (!canManagePixels(currentUserRole)) {
      showToast("Action refusée : Seuls les administrateurs peuvent supprimer un pixel.");
      return;
    }
    const err = await pixelApi("DELETE", undefined, `?id=${encodeURIComponent(pixelId)}&store=${encodeURIComponent(storeSlug)}`);
    if (err) {
      showToast(err);
      return;
    }
    await reloadPixels();
    setPixelDeletingId(null);
    showToast("Pixel supprimé définitivement.");
  };

  const handleTestPixel = async (pixel: ShopPixel) => {
    setIsTestingPixelId(pixel.id);
    try {
      const res = await fetch("/api/pixels/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeSlug,
          pixelId: pixel.pixelId,
          testEventCode: pixel.testEventCode,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPixelTestFeedbacks((prev) => ({
          ...prev,
          [pixel.id]: {
            success: true,
            message: data.message,
            fbTraceId: data.fbTraceId,
            testUrl: data.metaTestUrl,
          },
        }));
        showToast("Signal de test reçu par Meta avec succès (Code 200).");
      } else {
        setPixelTestFeedbacks((prev) => ({
          ...prev,
          [pixel.id]: {
            success: false,
            message: data.error || "Échec de connexion aux serveurs Meta.",
          },
        }));
      }
    } catch {
      setPixelTestFeedbacks((prev) => ({
        ...prev,
        [pixel.id]: {
          success: false,
          message: "Erreur réseau lors de l'envoi du test.",
        },
      }));
    } finally {
      setIsTestingPixelId(null);
    }
  };

  const handleSaveOrderEvent = async () => {
    setPixelSaving(true);
    const err = await pixelApi("PUT", { settingsUpdate: { paymentEvents: { prepaid: prepaidWhenDraft, cod: codWhenDraft } } });
    setPixelSaving(false);
    if (err) {
      showToast(err);
      return;
    }
    await reloadPixels();
    showToast("Événements Meta enregistrés pour l'achat direct et le paiement à la livraison.");
  };

  const handleAddTeamMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim()) {
      showToast("Veuillez renseigner le nom du collaborateur.");
      return;
    }
    if (!newMemberEmail.trim()) {
      showToast("L'adresse e-mail est obligatoire pour envoyer l'invitation.");
      return;
    }
    setInviteBusy(true);
    try {
      const r = await fetch("/api/team/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ store: storeSlug, stores: Array.from(new Set([storeSlug, ...inviteShops])), email: newMemberEmail.trim(), role: newMemberRole, country: newMemberCountry }),
      });
      const j = await r.json();
      if (!j.success) {
        showToast(j.error || "Création de l'invitation impossible.");
        return;
      }
      const newMember: TeamMember = {
        id: `tm_${Date.now()}`,
        name: newMemberName,
        email: j.email,
        phone: newMemberPhone || "",
        role: newMemberRole,
        country: newMemberCountry,
        agencyName: newMemberAgency || (newMemberRole === "agency" ? newMemberName : undefined),
        active: true,
        joinedAt: new Date().toLocaleDateString("fr-FR"),
        inviteLink: j.link,
      };
      setTeam((prev) => {
        const updated = [...prev, newMember];
        if (typeof window !== "undefined") {
          const userEmail = localStorage.getItem("novika_user_email");
          if (userEmail && userEmail !== "demo@novika.com") {
            localStorage.setItem(`novika_custom_team_${userEmail}`, JSON.stringify(updated));
          }
        }
        return updated;
      });
      setInviteResult({ link: j.link, email: j.email, name: newMemberName, phone: newMemberPhone, emailSent: !!j.emailSent });
      showToast(j.emailSent ? `Invitation envoyée par e-mail à ${j.email}.` : "Invitation créée : envoyez le lien par e-mail ou WhatsApp.");
    } catch {
      showToast("Erreur réseau : invitation non créée.");
    } finally {
      setInviteBusy(false);
    }
  };

  const closeInviteModal = () => {
    setShowAddMemberModal(false);
    setInviteResult(null);
    setNewMemberName("");
    setNewMemberEmail("");
    setNewMemberPhone("");
    setNewMemberAgency("");
    setInviteShops([storeSlug]);
  };

  const handleToggleMemberActive = async (id: string) => {
    const target = team.find((m) => m.id === id);
    if (id.startsWith("srv_m_") && target) {
      const r = await fetch("/api/team/invitations", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ store: storeSlug, email: target.email, active: !target.active }) });
      const j = await r.json().catch(() => ({}));
      showToast(j.success ? (target.active ? `${target.name} suspendu : il ne peut plus se connecter.` : `${target.name} réactivé.`) : "Action impossible.");
      await loadServerTeam();
      return;
    }
    if (id.startsWith("srv_i_")) return;
    if (target?.role === "owner" || isOwnerEmail(target?.email)) {
      showToast("Action refusée : Le propriétaire ne peut pas être suspendu.");
      return;
    }

    setTeam((prev) => {
      const updated = prev.map((m) => {
        if (m.id === id) {
          const newStatus = !m.active;
          showToast(
            newStatus
              ? `Compte de ${m.name} réactivé avec succès !`
              : `Membre ${m.name} suspendu (toutes les sessions ont été révoquées).`
          );
          return { ...m, active: newStatus };
        }
        return m;
      });
      if (typeof window !== "undefined") {
        const userEmail = localStorage.getItem("novika_user_email");
        if (userEmail && userEmail !== "demo@novika.com") {
          localStorage.setItem(`novika_custom_team_${userEmail}`, JSON.stringify(updated));
        }
      }
      return updated;
    });
  };

  const handleChangeMemberRole = (id: string, newRole: UserRole) => {
    const target = team.find((m) => m.id === id);
    if (target?.role === "owner" || isOwnerEmail(target?.email)) {
      showToast("Action refusée : Le rôle du propriétaire est inaltérable.");
      return;
    }

    setTeam((prev) => {
      const updated = prev.map((m) => {
        if (m.id === id) {
          showToast(`Rôle de ${m.name} modifié : ${USER_ROLE_LABELS[newRole]}`);
          return { ...m, role: newRole };
        }
        return m;
      });
      if (typeof window !== "undefined") {
        const userEmail = localStorage.getItem("novika_user_email");
        if (userEmail && userEmail !== "demo@novika.com") {
          localStorage.setItem(`novika_custom_team_${userEmail}`, JSON.stringify(updated));
        }
      }
      return updated;
    });
  };

  const handleCopyInviteLink = (member: TeamMember) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://www.oppskelio.com";
    if (!member.inviteLink) {
      showToast("Le lien n'est affiché qu'à la création. Annulez cette invitation puis recréez-la pour obtenir un nouveau lien.");
      return;
    }
    const link = member.inviteLink;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(link);
    }
    showToast(`Lien d'invitation copié (valable 7 jours) ! Prêt pour WhatsApp ou e-mail.`);
  };

  const handleDeleteMember = async (id: string) => {
    if (id.startsWith("srv_i_")) {
      if (!confirm("Annuler cette invitation ? Le lien ne fonctionnera plus.")) return;
      await fetch(`/api/team/invitations?store=${encodeURIComponent(storeSlug)}&id=${id.slice(6)}`, { method: "DELETE" });
      showToast("Invitation annulée.");
      await loadServerTeam();
      return;
    }
    if (id.startsWith("srv_m_")) {
      showToast("Pour retirer l'accès d'un membre, utilisez « Suspendre » : son historique est conservé.");
      return;
    }
    const target = team.find((m) => m.id === id);
    if (target?.role === "owner" || isOwnerEmail(target?.email)) {
      showToast("Action refusée : Le propriétaire ne peut pas être retiré de l'équipe.");
      return;
    }

    if (confirm("Voulez-vous retirer ce membre de l'équipe ? Note : l'historique de ses commandes est intégralement conservé.")) {
      setTeam((prev) => prev.filter((m) => m.id !== id));
      showToast("Membre retiré de l'équipe (historique des commandes conservé).");
    }
  };

  const roleBadge = (role: UserRole) => {
    switch (role) {
      case "owner":
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#1F3A26] text-white">Propriétaire</span>;
      case "admin":
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-900 border border-purple-200">Administrateur</span>;
      case "closer":
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-900 border border-blue-200">Closeur(se)</span>;
      case "rider":
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-200">Livreur</span>;
      case "agency":
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-900 border border-emerald-200">Agence de livraison</span>;
    }
  };

  const filteredTeam = team.filter((member) => {
    if (teamFilterRole !== "all" && member.role !== teamFilterRole) return false;
    if (teamSearch.trim()) {
      const q = teamSearch.toLowerCase();
      return (
        member.name.toLowerCase().includes(q) ||
        member.email.toLowerCase().includes(q) ||
        member.phone.includes(q) ||
        (member.agencyName && member.agencyName.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const handleSelectTab = (
    tabId: "profile" | "general" | "whatsapp" | "pixels" | "notifications" | "team"
  ) => {
    setActiveTab(tabId);
    setIsDropdownOpen(false);
    if (typeof window !== "undefined") {
      const slugSegment = tabId === "team" ? "equipe" : tabId;
      window.history.pushState(null, "", `/app/${storeSlug}/reglages/${slugSegment}`);
    }
  };

  const SECTIONS = [
    {
      id: "general" as const,
      label: "Général",
      description: "Options globales et boutique",
      icon: Store,
    },
    {
      id: "profile" as const,
      label: "Profil",
      description: "Identité et identifiants",
      icon: User,
    },
    {
      id: "team" as const,
      label: "Équipe",
      description: "Membres, rôles et horaires",
      icon: Users,
      badge: team.length,
    },
    {
      id: "whatsapp" as const,
      label: "WhatsApp",
      description: "Modèles et numéros relance",
      icon: MessageCircle,
    },
    {
      id: "notifications" as const,
      label: "Notifications",
      description: "Alertes sonores et push",
      icon: Bell,
    },
    {
      id: "pixels" as const,
      label: "Pixels & Analytics",
      description: "Meta CAPI, TikTok et GA4",
      icon: Activity,
    },
    {
      id: "domaines" as const,
      label: "Domaines",
      description: "Noms de domaine et DNS Vercel",
      icon: Globe2,
      href: `/app/${storeSlug}/reglages/domaines`,
      isExternalRoute: true,
    },
    {
      id: "boutiques" as const,
      label: "Toutes les boutiques",
      description: "Multi-boutiques & métriques",
      icon: Building2,
      href: `/app/${storeSlug}/reglages/boutiques`,
      isExternalRoute: true,
    },
    {
      id: "facturation" as const,
      label: "Facturation & Quotas",
      description: "Abonnement et limites",
      icon: CreditCard,
      href: `/app/${storeSlug}/reglages/facturation`,
      isExternalRoute: true,
    },
    {
      id: "claude" as const,
      label: "Connecter à Claude",
      description: "Interroger la boutique depuis Claude",
      icon: Sparkles,
      href: `/app/${storeSlug}/reglages/claude`,
      isExternalRoute: true,
    },
  ];

  return (
    <div className="space-y-6 pb-24">
      {/* Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 rounded-2xl bg-[#1F3A26] text-[#FAF8F5] px-4 py-2.5 text-xs font-semibold shadow-2xl flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* En-tête */}
      <div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-[#666660]">
            Configuration de la Plateforme
          </span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-[#111111] tracking-tight">
          Réglages & Équipe
        </h1>
        <p className="text-xs text-[#666660] mt-0.5">
          Gérez votre profil, vos intégrations WhatsApp & Meta Pixel, et vos rôles d'accès.
        </p>
      </div>

      {/* ======================================================== */}
      {/* NAVIGATION DES RÉGLAGES (Prompt 05-R) */}
      {/* Desktop/tablette : grille 4 col / 3 col */}
      {/* Mobile : cadre déroulant pleine largeur */}
      {/* ======================================================== */}

      {/* 1. Cadre déroulant mobile (< 640px) */}
      <div className="sm:hidden relative">
        <label className="block text-xs font-bold text-[#666660] mb-1.5">
          Section des réglages
        </label>
        <button
          type="button"
          id="btn-settings-dropdown-trigger"
          onClick={() => setIsDropdownOpen((v) => !v)}
          aria-expanded={isDropdownOpen}
          aria-haspopup="listbox"
          className="w-full flex items-center justify-between p-3.5 rounded-2xl border-2 border-[#111111] bg-[#FAF8F5] text-left shadow-2xs cursor-pointer min-h-[56px]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#1F3A26] text-white flex items-center justify-center shrink-0">
              {React.createElement(
                SECTIONS.find((s) => s.id === activeTab)?.icon || Store,
                { className: "h-5 w-5" }
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-black text-[#111111] truncate">
                  {SECTIONS.find((s) => s.id === activeTab)?.label}
                </span>
                {SECTIONS.find((s) => s.id === activeTab)?.badge !== undefined && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-black/[0.08] text-[#111111]">
                    {SECTIONS.find((s) => s.id === activeTab)?.badge}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#666660] truncate">
                {SECTIONS.find((s) => s.id === activeTab)?.description}
              </p>
            </div>
          </div>
          <ChevronDown
            className={cn(
              "h-5 w-5 text-[#666660] shrink-0 transition-transform",
              isDropdownOpen && "rotate-180"
            )}
          />
        </button>

        {isDropdownOpen && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/20"
              onClick={() => setIsDropdownOpen(false)}
            />
            <div
              role="listbox"
              id="settings-dropdown-menu"
              className="absolute left-0 right-0 top-full mt-2 z-50 bg-[#FAF8F5] rounded-2xl border-2 border-black/[0.15] shadow-2xl p-2 space-y-1 max-h-[380px] overflow-y-auto"
            >
              {SECTIONS.map((sec) => {
                const Icon = sec.icon;
                const isActive = activeTab === sec.id;
                if (sec.isExternalRoute) {
                  return (
                    <Link
                      key={sec.id}
                      href={sec.href!}
                      onClick={() => setIsDropdownOpen(false)}
                      className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-black/[0.05] transition-colors text-left min-h-[44px]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon className="h-4 w-4 text-[#666660] shrink-0" />
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-[#111111] block truncate">
                            {sec.label}
                          </span>
                          <span className="text-[10px] text-[#666660] block truncate">
                            {sec.description}
                          </span>
                        </div>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 text-[#888880] shrink-0" />
                    </Link>
                  );
                }

                return (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => handleSelectTab(sec.id as any)}
                    className={cn(
                      "w-full flex items-center justify-between p-3 rounded-xl transition-colors text-left min-h-[44px] cursor-pointer",
                      isActive
                        ? "bg-[#1F3A26] text-white"
                        : "hover:bg-black/[0.05] text-[#111111]"
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0",
                          isActive ? "text-white" : "text-[#666660]"
                        )}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={cn(
                              "text-xs font-bold truncate",
                              isActive ? "text-white" : "text-[#111111]"
                            )}
                          >
                            {sec.label}
                          </span>
                          {sec.badge !== undefined && (
                            <span
                              className={cn(
                                "px-1.5 py-0.2 rounded-full text-[9px] font-black",
                                isActive
                                  ? "bg-white/20 text-white"
                                  : "bg-black/[0.08] text-[#111111]"
                              )}
                            >
                              {sec.badge}
                            </span>
                          )}
                        </div>
                        <span
                          className={cn(
                            "text-[10px] block truncate",
                            isActive ? "text-white/70" : "text-[#666660]"
                          )}
                        >
                          {sec.description}
                        </span>
                      </div>
                    </div>
                    {isActive && <Check className="h-4 w-4 text-emerald-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* 2. Grille de cases sur Tablette & Ordinateur (>= 640px) */}
      <div className="hidden sm:grid sm:grid-cols-3 lg:grid-cols-4 gap-2.5 w-full">
        {SECTIONS.map((sec) => {
          const Icon = sec.icon;
          const isActive = activeTab === sec.id;
          if (sec.isExternalRoute) {
            return (
              <Link
                key={sec.id}
                id={`settings-tab-${sec.id}`}
                href={sec.href!}
                className="group p-3 rounded-2xl border border-black/[0.08] bg-[#FAF8F5] hover:border-black/20 hover:bg-black/[0.02] transition-all flex flex-col justify-between min-h-[64px] shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className="h-4 w-4 text-[#666660] group-hover:text-[#111111] shrink-0" />
                    <span className="text-xs font-bold text-[#111111] truncate">{sec.label}</span>
                  </div>
                  <ArrowRight className="h-3 w-3 text-[#888880] group-hover:translate-x-0.5 transition-transform shrink-0" />
                </div>
                <p className="text-[10px] text-[#666660] truncate mt-1">{sec.description}</p>
              </Link>
            );
          }

          return (
            <button
              key={sec.id}
              type="button"
              id={`settings-tab-${sec.id}`}
              onClick={() => handleSelectTab(sec.id as any)}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "p-3 rounded-2xl text-left transition-all flex flex-col justify-between min-h-[64px] cursor-pointer shadow-2xs",
                isActive
                  ? "bg-[#1F3A26] text-[#FAF8F5] border-2 border-[#111111] shadow-xs"
                  : "bg-[#FAF8F5] text-[#111111] border border-black/[0.08] hover:border-black/20 hover:bg-black/[0.02]"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      isActive ? "text-[#FAF8F5]" : "text-[#666660]"
                    )}
                  />
                  <span
                    className={cn(
                      "text-xs font-bold truncate",
                      isActive ? "text-white" : "text-[#111111]"
                    )}
                  >
                    {sec.label}
                  </span>
                </div>
                {sec.badge !== undefined && (
                  <span
                    className={cn(
                      "px-1.5 py-0.2 rounded-full text-[9px] font-black shrink-0",
                      isActive ? "bg-white/20 text-white" : "bg-black/[0.08] text-[#111111]"
                    )}
                  >
                    {sec.badge}
                  </span>
                )}
              </div>
              <p
                className={cn(
                  "text-[10px] truncate mt-1",
                  isActive ? "text-white/70" : "text-[#666660]"
                )}
              >
                {sec.description}
              </p>
            </button>
          );
        })}
      </div>

      {/* 1. ONGLET GÉNÉRAL */}
      {activeTab === "general" && (
        <div className="max-w-3xl space-y-6">
          {/* Règle Prompt 05-N : Carte de redirection vers l'éditeur de vitrine */}
          <div className="rounded-[24px] border border-black/[0.08] bg-[#FAF8F5] p-6 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Store className="h-4 w-4 text-[#C2410C]" />
                  <h2 className="text-xs font-bold text-[#111111]">
                    Informations de la boutique
                  </h2>
                </div>
                <p className="text-xs text-[#666660] max-w-xl">
                  Le nom commercial, le logo, la description et le pays principal de la vitrine se gèrent désormais directement dans l&apos;<strong>Éditeur de boutique</strong> avec aperçu en direct de votre vitrine.
                </p>
              </div>
              <Link
                id="link-goto-storefront-info"
                href={`/app/${storeSlug}/boutique-en-ligne?tab=info`}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1F3A26] text-[#FAF8F5] text-xs font-bold hover:bg-[#162B1C] transition-all shadow-xs shrink-0 cursor-pointer"
              >
                <span>Modifier les informations</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* 2. ONGLET PROFIL */}
      {activeTab === "profile" && (
        <div className="max-w-2xl space-y-6">
          <div className="rounded-[24px] border border-black/[0.08] bg-[#FAF8F5] p-6 shadow-2xs space-y-4">
            <h2 className="text-xs font-bold text-[#111111]">Votre compte</h2>
            <dl className="space-y-3.5 text-xs">
              <div>
                <dt className="block font-semibold text-[#111111] mb-1">Adresse email de connexion</dt>
                <dd className="w-full p-2.5 rounded-xl border border-black/[0.08] bg-white text-[#111111] font-bold break-all">
                  {sessionEmail || "Chargement…"}
                </dd>
              </div>
              <div>
                <dt className="block font-semibold text-[#111111] mb-1">Rôle sur le compte</dt>
                <dd className="p-2.5 rounded-xl bg-black/[0.04] text-[#111111] font-bold">
                  {sessionRole ? USER_ROLE_LABELS[sessionRole as UserRole] || sessionRole : "Chargement…"}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-[24px] border border-black/[0.08] bg-[#FAF8F5] p-6 shadow-2xs space-y-3">
            <h2 className="text-xs font-bold text-[#111111] flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#C2410C]" />
              <span>Sécurité</span>
            </h2>
            <p className="text-xs text-[#666660]">
              Si vous avez connecté votre compte sur un appareil qui ne vous appartient pas, déconnectez tous les appareils : vous devrez vous reconnecter partout.
            </p>
            <button
              type="button"
              id="btn-logout-all-sessions"
              onClick={handleLogoutAllSessions}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-black/[0.12] bg-white text-xs font-bold text-[#111111] hover:bg-[#FAF8F5] cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Déconnecter tous les appareils</span>
            </button>
          </div>
        </div>
      )}

      {/* 3. ONGLET WHATSAPP */}
      {activeTab === "whatsapp" && (
        <form onSubmit={handleSaveWhatsApp} className="max-w-3xl space-y-6">
          <div className="rounded-[24px] border border-black/[0.08] bg-[#FAF8F5] p-6 shadow-2xs space-y-4">
            <h2 className="text-xs font-bold text-[#111111]">Numéro WhatsApp de la boutique</h2>
            <p className="text-xs text-[#666660]">
              Ce numéro s&apos;affiche sur votre vitrine (boutons de contact, page de confirmation). Écrivez-le avec l&apos;indicatif du pays, par exemple +228 90 00 00 00.
            </p>
            <div className="text-xs">
              <label htmlFor="wa-number" className="block font-semibold text-[#111111] mb-1">
                Numéro WhatsApp de support et de vente
              </label>
              <input
                id="wa-number"
                type="tel"
                inputMode="tel"
                value={waNumber}
                onChange={(e) => setWaNumber(e.target.value)}
                disabled={waLoading}
                placeholder="+228 90 00 00 00"
                className="w-full p-2.5 rounded-xl border border-black/[0.08] bg-white text-[#111111] font-mono focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A26]/40 disabled:opacity-60"
              />
            </div>
          </div>

          <div className="rounded-[24px] border border-black/[0.08] bg-[#FAF8F5] p-6 shadow-2xs space-y-4">
            <h2 className="text-xs font-bold text-[#111111]">Messages WhatsApp des closeuses</h2>
            <p className="text-xs text-[#666660]">
              Ces messages sont proposés aux closeuses et aux livreurs quand ils écrivent au client. Variables disponibles :{" "}
              {WA_VARIABLES.map((v) => (
                <code key={v} className="mr-1 rounded bg-white px-1.5 py-0.5 border border-black/[0.08]">{v}</code>
              ))}
            </p>
            <div className="space-y-4 text-xs">
              {WA_TEMPLATE_KEYS.map((k) => (
                <div key={k}>
                  <label htmlFor={`wa-tpl-${k}`} className="block font-semibold text-[#111111] mb-0.5">
                    {WA_TEMPLATE_LABELS[k].title}
                  </label>
                  <p className="text-[11px] text-[#666660] mb-1">{WA_TEMPLATE_LABELS[k].hint}</p>
                  <textarea
                    id={`wa-tpl-${k}`}
                    rows={3}
                    maxLength={WA_TEMPLATE_MAX}
                    value={waTemplates[k]}
                    disabled={waLoading}
                    onChange={(e) => setWaTemplates((prev) => ({ ...prev, [k]: e.target.value }))}
                    className="w-full p-2.5 rounded-xl border border-black/[0.08] bg-white text-[#111111] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F3A26]/40 disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setWaTemplates((prev) => ({ ...prev, [k]: DEFAULT_WA_TEMPLATES[k] }))}
                    className="mt-1 text-[11px] font-semibold text-[#1F3A26] underline underline-offset-2 cursor-pointer"
                  >
                    Remettre le message d&apos;origine
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="sticky bottom-0 z-20 -mx-1 flex justify-end rounded-2xl border border-black/10 bg-white/95 px-3 py-3 backdrop-blur-sm sm:mx-0">
            <button
              type="submit"
              disabled={waLoading || waSaving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1F3A26] text-[#FAF8F5] text-xs font-bold hover:bg-[#162B1C] transition-all shadow-sm cursor-pointer disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              <span>{waSaving ? "Enregistrement…" : "Enregistrer"}</span>
            </button>
          </div>
        </form>
      )}

      {/* 4. ONGLET PIXELS & ANALYTICS */}
      {activeTab === "pixels" && (
        <div className="max-w-3xl space-y-6">
          <div className="rounded-[24px] border border-black/[0.08] bg-[#FAF8F5] p-6 shadow-2xs space-y-4">
            <h2 className="text-xs font-bold text-[#111111]">
              Tracking Pixels & Conversions API
            </h2>
            <p className="text-xs text-[#666660]">
              Suivez chaque commande envoyée depuis votre vitrine et optimisez vos campagnes Meta Ads pour le paiement à la livraison (COD).
            </p>

            <div className="space-y-4 text-xs">
              {/* Télémétrie Vue en direct (sans cookie ni IP stockée) */}
              <div className="p-4 rounded-2xl bg-white border border-black/[0.06] space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-[#111111]">Télémétrie & Vue en direct</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                      Sans cookie ni IP
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-[#666660]">
                  Actif en permanence : permet d'afficher les visiteurs simultanés sur le globe 3D et dans la section Stats › En direct. Un signal anonyme est transmis toutes les 30 secondes depuis la vitrine.
                </p>
                <div className="p-3 rounded-xl bg-[#FAF8F5] border border-black/[0.06] text-[11px] text-[#666660] space-y-1">
                  <p className="font-semibold text-[#111111]">Avertissement juridique &amp; Respect de la vie privée :</p>
                  <p>
                    Cette collecte s'exécute avec un identifiant aléatoire stocké uniquement en mémoire volatile (aucun cookie persistant, aucun stockage local). L'adresse IP du client est immédiatement jetée après déduction du pays via les en-têtes d'infrastructure et n'est jamais journalisée ni enregistrée dans une base de données.
                  </p>
                </div>
              </div>

              {/* Section Pixels Facebook (Meta) - Prompt 05-Px */}
              <div id="section-meta-pixels" className="p-5 rounded-2xl bg-white border border-black/[0.08] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-black/[0.06] pb-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-[#111111]">Pixels Facebook (Meta)</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800">
                        Jusqu'à 3 pixels
                      </span>
                      <span className="text-[11px] font-semibold text-[#888880]">
                        ({shopPixels.length}/3 configurés)
                      </span>
                    </div>
                    <p className="text-[11px] text-[#666660]">
                      Associez jusqu'à 3 pixels Meta à cette boutique. Chaque pixel peut être actif sur toute la vitrine ou restreint à des produits spécifiques pour isoler vos campagnes publicitaires.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {shopPixels.length >= 3 ? (
                      <div className="text-right">
                        <button
                          type="button"
                          id="btn-add-meta-pixel"
                          disabled
                          className="px-3.5 py-2 rounded-xl bg-black/[0.06] text-[#888880] text-xs font-bold cursor-not-allowed flex items-center gap-1.5"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Ajouter un pixel</span>
                        </button>
                        <span id="max-pixels-warning-text" className="block text-[10px] text-amber-700 font-semibold mt-1">
                          Maximum 3 pixels par boutique
                        </span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        id="btn-add-meta-pixel"
                        onClick={handleOpenAddPixel}
                        disabled={!canManagePixels(currentUserRole)}
                        className="px-3.5 py-2 rounded-xl bg-[#1F3A26] text-[#FAF8F5] text-xs font-bold hover:bg-[#162B1C] transition-all shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Ajouter un pixel</span>
                      </button>
                    )}
                  </div>
                </div>

                {!canManagePixels(currentUserRole) && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>Mode consultation (Manager) : Seuls les administrateurs propriétaires et co-administrateurs peuvent ajouter, modifier ou supprimer des pixels.</span>
                  </div>
                )}

                {/* Événements envoyés à Meta selon le mode de paiement */}
                <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-black/[0.06] space-y-3">
                  <div>
                    <p className="font-bold text-xs text-[#111111]">Ce que Meta reçoit selon le mode de paiement</p>
                    <p className="text-[11px] text-[#666660]">
                      Le navigateur et le serveur envoient le même identifiant d'événement (<code>event_id</code>) : Meta compte chaque commande une seule fois.
                    </p>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label htmlFor="select-pixel-prepaid" className="block font-bold text-xs text-[#111111]">
                        Achat direct sur le site (payé avant l'envoi)
                      </label>
                      <select
                        id="select-pixel-prepaid"
                        value={prepaidWhenDraft}
                        onChange={(e) => setPrepaidWhenDraft(e.target.value as PurchaseWhen)}
                        disabled={!canManagePixels(currentUserRole)}
                        className="w-full px-3 py-2 rounded-xl border border-black/[0.1] bg-white text-xs font-bold text-[#111111] focus:outline-none cursor-pointer"
                      >
                        <option value="on_order">Purchase dès la commande (recommandé)</option>
                        <option value="order_and_delivery">Purchase à la commande ET Purchase à la livraison réelle</option>
                        <option value="on_delivery">Lead à la commande, Purchase à la livraison</option>
                      </select>
                      <p className="text-[11px] text-[#666660]">Commandes des zones où le client règle avant l'expédition (Mobile Money).</p>
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="select-pixel-cod" className="block font-bold text-xs text-[#111111]">
                        Paiement à la livraison
                      </label>
                      <select
                        id="select-pixel-cod"
                        value={codWhenDraft}
                        onChange={(e) => setCodWhenDraft(e.target.value as PurchaseWhen)}
                        disabled={!canManagePixels(currentUserRole)}
                        className="w-full px-3 py-2 rounded-xl border border-black/[0.1] bg-white text-xs font-bold text-[#111111] focus:outline-none cursor-pointer"
                      >
                        <option value="on_order">Purchase dès la commande</option>
                        <option value="order_and_delivery">Purchase à la commande ET Purchase à la livraison réelle</option>
                        <option value="on_delivery">Lead à la commande, Purchase quand la commande est livrée</option>
                        <option value="lead_only">Lead à la commande seulement (aucun Purchase)</option>
                      </select>
                      <p className="text-[11px] text-[#666660]">
                        « À la livraison » ne compte que les achats réellement encaissés. Il faut activer l'API Conversions et enregistrer son jeton sur le pixel.
                      </p>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => void handleSaveOrderEvent()}
                      disabled={!canManagePixels(currentUserRole) || pixelSaving}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1F3A26] text-[#FAF8F5] text-xs font-bold cursor-pointer disabled:opacity-40"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{pixelSaving ? "Enregistrement…" : "Enregistrer"}</span>
                    </button>
                  </div>
                </div>

                {/* Liste des pixels configurés */}
                <div className="space-y-3">
                  {shopPixels.length === 0 ? (
                    <div className="p-6 rounded-xl border border-dashed border-black/[0.1] text-center text-[#888880] text-xs">
                      Aucun pixel configuré pour cette boutique. Cliquez sur « Ajouter un pixel » ci-dessus.
                    </div>
                  ) : (
                    shopPixels.map((pix) => {
                      const feedback = pixelTestFeedbacks[pix.id];
                      return (
                        <div
                          key={pix.id}
                          id={`meta-pixel-card-${pix.id}`}
                          className="p-4 rounded-xl border border-black/[0.08] bg-[#FAF8F5]/60 hover:bg-[#FAF8F5] transition-all space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-xs text-[#111111]">{pix.name}</span>
                                {pix.isActive ? (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 flex items-center gap-1">
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 animate-pulse" />
                                    Actif
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-black/[0.08] text-[#666660]">
                                    Inactif
                                  </span>
                                )}
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-900 border border-amber-200">
                                  En attente de consentement
                                </span>
                              </div>
                              <div className="flex items-center gap-3 text-[11px] text-[#666660]">
                                <span>ID : <strong className="font-mono text-[#111111]">{pix.pixelId}</strong></span>
                                <span>•</span>
                                <span>
                                  {pix.applyToAllProducts
                                    ? "Toute la boutique"
                                    : `Limité à ${pix.productIds.length} produit(s)`}
                                </span>
                                <span>•</span>
                                <span>
                                  {pix.capiEnabled
                                    ? "API Conversions active"
                                    : "Navigateur seul"}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {/* Toggle Actif / Inactif */}
                              <button
                                type="button"
                                id={`toggle-pixel-active-${pix.id}`}
                                onClick={() => handleTogglePixelActive(pix)}
                                disabled={!canManagePixels(currentUserRole)}
                                className={cn(
                                  "px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer",
                                  pix.isActive
                                    ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                                    : "bg-black/[0.08] text-[#666660] hover:bg-black/[0.12]"
                                )}
                              >
                                {pix.isActive ? "Activé" : "Désactivé"}
                              </button>

                              {/* Modifier */}
                              <button
                                type="button"
                                id={`btn-edit-pixel-${pix.id}`}
                                onClick={() => handleOpenEditPixel(pix)}
                                disabled={!canManagePixels(currentUserRole)}
                                className="p-1.5 rounded-lg border border-black/[0.08] bg-white text-[#666660] hover:text-[#111111] transition-all cursor-pointer"
                                title="Modifier ce pixel"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </button>

                              {/* Tester mon pixel */}
                              <button
                                type="button"
                                id={`btn-test-pixel-${pix.id}`}
                                onClick={() => handleTestPixel(pix)}
                                disabled={isTestingPixelId === pix.id}
                                className="px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 text-blue-800 text-[11px] font-bold hover:bg-blue-100 transition-all flex items-center gap-1 cursor-pointer"
                              >
                                {isTestingPixelId === pix.id ? "Test en cours..." : "Tester mon pixel"}
                              </button>

                              {/* Supprimer */}
                              <button
                                type="button"
                                id={`btn-delete-pixel-${pix.id}`}
                                onClick={() => setPixelDeletingId(pix.id)}
                                disabled={!canManagePixels(currentUserRole)}
                                className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 transition-all cursor-pointer"
                                title="Supprimer ce pixel"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Résultat du test direct */}
                          {feedback && (
                            <div
                              id={`pixel-test-result-${pix.id}`}
                              className={cn(
                                "p-3 rounded-xl border text-xs space-y-1",
                                feedback.success
                                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                                  : "bg-rose-50 border-rose-200 text-rose-900"
                              )}
                            >
                              <div className="flex items-center gap-1.5 font-bold">
                                {feedback.success ? (
                                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                ) : (
                                  <AlertCircle className="h-4 w-4 text-rose-600" />
                                )}
                                <span>{feedback.message}</span>
                              </div>
                              {feedback.fbTraceId && (
                                <p className="text-[11px] font-mono text-[#666660]">
                                  Trace ID : {feedback.fbTraceId}
                                </p>
                              )}
                              {feedback.testUrl && (
                                <a
                                  href={feedback.testUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:underline pt-0.5"
                                >
                                  <span>Voir les événements dans Meta Events Manager</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Lien d'aide */}
                <div className="pt-2 border-t border-black/[0.04] flex items-center justify-between text-[11px] text-[#666660]">
                  <div className="flex items-center gap-1.5">
                    <HelpCircle className="h-3.5 w-3.5 text-[#888880]" />
                    <span id="link-meta-pixel-help">
                      <strong>Où trouver mon ID de pixel ?</strong> Rendez-vous dans votre Gestionnaire d'événements Meta › Paramètres › ID du jeu de données (15 ou 16 chiffres).
                    </span>
                  </div>
                  <a
                    href="https://business.facebook.com/events_manager2"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-700 font-bold hover:underline inline-flex items-center gap-1 shrink-0 ml-2"
                  >
                    <span>Ouvrir Meta Events Manager</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. ONGLET NOTIFICATIONS */}
      {activeTab === "notifications" && (
        <form onSubmit={handleSaveNotifications} className="max-w-2xl space-y-6">
          <div className="rounded-[24px] border border-black/[0.08] bg-[#FAF8F5] p-6 shadow-2xs space-y-4">
            <h2 className="text-xs font-bold text-[#111111]">
              Alertes & Notifications en Temps Réel
            </h2>

            <div className="space-y-3 text-xs">
              <div className="p-4 rounded-xl bg-white border border-black/[0.06] space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-[#111111] block">Son de nouvelle commande</span>
                    <span className="text-[10px] text-[#888880]">
                      S&apos;applique à cet appareil. Un seul son à la fois, même si plusieurs commandes arrivent ensemble.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    id="sound-new-order-toggle"
                    checked={soundOnNewOrder}
                    onChange={(e) => {
                      setSoundOnNewOrder(e.target.checked);
                    }}
                    className="h-4 w-4 accent-[#111111] cursor-pointer"
                  />
                </div>

                <div className="pt-2 border-t border-black/[0.04] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FAF8F5] p-2.5 rounded-lg">
                  <div>
                    <span className="font-bold text-[#111111] block">Alerte sur le téléphone</span>
                    <span className="text-[10px] text-[#888880]">
                      Envoie une vraie notification à vos appareils, comme une nouvelle commande, même écran verrouillé.
                    </span>
                  </div>
                  <button
                    type="button"
                    id="test-push-btn"
                    onClick={async () => {
                      const r = await sendTestAlert(storeSlug);
                      showToast(r.message);
                    }}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1F3A26] text-[#FAF8F5] text-[11px] font-bold hover:bg-[#162B1C] cursor-pointer shadow-2xs"
                  >
                    Tester l&apos;alerte
                  </button>
                </div>

                {soundOnNewOrder && (
                  <div className="pt-2 border-t border-black/[0.04] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FAF8F5] p-2.5 rounded-lg">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        id="test-order-sound-btn"
                        onClick={async () => {
                          const played = await testOrderSound();
                          if (played) {
                            showToast("Son joué avec succès !");
                          } else {
                            showToast("Cliquez pour autoriser la lecture audio.");
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#1F3A26] text-[#FAF8F5] text-[11px] font-bold hover:bg-[#162B1C] cursor-pointer shadow-2xs"
                      >
                        <Play className="h-3 w-3" />
                        <span>Tester le son</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="sticky bottom-0 z-20 -mx-1 flex justify-end rounded-2xl border border-black/10 bg-white/95 px-3 py-3 backdrop-blur-sm sm:mx-0">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1F3A26] text-[#FAF8F5] text-xs font-bold hover:bg-[#162B1C] transition-all shadow-sm cursor-pointer"
            >
              <Save className="h-4 w-4" />
              <span>Enregistrer</span>
            </button>
          </div>
        </form>
      )}

      {/* 6. ONGLET ÉQUIPE (5 RÔLES : PROPRIÉTAIRE, ADMINISTRATEUR, CLOSEUSE, LIVREUR, AGENCE) */}
      {activeTab === "team" && (
        <div className="space-y-6">
          <div className="rounded-[24px] border border-black/[0.08] bg-[#FAF8F5] p-5 sm:p-6 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-[#111111]">
                  Membres & Rôles de l'Équipe (Permissions RLS)
                </h2>
                <p className="text-xs text-[#666660]">
                  Gérez les permissions strictes : Propriétaire, Administrateur, Closeuse WhatsApp, Livreur ou Agence de livraison.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Link
                  href={`/app/${storeSlug}/reglages/equipe/closeuses`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-black/[0.1] text-[#111111] text-xs font-bold hover:bg-black/[0.04] transition-all shadow-2xs"
                >
                  <span>Closeuses & commissions</span>
                </Link>

                <button
                  type="button"
                  onClick={() => setShowAddMemberModal(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#1F3A26] text-[#FAF8F5] text-xs font-bold hover:bg-[#162B1C] transition-all shadow-sm cursor-pointer self-start sm:self-auto"
                >
                  <Plus className="h-4 w-4" />
                  <span>Inviter un collaborateur</span>
                </button>
              </div>
            </div>

            {/* Notice RLS Sécurité & Isolement des coûts */}
            <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200/70 text-xs text-amber-950 space-y-1 leading-relaxed">
              <div className="flex items-center gap-2 font-black text-[#111111]">
                <Shield className="h-4 w-4 text-amber-700" />
                <span>Politiques de Sécurité RLS actives :</span>
              </div>
              <ul className="list-disc pl-5 space-y-0.5 text-[11px] text-[#555550]">
                <li><strong>Closeuse :</strong> voit uniquement ses commandes assignées ou de son pays. Interdiction de marquer Livrée. Données financières masquées.</li>
                <li><strong>Livreur :</strong> voit uniquement ses livraisons assignées, son adresse et les espèces à encaisser. Total espèces à reverser en direct.</li>
                <li><strong>Agence de livraison :</strong> répartit les courses à ses propres livreurs, suit son taux de livraison % et ses reversements d'espèces.</li>
                <li><strong>Propriétaire / Admin :</strong> accès complet, assignation closeuses/livreurs, validation des reversements et gestion des tarifs.</li>
              </ul>
            </div>

            {/* Filtres par Rôle & Recherche */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
                <button
                  type="button"
                  onClick={() => setTeamFilterRole("all")}
                  className={cn(
                    "px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap",
                    teamFilterRole === "all"
                      ? "bg-[#1F3A26] text-[#FAF8F5]"
                      : "bg-white text-[#666660] border border-black/[0.08]"
                  )}
                >
                  Tous ({team.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTeamFilterRole("owner")}
                  className={cn(
                    "px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap",
                    teamFilterRole === "owner"
                      ? "bg-[#1F3A26] text-[#FAF8F5]"
                      : "bg-white text-[#666660] border border-black/[0.08]"
                  )}
                >
                  Admin ({team.filter((m) => m.role === "owner" || m.role === "admin").length})
                </button>
                <button
                  type="button"
                  onClick={() => setTeamFilterRole("closer")}
                  className={cn(
                    "px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap",
                    teamFilterRole === "closer"
                      ? "bg-blue-600 text-white"
                      : "bg-white text-[#666660] border border-black/[0.08]"
                  )}
                >
                  Closeurs ({team.filter((m) => m.role === "closer").length})
                </button>
                <button
                  type="button"
                  onClick={() => setTeamFilterRole("rider")}
                  className={cn(
                    "px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap",
                    teamFilterRole === "rider"
                      ? "bg-amber-600 text-white"
                      : "bg-white text-[#666660] border border-black/[0.08]"
                  )}
                >
                  Livreurs ({team.filter((m) => m.role === "rider").length})
                </button>
                <button
                  type="button"
                  onClick={() => setTeamFilterRole("agency")}
                  className={cn(
                    "px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap",
                    teamFilterRole === "agency"
                      ? "bg-emerald-600 text-white"
                      : "bg-white text-[#666660] border border-black/[0.08]"
                  )}
                >
                  Agences ({team.filter((m) => m.role === "agency").length})
                </button>
              </div>

              <div className="relative w-full md:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#888880]" />
                <input
                  type="text"
                  value={teamSearch}
                  onChange={(e) => setTeamSearch(e.target.value)}
                  placeholder="Rechercher collaborateur, tél..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-black/[0.08] bg-white text-[#111111] focus:outline-none"
                />
              </div>
            </div>

            {/* Modal Ajout Membre */}
            {showAddMemberModal && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
                <div className="bg-[#FAF8F5] border border-black/[0.12] rounded-[24px] p-6 max-w-md w-full shadow-2xl space-y-4">
                  <h3 className="text-sm font-black text-[#111111]">
                    Inviter un nouveau collaborateur par lien
                  </h3>

                  {inviteResult ? (
                    <div className="space-y-3 text-xs">
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-800 font-semibold">
                        {inviteResult.emailSent
                          ? `Invitation envoyée par e-mail à ${inviteResult.email}.`
                          : "Invitation créée. Envoyez-lui le lien ci-dessous (valable 7 jours, à usage unique)."}
                      </div>
                      <input readOnly value={inviteResult.link} onFocus={(e) => e.currentTarget.select()} className="w-full p-2.5 rounded-xl border border-black/[0.08] bg-white text-[11px] font-mono text-[#111111]" />
                      <div className="grid grid-cols-3 gap-2">
                        <button type="button" onClick={() => { navigator.clipboard?.writeText(inviteResult.link); showToast("Lien copié."); }} className="px-3 py-2 rounded-xl bg-[#1F3A26] text-[#FAF8F5] font-bold">Copier</button>
                        <a
                          href={`mailto:${encodeURIComponent(inviteResult.email)}?subject=${encodeURIComponent("Invitation à rejoindre l'équipe")}&body=${encodeURIComponent(`Bonjour ${inviteResult.name},\n\nVoici votre lien pour activer votre accès (valable 7 jours) :\n${inviteResult.link}`)}`}
                          className="px-3 py-2 rounded-xl border border-black/[0.08] bg-white font-bold text-center text-[#111111]"
                        >E-mail</a>
                        <a
                          href={`https://wa.me/${inviteResult.phone.replace(/[^\d]/g, "")}?text=${encodeURIComponent(`Bonjour ${inviteResult.name}, voici votre lien pour rejoindre l'équipe (valable 7 jours) : ${inviteResult.link}`)}`}
                          target="_blank" rel="noopener noreferrer"
                          className="px-3 py-2 rounded-xl border border-black/[0.08] bg-white font-bold text-center text-[#111111]"
                        >WhatsApp</a>
                      </div>
                      <div className="pt-3 border-t border-black/[0.08] flex justify-end">
                        <button type="button" onClick={closeInviteModal} className="px-4 py-2 rounded-xl bg-[#1F3A26] text-[#FAF8F5] text-xs font-bold">Terminé</button>
                      </div>
                    </div>
                  ) : (
                  <form onSubmit={handleAddTeamMember} className="space-y-3 text-xs">
                    <div>
                      <label className="block font-semibold text-[#111111] mb-1">
                        Nom complet ou Raison sociale <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={newMemberName}
                        onChange={(e) => setNewMemberName(e.target.value)}
                        placeholder="Ex: Nom du membre ou Agence"
                        className="w-full p-2.5 rounded-xl border border-black/[0.08] bg-white text-[#111111] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block font-semibold text-[#111111] mb-1">
                          Pays d'affectation
                        </label>
                        <select
                          value={newMemberCountry}
                          onChange={(e: any) => setNewMemberCountry(e.target.value)}
                          className="w-full p-2.5 rounded-xl border border-black/[0.08] bg-white text-[#111111] focus:outline-none"
                        >
                          {ALL_AFRICAN_COUNTRIES.map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.flagEmoji} {c.name}
                            </option>
                          ))}
                          </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-[#111111] mb-1">
                          Rôle attribué <span className="text-rose-500">*</span>
                        </label>
                        <select
                          value={newMemberRole}
                          onChange={(e: any) => setNewMemberRole(e.target.value)}
                          className="w-full p-2.5 rounded-xl border border-black/[0.08] bg-white text-[#111111] focus:outline-none"
                        >
                          <option value="owner">Admin</option>
                          <option value="closer">Closer simple</option>
                          <option value="rider">Livreur de tournées</option>
                          <option value="agency">Agence de livraison partenaire</option>
                        </select>
                      </div>
                    </div>

                    {myShops.length > 1 && (
                      <div>
                        <label className="block font-semibold text-[#111111] mb-1">
                          Boutiques où ce collaborateur travaillera
                        </label>
                        <div className="space-y-1.5 rounded-xl border border-black/[0.08] bg-white p-2.5">
                          {myShops.map((sh) => {
                            const isCurrent = sh.slug === storeSlug;
                            const checked = isCurrent || inviteShops.includes(sh.slug);
                            return (
                              <label key={sh.slug} className="flex items-center gap-2 text-[#111111] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={isCurrent}
                                  onChange={(e) =>
                                    setInviteShops((prev) =>
                                      e.target.checked ? Array.from(new Set([...prev, sh.slug])) : prev.filter((x) => x !== sh.slug)
                                    )
                                  }
                                />
                                <span>{sh.name}{isCurrent ? " (boutique actuelle)" : ""}</span>
                              </label>
                            );
                          })}
                        </div>
                        <p className="text-[10px] text-[#888880] mt-1">Il n&apos;aura accès qu&apos;aux boutiques cochées, jamais aux autres.</p>
                      </div>
                    )}

                    <div>
                      <label className="block font-semibold text-[#111111] mb-1">
                        Téléphone WhatsApp pour invitation directe <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="tel"
                        required
                        value={newMemberPhone}
                        onChange={(e) => setNewMemberPhone(e.target.value)}
                        placeholder="+22507000000 ou +22890000000"
                        className="w-full p-2.5 rounded-xl border border-black/[0.08] bg-white text-[#111111] font-mono focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-[#111111] mb-1">
                        Email du collaborateur <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        value={newMemberEmail}
                        onChange={(e) => setNewMemberEmail(e.target.value)}
                        placeholder="collaborateur@gmail.com"
                        className="w-full p-2.5 rounded-xl border border-black/[0.08] bg-white text-[#111111] focus:outline-none"
                      />
                    </div>

                    {newMemberRole === "rider" && (
                      <div>
                        <label className="block font-semibold text-[#111111] mb-1">
                          Rattaché à une agence de livraison (optionnel)
                        </label>
                        <input
                          type="text"
                          value={newMemberAgency}
                          onChange={(e) => setNewMemberAgency(e.target.value)}
                          placeholder="Ex: Flash Colis Express ou Indépendant"
                          className="w-full p-2.5 rounded-xl border border-black/[0.08] bg-white text-[#111111] focus:outline-none"
                        />
                      </div>
                    )}

                    <div className="pt-3 border-t border-black/[0.08] flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={closeInviteModal}
                        className="px-3.5 py-2 rounded-xl border border-black/[0.08] bg-white text-xs font-bold text-[#111111] hover:bg-[#FAF8F5]"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        disabled={inviteBusy}
                        className="px-4 py-2 rounded-xl bg-[#1F3A26] text-[#FAF8F5] text-xs font-bold hover:bg-[#162B1C] disabled:opacity-60"
                      >
                        {inviteBusy ? "Envoi…" : "Envoyer l'invitation"}
                      </button>
                    </div>
                  </form>
                  )}
                </div>
              </div>
            )}

            {/* Liste des membres avec gestion des rôles et désactivation */}
            <div className="border border-black/[0.08] rounded-2xl bg-white overflow-hidden divide-y divide-black/[0.06] text-xs">
              {filteredTeam.map((member) => (
                <div
                  key={member.id}
                  className={cn(
                    "p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors",
                    member.active ? "hover:bg-black/[0.01]" : "bg-black/[0.02] opacity-75"
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-xl bg-[#1F3A26] text-white flex items-center justify-center font-bold text-xs shrink-0">
                      {member.role === "agency" ? (
                        <Building2 className="h-5 w-5 text-emerald-300" />
                      ) : member.role === "rider" ? (
                        <Bike className="h-5 w-5 text-amber-300" />
                      ) : (
                        member.name.charAt(0)
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#111111] text-sm">{member.name}</span>
                        {member.country && <CountryChip code={member.country} showName={false} />}
                        {roleBadge(member.role)}
                        {member.active ? (
                          <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                            Actif
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] text-[#666660] font-bold bg-neutral-200 px-2 py-0.5 rounded-full">
                            Désactivé (Historique préservé)
                          </span>
                        )}
                      </div>

                      <div className="text-[10px] text-[#888880] flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1">
                        <span>{member.email}</span>
                        <span>•</span>
                        <a
                          href={`https://wa.me/${member.phone.replace(/[^0-9]/g, "")}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono text-emerald-700 font-bold hover:underline flex items-center gap-1"
                        >
                          <MessageCircle className="h-3 w-3" />
                          <span>{member.phone}</span>
                        </a>
                        {member.agencyName && (
                          <>
                            <span>•</span>
                            <span className="text-[#111111] font-semibold">Agence : {member.agencyName}</span>
                          </>
                        )}
                        <span>•</span>
                        <span>Rejoint le {member.joinedAt}</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions Membre : Copier invitation, Changer de rôle, Activer/Désactiver */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-black/[0.06]">
                    {/* Bouton Copier le lien d'invitation */}
                    {!member.id.startsWith("srv_m_") && member.role !== "owner" && (
                    <button
                      type="button"
                      onClick={() => handleCopyInviteLink(member)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-black/[0.08] bg-[#FAF8F5] text-[11px] font-bold text-[#111111] hover:bg-black/5 cursor-pointer shadow-2xs"
                      title="Copier le lien d'invitation unique"
                    >
                      <Copy className="h-3.5 w-3.5 text-[#666660]" />
                      <span>Lien d'invitation</span>
                    </button>
                    )}

                    {/* Sélecteur Changement de Rôle */}
                    {member.role !== "owner" && !member.id.startsWith("srv_") && (
                      <select
                        value={member.role}
                        onChange={(e) => handleChangeMemberRole(member.id, e.target.value as UserRole)}
                        className="px-2.5 py-1.5 text-[11px] font-bold rounded-xl border border-black/[0.08] bg-white text-[#111111] focus:outline-none cursor-pointer"
                        title="Changer le rôle du collaborateur"
                      >
                        <option value="closer">Closeuse</option>
                        <option value="rider">Livreur</option>
                        <option value="agency">Agence</option>
                        <option value="admin">Admin</option>
                      </select>
                    )}

                    {/* Désactivation sans perte d'historique */}
                    {member.role !== "owner" && (
                      <button
                        type="button"
                        onClick={() => handleToggleMemberActive(member.id)}
                        className={cn(
                          "px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer border",
                          member.active
                            ? "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                            : "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                        )}
                        title={member.active ? "Désactiver l'accès sans perdre l'historique" : "Réactiver l'accès"}
                      >
                        {member.active ? "Désactiver" : "Réactiver"}
                      </button>
                    )}

                    {member.role !== "owner" && (
                      <button
                        type="button"
                        onClick={() => handleDeleteMember(member.id)}
                        className="p-1.5 rounded-xl border border-black/[0.08] text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Supprimer définitivement"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODALE AJOUT / MODIFICATION DE PIXEL META (Prompt 05-Px) */}
      {/* ======================================================== */}
      {isPixelModalOpen && (
        <div
          id="modal-meta-pixel"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in"
        >
          <div className="w-full max-w-lg rounded-3xl border border-black/[0.1] bg-white p-6 sm:p-7 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-black/[0.06] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#111111]">
                  {editingPixelInternalId ? "Modifier le pixel Meta" : "Ajouter un pixel Facebook (Meta)"}
                </h3>
                <p className="text-[11px] text-[#666660]">
                  Configurez l'identifiant et les options de diffusion pour cette boutique.
                </p>
              </div>
              <button
                type="button"
                id="btn-cancel-pixel-modal"
                onClick={() => setIsPixelModalOpen(false)}
                className="p-1.5 rounded-xl hover:bg-black/[0.05] text-[#888880] hover:text-[#111111] transition-all cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSavePixelModal} noValidate className="space-y-4 text-xs">
              {/* Nom interne */}
              <div>
                <label className="block font-bold text-[#111111] mb-1">
                  Nom interne du pixel *
                </label>
                <input
                  type="text"
                  id="input-pixel-modal-name"
                  required
                  value={pixelFormName}
                  onChange={(e) => setPixelFormName(e.target.value)}
                  placeholder="Ex : Pixel Togo – Montres & Santé"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-black/[0.1] bg-white text-[#111111] focus:outline-none focus:ring-2 focus:ring-black/[0.12]"
                />
              </div>

              {/* ID du pixel */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-bold text-[#111111]">
                    Identifiant de pixel (Pixel ID) *
                  </label>
                  <span className="text-[10px] text-[#888880]">15 ou 16 chiffres uniquement</span>
                </div>
                <input
                  type="text"
                  id="input-pixel-modal-id"
                  required
                  value={pixelFormId}
                  onChange={(e) => setPixelFormId(e.target.value)}
                  placeholder="Ex : 109283746501928"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-black/[0.1] bg-white font-mono text-[#111111] focus:outline-none focus:ring-2 focus:ring-black/[0.12]"
                />
                {pixelFormId.length > 0 && !validatePixelId(pixelFormId).isValid && (
                  <p id="pixel-modal-id-error" className="text-[11px] text-rose-600 font-semibold mt-1">
                    {validatePixelId(pixelFormId).error}
                  </p>
                )}
              </div>

              {/* Limiter à certains produits */}
              <div className="p-3.5 rounded-2xl bg-[#FAF8F5] border border-black/[0.06] space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-[#111111] block">Périmètre de diffusion</span>
                    <span className="text-[11px] text-[#666660]">
                      {pixelFormApplyAll ? "Actif sur toute la boutique" : "Limité à des produits spécifiques"}
                    </span>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold">
                    <input
                      type="checkbox"
                      id="checkbox-pixel-limit-products"
                      checked={!pixelFormApplyAll}
                      onChange={(e) => setPixelFormApplyAll(!e.target.checked)}
                      className="h-4 w-4 accent-[#111111] cursor-pointer"
                    />
                    <span>Limiter à certains produits</span>
                  </label>
                </div>

                {!pixelFormApplyAll && (
                  <div className="pt-2 border-t border-black/[0.06] space-y-1.5">
                    <span className="text-[11px] font-bold text-[#111111] block">
                      Sélectionnez les produits concernés :
                    </span>
                    <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                      {shopProducts.map((p) => {
                        const isChecked = pixelFormProductIds.includes(p.id);
                        return (
                          <label
                            key={p.id}
                            className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-white cursor-pointer transition-all"
                          >
                            <input
                              type="checkbox"
                              id={`checkbox-product-${p.id}`}
                              checked={isChecked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setPixelFormProductIds((prev) => [...prev, p.id]);
                                } else {
                                  setPixelFormProductIds((prev) => prev.filter((id) => id !== p.id));
                                }
                              }}
                              className="h-3.5 w-3.5 accent-[#111111]"
                            />
                            <span className="text-[11px] text-[#111111] truncate">{p.title}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* API de Conversions (CAPI) */}
              <div className="p-3.5 rounded-2xl bg-blue-50/50 border border-blue-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-bold text-[#111111] block">API de conversions (côté serveur - CAPI)</span>
                    <span className="text-[11px] text-[#666660]">
                      Améliore la précision face aux bloqueurs et pertes réseau
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    id="toggle-pixel-capi"
                    checked={pixelFormCapiEnabled}
                    onChange={(e) => setPixelFormCapiEnabled(e.target.checked)}
                    className="h-4 w-4 accent-blue-600 cursor-pointer"
                  />
                </div>

                {pixelFormCapiEnabled && (
                  <div className="space-y-3 pt-2 border-t border-blue-200/60">
                    <div>
                      <label className="block font-bold text-[#111111] mb-1">
                        Jeton d'accès Meta (CAPI Token)
                      </label>
                      <input
                        type="password"
                        id="input-pixel-capi-token"
                        value={pixelFormCapiToken}
                        onChange={(e) => setPixelFormCapiToken(e.target.value)}
                        placeholder={editingPixelInternalId ? "•••••••• enregistré (laisser vide pour conserver)" : "EAAG... (Généré dans Meta Events Manager)"}
                        className="w-full px-3 py-2 rounded-xl border border-black/[0.1] bg-white font-mono text-[11px] text-[#111111] focus:outline-none"
                      />
                      <p className="text-[10px] text-[#666660] mt-0.5">
                        Chiffré en base. N'est jamais exposé au navigateur ni dans les journaux clients.
                      </p>
                    </div>

                    <div>
                      <label htmlFor="select-pixel-capi-trigger" className="block font-bold text-[#111111] mb-1">
                        Réglage de secours : moment d'envoi de « Purchase »
                      </label>
                      <select
                        id="select-pixel-capi-trigger"
                        value={pixelFormCapiTrigger}
                        onChange={(e) => setPixelFormCapiTrigger(e.target.value as "on_order" | "on_delivery")}
                        className="w-full px-3 py-2 rounded-xl border border-black/[0.1] bg-white text-xs font-semibold text-[#111111] focus:outline-none cursor-pointer"
                      >
                        <option value="on_order">À la validation de commande par le client (Standard)</option>
                        <option value="on_delivery">À la livraison réelle (Statut « Livrée » - Recommandé COD)</option>
                      </select>
                      <p className="text-[10px] text-[#666660] mt-1 leading-relaxed">
                        Utilisé seulement tant que les réglages « achat direct » et « paiement à la livraison » ci-dessus ne sont pas enregistrés.
                      </p>
                    </div>

                    <div>
                      <label className="block font-bold text-[#111111] mb-1">
                        Code d'événement de test Meta (Test Event Code - Facultatif)
                      </label>
                      <input
                        type="text"
                        id="input-pixel-test-code"
                        value={pixelFormTestCode}
                        onChange={(e) => setPixelFormTestCode(e.target.value)}
                        placeholder="Ex : TEST98231"
                        className="w-full px-3 py-2 rounded-xl border border-black/[0.1] bg-white font-mono text-[11px] text-[#111111] focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {pixelFormError && (
                <div
                  id="pixel-modal-error-message"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-semibold flex items-center gap-2"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                  <span>{pixelFormError}</span>
                </div>
              )}

              <div className="pt-3 border-t border-black/[0.06] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsPixelModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-black/[0.08] text-xs font-bold text-[#666660] hover:text-[#111111] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  id="btn-submit-pixel-modal"
                  className="px-5 py-2.5 rounded-xl bg-[#1F3A26] text-[#FAF8F5] text-xs font-bold hover:bg-[#162B1C] transition-all shadow-sm cursor-pointer"
                >
                  {editingPixelInternalId ? "Enregistrer les modifications" : "Ajouter le pixel"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODALE CONFIRMATION DE SUPPRESSION DE PIXEL              */}
      {/* ======================================================== */}
      {pixelDeletingId && (
        <div
          id="modal-delete-pixel-confirm"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in"
        >
          <div className="w-full max-w-sm rounded-3xl border border-black/[0.1] bg-white p-6 shadow-2xl space-y-4 text-center">
            <div className="h-12 w-12 rounded-2xl bg-rose-100 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#111111]">
                Supprimer ce pixel Meta ?
              </h3>
              <p className="text-xs text-[#666660] mt-1">
                Cette action supprimera définitivement le pixel et arrêtera la transmission des événements de conversion vers ce compte publicitaire.
              </p>
            </div>

            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                id="btn-cancel-delete-pixel"
                onClick={() => setPixelDeletingId(null)}
                className="px-4 py-2 rounded-xl border border-black/[0.08] text-xs font-bold text-[#666660] hover:text-[#111111] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                id="btn-confirm-delete-pixel"
                onClick={() => handleDeletePixel(pixelDeletingId)}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition-all shadow-sm cursor-pointer"
              >
                Supprimer définitivement
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
