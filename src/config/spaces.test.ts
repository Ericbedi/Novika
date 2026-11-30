import { describe, it, expect } from "vitest";
import {
  getDefaultSpaceForRole,
  isApiAllowedForRole,
  isPathAllowedForRole,
  sanitizeInternalRedirect,
} from "./spaces";

describe("Configuration des espaces et validation anti-redirection (Prompt 06-L)", () => {
  describe("getDefaultSpaceForRole", () => {
    it("renvoie l'espace vendeur complet pour le rôle owner", () => {
      expect(getDefaultSpaceForRole("owner", "cotonou-tech")).toBe("/app/cotonou-tech");
    });

    it("renvoie l'espace closing (commandes) pour le rôle closer", () => {
      expect(getDefaultSpaceForRole("closer", "abidjan-prestige")).toBe(
        "/app/abidjan-prestige/commandes"
      );
    });

    it("renvoie l'espace tournée/livraison pour le rôle rider", () => {
      expect(getDefaultSpaceForRole("rider", "kelio")).toBe("/app/kelio/livraisons");
    });

    it("renvoie l'espace agence avec filtre dédié pour le rôle agency", () => {
      expect(getDefaultSpaceForRole("agency", "dakar-vital")).toBe(
        "/app/dakar-vital/commandes?view=agency"
      );
    });

    it("renvoie l'espace plateforme pour le rôle control", () => {
      expect(getDefaultSpaceForRole("control")).toBe("/platform-admin");
    });
  });

  describe("agence : remises de ses livreurs", () => {
    it("n'ouvre que la page des reversements dans les finances", () => {
      expect(isPathAllowedForRole("/app/kelio/finances/reversements", "agency")).toBe(true);
      expect(isPathAllowedForRole("/app/kelio/finances", "agency")).toBe(false);
      expect(isPathAllowedForRole("/app/kelio/finances/caisse", "agency")).toBe(false);
      expect(isPathAllowedForRole("/app/kelio/finances/reversements", "closer")).toBe(false);
    });
    it("consulte et enregistre, sans suppression, sur l'API des remises", () => {
      expect(isApiAllowedForRole("/api/finance/remittances", "GET", "agency")).toBe(true);
      expect(isApiAllowedForRole("/api/finance/remittances", "POST", "agency")).toBe(true);
      expect(isApiAllowedForRole("/api/finance/remittances", "DELETE", "agency")).toBe(false);
      expect(isApiAllowedForRole("/api/finance/remittances", "POST", "closer")).toBe(false);
      expect(isApiAllowedForRole("/api/finance/remittances", "GET", "closer")).toBe(false);
      expect(isApiAllowedForRole("/api/finance/remittances", "GET", "rider")).toBe(false);
    });
  });

  describe("isPathAllowedForRole", () => {
    it("autorise owner sur toutes les sections /app", () => {
      expect(isPathAllowedForRole("/app/kelio/finances", "owner")).toBe(true);
      expect(isPathAllowedForRole("/app/kelio/reglages", "owner")).toBe(true);
      expect(isPathAllowedForRole("/app/kelio/produits", "owner")).toBe(true);
    });

    it("bloque closer sur les finances, réglages et sourcing", () => {
      expect(isPathAllowedForRole("/app/kelio/finances", "closer")).toBe(false);
      expect(isPathAllowedForRole("/app/kelio/reglages", "closer")).toBe(false);
      expect(isPathAllowedForRole("/app/kelio/sourcing", "closer")).toBe(false);
      expect(isPathAllowedForRole("/app/kelio/commandes", "closer")).toBe(true);
      expect(isPathAllowedForRole("/app/kelio/clients", "closer")).toBe(true);
    });

    it("bloque rider sur finances, produits et réglages", () => {
      expect(isPathAllowedForRole("/app/kelio/finances", "rider")).toBe(false);
      expect(isPathAllowedForRole("/app/kelio/produits", "rider")).toBe(false);
      expect(isPathAllowedForRole("/app/kelio/tournee", "rider")).toBe(true);
      expect(isPathAllowedForRole("/app/kelio/livraisons", "rider")).toBe(true);
    });
  });

  describe("sanitizeInternalRedirect (Sécurité Open Redirect)", () => {
    const defaultOwnerSpace = "/app/kelio";
    const defaultRiderSpace = "/app/kelio/livraisons";

    it("accepte les chemins internes valides pour le rôle", () => {
      expect(sanitizeInternalRedirect("/app/kelio/commandes", "owner")).toBe(
        "/app/kelio/commandes"
      );
      expect(sanitizeInternalRedirect("/app/kelio/tournee", "rider")).toBe(
        "/app/kelio/tournee"
      );
    });

    it("rejette les URLs absolues HTTP et HTTPS externes", () => {
      expect(sanitizeInternalRedirect("https://site-malveillant.com", "owner")).toBe(
        defaultOwnerSpace
      );
      expect(sanitizeInternalRedirect("http://evil.com/phishing", "owner")).toBe(
        defaultOwnerSpace
      );
    });

    it("rejette les redirections relatives au protocole (//)", () => {
      expect(sanitizeInternalRedirect("//site-malveillant.com", "owner")).toBe(
        defaultOwnerSpace
      );
      expect(sanitizeInternalRedirect("//evil.com/app/kelio", "owner")).toBe(
        defaultOwnerSpace
      );
    });

    it("rejette les barres obliques inversées et doubles barres obliques (/\\, \\\\)", () => {
      expect(sanitizeInternalRedirect("/\\site-externe.com", "owner")).toBe(
        defaultOwnerSpace
      );
      expect(sanitizeInternalRedirect("\\\\evil.com", "owner")).toBe(defaultOwnerSpace);
    });

    it("rejette les schémas javascript: et data:", () => {
      expect(sanitizeInternalRedirect("javascript:alert(1)", "owner")).toBe(
        defaultOwnerSpace
      );
      expect(sanitizeInternalRedirect("/javascript:alert(1)", "owner")).toBe(
        defaultOwnerSpace
      );
      expect(sanitizeInternalRedirect("data:text/html,malicious", "owner")).toBe(
        defaultOwnerSpace
      );
    });

    it("redirige vers l'espace par défaut si le chemin interne n'est pas autorisé pour le rôle", () => {
      // Un livreur ne peut pas accéder aux finances privées
      expect(sanitizeInternalRedirect("/app/kelio/finances", "rider")).toBe(
        defaultRiderSpace
      );
      // Une closeuse ne peut pas accéder aux réglages
      expect(sanitizeInternalRedirect("/app/kelio/reglages", "closer")).toBe(
        "/app/kelio/commandes"
      );
    });

    it("utilise l'espace par défaut quand aucun redirect n'est fourni", () => {
      expect(sanitizeInternalRedirect(null, "owner")).toBe(defaultOwnerSpace);
      expect(sanitizeInternalRedirect("", "owner")).toBe(defaultOwnerSpace);
    });
  });

  describe("accès par rôle (admin, closer, livreur)", () => {
    it("l'admin accède à toutes les sections de la boutique", () => {
      for (const sec of ["finances", "reglages", "produits", "commandes", "tournee", "boutique-en-ligne"]) {
        expect(isPathAllowedForRole(`/app/kelio/${sec}`, "admin")).toBe(true);
      }
    });
    it("le closer n'accède qu'aux commandes et aux clients", () => {
      expect(isPathAllowedForRole("/app/kelio/commandes/relances", "closer")).toBe(true);
      expect(isPathAllowedForRole("/app/kelio/clients", "closer")).toBe(true);
      for (const sec of ["", "tournee", "livraisons", "produits", "finances", "reglages", "stock", "boutique-en-ligne"]) {
        expect(isPathAllowedForRole(`/app/kelio/${sec}`, "closer")).toBe(false);
      }
      expect(isPathAllowedForRole("/app/kelio/produits/commandes", "closer")).toBe(false);
    });
    it("le livreur n'accède qu'à ses livraisons, jamais à l'espace closer ni admin", () => {
      expect(isPathAllowedForRole("/app/kelio/livraisons", "rider")).toBe(true);
      expect(isPathAllowedForRole("/app/kelio/tournee", "rider")).toBe(true);
      for (const sec of ["", "commandes", "clients", "produits", "finances", "reglages", "stock"]) {
        expect(isPathAllowedForRole(`/app/kelio/${sec}`, "rider")).toBe(false);
      }
      expect(isPathAllowedForRole("/demarrer", "rider")).toBe(false);
      expect(isPathAllowedForRole("/platform-admin", "closer")).toBe(false);
    });
    it("les API d'administration sont fermées aux closers et livreurs", () => {
      for (const role of ["closer", "rider"]) {
        for (const p of ["/api/stores/mcp", "/api/team/invitations", "/api/finance/summary", "/api/stock", "/api/products/sync", "/api/dashboard"]) {
          expect(isApiAllowedForRole(p, "POST", role)).toBe(false);
        }
      }
      expect(isApiAllowedForRole("/api/orders", "GET", "closer")).toBe(true);
      expect(isApiAllowedForRole("/api/orders/update-status", "POST", "rider")).toBe(true);
      expect(isApiAllowedForRole("/api/customers", "GET", "closer")).toBe(true);
      expect(isApiAllowedForRole("/api/customers", "GET", "rider")).toBe(false);
      expect(isApiAllowedForRole("/api/products/store", "GET", "closer")).toBe(true);
      expect(isApiAllowedForRole("/api/products/delete", "POST", "closer")).toBe(false);
    });
    it("closeuse et livreur ne créent pas de commande ; seule la closeuse affecte un livreur", () => {
      for (const role of ["closer", "rider"]) {
        expect(isApiAllowedForRole("/api/orders/manual", "POST", role)).toBe(false);
        expect(isApiAllowedForRole("/api/orders/assign-closer", "POST", role)).toBe(false);
        expect(isApiAllowedForRole("/api/orders", "PATCH", role)).toBe(true);
      }
      // La closeuse peut affecter un livreur (contrôle de propriété côté API) ; le livreur non
      expect(isApiAllowedForRole("/api/orders/assign", "POST", "closer")).toBe(true);
      expect(isApiAllowedForRole("/api/orders/assign", "POST", "rider")).toBe(false);
      expect(isApiAllowedForRole("/api/orders/manual", "POST", "admin")).toBe(true);
      expect(isPathAllowedForRole("/app/kelio/commandes/nouvelle", "closer")).toBe(false);
      expect(isPathAllowedForRole("/app/kelio/commandes/rapide", "closer")).toBe(false);
      expect(isPathAllowedForRole("/app/kelio/commandes/KE-1", "closer")).toBe(true);
      expect(isPathAllowedForRole("/app/kelio/commandes/nouvelle", "admin")).toBe(true);
    });
    it("propriétaire et admin ne sont pas limités côté API", () => {
      expect(isApiAllowedForRole("/api/stores/mcp", "POST", "owner")).toBe(true);
      expect(isApiAllowedForRole("/api/team/invitations", "POST", "admin")).toBe(true);
    });
  });
});

describe("accès aux fiches de point du jour", () => {
  it("le closer accède à son point du jour, le livreur au sien, pas à celui de l'autre", () => {
    expect(isPathAllowedForRole("/app/kelio/commandes/point-du-jour", "closer")).toBe(true);
    expect(isPathAllowedForRole("/app/kelio/livraisons/point-du-jour", "rider")).toBe(true);
    expect(isPathAllowedForRole("/app/kelio/livraisons/point-du-jour", "closer")).toBe(false);
    expect(isPathAllowedForRole("/app/kelio/commandes/point-du-jour", "rider")).toBe(false);
    expect(isPathAllowedForRole("/app/kelio/commandes/point-du-jour", "admin")).toBe(true);
  });
});

describe("accès statistiques et équipe", () => {
  it("closer : stats + équipe ; livreur : stats livraisons uniquement", () => {
    expect(isPathAllowedForRole("/app/kelio/commandes/statistiques", "closer")).toBe(true);
    expect(isPathAllowedForRole("/app/kelio/commandes/equipe", "closer")).toBe(true);
    expect(isPathAllowedForRole("/app/kelio/livraisons/statistiques", "rider")).toBe(true);
    expect(isPathAllowedForRole("/app/kelio/commandes/equipe", "rider")).toBe(false);
    expect(isPathAllowedForRole("/app/kelio/livraisons/statistiques", "closer")).toBe(false);
  });
});

describe("création de boutique", () => {
  it("le propriétaire ouvre l'assistant de création, pas le closer ni le livreur", () => {
    expect(isPathAllowedForRole("/nouvelle-boutique", "owner")).toBe(true);
    expect(isPathAllowedForRole("/nouvelle-boutique", "admin")).toBe(true);
    expect(isPathAllowedForRole("/nouvelle-boutique", "closer")).toBe(false);
    expect(isPathAllowedForRole("/nouvelle-boutique", "rider")).toBe(false);
  });
});
