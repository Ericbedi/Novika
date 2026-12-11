import { UserRole } from "@/server/data/types";

/**
 * Configuration des espaces par rôle Kelio (Prompt 06-L)
 * Définit la redirection par défaut pour chaque rôle et le périmètre d'accès autorisé.
 */

export interface SpaceConfig {
  id: string;
  name: string;
  role: UserRole | "control";
  defaultPath: (storeSlug?: string) => string;
  allowedPrefixes: string[];
}

export const SPACES_CONFIG: Record<string, SpaceConfig> = {
  owner: {
    id: "owner",
    name: "Espace Vendeur & Administration",
    role: "owner",
    defaultPath: (storeSlug = "kelio") => `/app/${storeSlug}`,
    allowedPrefixes: ["/app", "/demarrer", "/nouvelle-boutique"],
  },
  admin: {
    id: "admin",
    name: "Espace Administration",
    role: "admin",
    defaultPath: (storeSlug = "kelio") => `/app/${storeSlug}`,
    allowedPrefixes: ["/app"],
  },
  manager: {
    id: "manager",
    name: "Espace Manager",
    role: "manager",
    defaultPath: (storeSlug = "kelio") => `/app/${storeSlug}`,
    allowedPrefixes: ["/app"],
  },
  closer: {
    id: "closer",
    name: "Espace Closing",
    role: "closer",
    defaultPath: (storeSlug = "kelio") => `/app/${storeSlug}/commandes`,
    allowedPrefixes: ["/app/:store/commandes", "/app/:store/clients"],
  },
  rider: {
    id: "rider",
    name: "Espace Livraison",
    role: "rider",
    defaultPath: (storeSlug = "kelio") => `/app/${storeSlug}/livraisons`,
    allowedPrefixes: ["/app/:store/tournee", "/app/:store/livraisons"],
  },
  courier: {
    id: "courier",
    name: "Espace Coursier",
    role: "courier",
    defaultPath: (storeSlug = "kelio") => `/app/${storeSlug}/livraisons`,
    allowedPrefixes: ["/app/:store/tournee", "/app/:store/livraisons"],
  },
  agency: {
    id: "agency",
    name: "Espace Agence de Livraison",
    role: "agency",
    defaultPath: (storeSlug = "kelio") => `/app/${storeSlug}/commandes?view=agency`,
    allowedPrefixes: ["/app/:store/commandes", "/app/:store/tournee", "/app/:store/livraisons"],
  },
  control: {
    id: "control",
    name: "Espace Control Plateforme",
    role: "control",
    defaultPath: () => "/platform-admin",
    allowedPrefixes: ["/platform-admin"],
  },
};

/**
 * Renvoie l'espace par défaut pour un rôle donné
 */
export function getDefaultSpaceForRole(role?: string | null, storeSlug = "kelio"): string {
  const normalized = (role || "owner").toLowerCase();
  const config = SPACES_CONFIG[normalized] || SPACES_CONFIG.owner;
  return config.defaultPath(storeSlug);
}

/**
 * Vérifie si un chemin interne donné est autorisé pour le rôle de l'utilisateur
 */
export function isPathAllowedForRole(pathname: string, role?: string | null): boolean {
  if (!pathname || typeof pathname !== "string") return false;
  const normalized = (role || "owner").toLowerCase();

  // Espace de contrôle / plateforme
  if (pathname.startsWith("/platform-admin")) {
    return normalized === "control" || normalized === "owner";
  }

  // L'administrateur / propriétaire a accès à toutes les sections marchandes
  if (normalized === "owner" || normalized === "admin" || normalized === "manager") {
    // Création d'une nouvelle boutique (assistant) : réservée à la direction
    return pathname.startsWith("/app") || pathname.startsWith("/demarrer") || pathname.startsWith("/nouvelle-boutique");
  }

  // Rôles restreints : liste blanche stricte sur la section (/app/{boutique}/{section}/…)
  const section = pathname.split("/")[3] || "";
  if (!pathname.startsWith("/app/") || !section) return false;
  const STAFF_SECTIONS: Record<string, string[]> = {
    closer: ["commandes", "clients"],
    rider: ["tournee", "livraisons"],
    courier: ["tournee", "livraisons"],
    agency: ["commandes", "tournee", "livraisons"],
  };
  // L'agence consulte les remises de ses propres livreurs (les données sont filtrées côté serveur)
  if (normalized === "agency" && section === "finances" && (pathname.split("/")[4] || "") === "reversements") return true;
  const allowed = STAFF_SECTIONS[normalized];
  if (!(allowed && allowed.includes(section))) return false;
  // Closeuses et livreurs ne créent pas de commande : ils ne font que changer les statuts.
  const sub = pathname.split("/")[4] || "";
  if (section === "commandes" && ["nouvelle", "rapide"].includes(sub)) return false;
  return true;
}

/**
 * Accès aux API pour les rôles restreints (closer, livreur, agence) : liste blanche.
 * Les API d'administration (boutique, finances, produits en écriture, équipe, connecteur Claude, stock…) leur sont fermées.
 * Propriétaire, admin et manager ne sont pas concernés.
 */
export function isApiAllowedForRole(pathname: string, method: string, role?: string | null): boolean {
  const r = (role || "").toLowerCase();
  if (!["closer", "rider", "courier", "agency"].includes(r)) return true;
  const m = method.toUpperCase();
  const under = (prefix: string) => pathname === prefix || pathname.startsWith(prefix + "/");
  // Création manuelle et affectation (livreur / closeuse) : réservées à la direction
  if (under("/api/orders/manual") || under("/api/orders/assign-closer")) return false;
  // Affectation d'un livreur : permise à la closeuse (sur ses propres commandes, contrôlé côté API)
  if (under("/api/orders/assign") && r !== "closer") return false;
  const always = ["/api/auth", "/api/public", "/api/tracking", "/api/events", "/api/zone", "/api/orders", "/api/logs", "/api/push"];
  if (always.some(under)) return true;
  // Appels publics de la vitrine (visites, paniers) qui peuvent partir du même navigateur
  if (m === "POST" && (under("/api/live") || under("/api/carts"))) return true;
  // /api/stores : liste des seules boutiques du compte connecté (filtrée côté serveur), lecture seule
  const readOnly = ["/api/shop-brand", "/api/shop-home", "/api/theme", "/api/pages", "/api/shop", "/api/products", "/api/riders", "/api/closers", "/api/delivery-rates", "/api/corridors", "/api/stores"];
  if ((m === "GET" || m === "HEAD") && readOnly.some(under)) return true;
  if ((r === "closer" || r === "agency") && under("/api/customers")) return true;
  // Remises : l'agence consulte et enregistre pour ses livreurs ; la suppression reste à la direction
  if (r === "agency" && (m === "GET" || m === "HEAD" || m === "POST") && under("/api/finance/remittances")) return true;
  if (r === "closer" && (under("/api/followups") || under("/api/carts"))) return true;
  return false;
}

/**
 * Sécurisation anti-redirection ouverte (Open Redirect Protection)
 * - N'accepte que des chemins internes commençant par '/'
 * - Rejette systématiquement '//', '/\', '\\', 'http:', 'https:', 'javascript:', 'data:'
 * - Contrôle la correspondance avec le rôle de l'utilisateur
 * - En cas de doute ou d'anomalie, redirige vers l'espace par défaut du rôle
 */
export function sanitizeInternalRedirect(
  redirectUrl: string | null | undefined,
  role?: string | null,
  defaultStoreSlug = "kelio"
): string {
  const fallback = getDefaultSpaceForRole(role, defaultStoreSlug);
  if (!redirectUrl || typeof redirectUrl !== "string") {
    return fallback;
  }

  const trimmed = redirectUrl.trim();

  // 1. Doit débuter impérativement par un '/' unique
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.startsWith("\\")
  ) {
    return fallback;
  }

  // 2. Rejet des injections de protocole directes
  if (
    trimmed.includes("://") ||
    trimmed.toLowerCase().includes("javascript:") ||
    trimmed.toLowerCase().includes("data:") ||
    trimmed.toLowerCase().includes("vbscript:")
  ) {
    return fallback;
  }

  // 3. Décodage sécurisé pour contrer les encodages d'obfuscation (%2F%2F, %5C)
  let decoded = trimmed;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return fallback;
  }

  if (
    decoded.startsWith("//") ||
    decoded.startsWith("/\\") ||
    decoded.startsWith("\\") ||
    decoded.includes("://") ||
    decoded.toLowerCase().includes("javascript:") ||
    decoded.toLowerCase().includes("data:")
  ) {
    return fallback;
  }

  // 4. Extraction du pathname strict (sans query string ni hash)
  const pathname = decoded.split("?")[0].split("#")[0];

  // 5. Vérification des permissions par rôle
  if (!isPathAllowedForRole(pathname, role)) {
    return fallback;
  }

  return trimmed;
}
