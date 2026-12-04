/** Nom de domaine de la plateforme : chaque boutique y a son sous-domaine <boutique>.oppskelio.com. */
export const PLATFORM_DOMAIN = "oppskelio.com";

/** Adresse de la plateforme (page d'accueil, connexion, administration). */
export const PLATFORM_URL = `https://www.${PLATFORM_DOMAIN}`;

/** Sous-domaines qui ne peuvent jamais être une boutique. */
export const RESERVED_SUBDOMAINS = ["www", "app", "api", "admin", "mail", "oppskelio"];

/** Adresse publique automatique d'une boutique : https://<boutique>.oppskelio.com */
export function shopSubdomainUrl(shopSlug: string, path = ""): string {
  const sub = path ? (path.startsWith("/") ? path : `/${path}`) : "";
  return `https://${shopSlug}.${PLATFORM_DOMAIN}${sub}`;
}

/** Vrai pour l'adresse de la plateforme elle-même (domaine nu ou www), pas pour un sous-domaine de boutique. */
export function isPlatformDomainHost(host: string): boolean {
  return host === PLATFORM_DOMAIN || host === `www.${PLATFORM_DOMAIN}`;
}
