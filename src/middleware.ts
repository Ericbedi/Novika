import { NextRequest, NextResponse } from "next/server";
import { getDefaultSpaceForRole, isApiAllowedForRole, isPathAllowedForRole } from "@/config/spaces";
import { ROUTES } from "@/config/routes";
import { resolveHostToShop, resolveProductShop } from "@/lib/domain-resolver";
import { isPlatformDomainHost, PLATFORM_DOMAIN, shopSubdomainUrl } from "@/lib/platform-domain";

export const config = {
  matcher: [
    /*
     * Matcher sur toutes les routes sauf fichiers statiques, images et assets publics
     */
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|offline.html|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp3|woff2?)$).*)",
  ],
};

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
};

function isPlatformHost(host: string): boolean {
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "0.0.0.0" ||
    host.endsWith(".localhost") ||
    host.includes("vercel.app") ||
    host.includes("novika.africa") ||
    host.includes("afribuilder.africa") ||
    // oppskelio.com et www.oppskelio.com = la plateforme ; <boutique>.oppskelio.com = vitrine de la boutique
    isPlatformDomainHost(host)
  );
}

import { SESSION_COOKIE, isSessionSigningEnabled, verifySessionToken } from "@/lib/session-token";

/** Routes d'API accessibles sans connexion (vitrine, connexion, tâches planifiées, clés MCP propres). */
function isPublicApi(pathname: string, method: string): boolean {
  const m = method.toUpperCase();
  if (pathname.startsWith("/api/auth/")) return true;
  if (pathname.startsWith("/api/public") || /^\/api\/reviews\/(public|upload|submit|product)$/.test(pathname) || pathname.startsWith("/api/tracking")) return true;
  if (pathname.startsWith("/api/cron/") || pathname === "/api/followups/cron") return true; // protégées par leur propre secret
  if (pathname.startsWith("/api/mcp/")) return true; // protégées par la clé MCP de la boutique
  if (pathname === "/api/shop-brand" || pathname === "/api/shop-home" || pathname === "/api/zone/check" || pathname === "/api/shop-icon") return true;
  if (pathname === "/api/products" && m === "GET") return true;
  if (pathname === "/api/pixels" && m === "GET") return true;
  if (pathname === "/api/orders" && m === "POST") return true;
  if (pathname === "/api/promo/check" && m === "POST") return true;
  if (pathname === "/api/feed/orders" && m === "GET") return true;
  if (pathname === "/api/carts" && m === "POST") return true;
  if (pathname === "/api/events" && m === "POST") return true;
  if (pathname === "/api/live/presence" && m === "POST") return true;
  if (pathname === "/api/logs/client-error" && m === "POST") return true;
  if (pathname === "/api/team/invitations/accept") return true;
  return false;
}

/**
 * API que la vitrine d'une boutique (sous-domaine ou domaine personnalisé) a le droit d'appeler : commande, panier, avis, suivi, produits.
 * Connexion, tâches planifiées, clés MCP et équipe restent réservées au domaine de la plateforme.
 */
function isStorefrontApi(pathname: string, method: string): boolean {
  if (pathname.startsWith("/api/auth/") || pathname.startsWith("/api/cron/") || pathname.startsWith("/api/mcp/") || pathname.startsWith("/api/team")) return false;
  if (pathname === "/api/followups/cron") return false;
  return isPublicApi(pathname, method);
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const rawHost = request.headers.get("host") || "";
  const host = rawHost.toLowerCase().split(":")[0].trim();

  // ==========================================================================
  // 0. ROUTAGE PAR NOM DE DOMAINE PERSONNALISÉ (Prompt 19)
  // ==========================================================================
  if (!isPlatformHost(host)) {
    const storeMatch = await resolveHostToShop(host);
    if (!storeMatch) {
      // Domaine inconnu : page 404 neutre Kelio (jamais de fuite d'informations)
      return new NextResponse(
        `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><title>Boutique introuvable - Kelio</title><style>body{font-family:sans-serif;background:#FAF8F5;color:#111;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center;}.box{background:#fff;border:1px solid #E6E0D4;padding:40px;border-radius:24px;max-width:440px;box-shadow:0 4px 12px rgba(0,0,0,0.04);}</style></head><body><div class="box"><h1 style="font-size:24px;margin-bottom:8px;">404 - Boutique introuvable</h1><p style="color:#7A7A7A;font-size:14px;line-height:1.5;">Ce nom de domaine n'est associé à aucune boutique active sur la plateforme.</p></div></body></html>`,
        { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } }
      );
    }

    // Protection stricte : les routes d'administration ne sont JAMAIS servies sur un domaine de boutique
    const isAdminRoute =
      pathname.startsWith("/app") ||
      pathname.startsWith("/control") ||
      pathname.startsWith("/closing") ||
      pathname.startsWith("/livraison") ||
      pathname.startsWith("/agence") ||
      pathname.startsWith("/platform-admin") ||
      (pathname.startsWith("/api") && !pathname.startsWith("/api/orders/public") && !isStorefrontApi(pathname, request.method));

    if (isAdminRoute) {
      return new NextResponse(
        `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><title>Accès réservé - Kelio</title><style>body{font-family:sans-serif;background:#FAF8F5;color:#111;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center;}.box{background:#fff;border:1px solid #E6E0D4;padding:40px;border-radius:24px;max-width:440px;}</style></head><body><div class="box"><h1 style="font-size:20px;">Espace d'administration réservé</h1><p style="color:#7A7A7A;font-size:13px;">L'espace d'administration n'est pas accessible depuis les domaines de vitrine.</p></div></body></html>`,
        { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } }
      );
    }

    // Redirection 301 des domaines secondaires vers le domaine principal (ex: www.kelio.com -> kelio.com)
    if (storeMatch.redirectToPrimary && storeMatch.primaryDomain && host !== storeMatch.primaryDomain) {
      const targetUrl = `https://${storeMatch.primaryDomain}${pathname}${search}`;
      return NextResponse.redirect(targetUrl, 301);
    }

    // Liens internes /boutique/<nom>/... : sur le sous-domaine de la boutique, l'adresse propre est sans ce préfixe
    const prefixed = pathname.match(/^\/boutique\/([^/]+)(\/.*)?$/);
    if (prefixed && decodeURIComponent(prefixed[1]).toLowerCase() === storeMatch.storeSlug.toLowerCase()) {
      return NextResponse.redirect(new URL(`${prefixed[2] || "/"}${search}`, request.url), 308);
    }

    // Suivi de colis, reçu et robots.txt : pages de la plateforme servies telles quelles, avec la boutique en en-tête
    if (/^\/(suivi|recu|avis)\//.test(pathname) || pathname === "/robots.txt") {
      const passthrough = NextResponse.next();
      passthrough.headers.set("x-shop-slug", storeMatch.storeSlug);
      return passthrough;
    }

    // Redirection 301 des routes supprimées vers l'Accueil (Prompt 21-b)
    const isRemovedStorefrontRoute =
      pathname.startsWith("/collections") ||
      pathname.startsWith("/recherche") ||
      pathname.startsWith("/blog") ||
      pathname === "/a-propos";

    if (isRemovedStorefrontRoute) {
      return NextResponse.redirect(new URL("/", request.url), 301);
    }

    // API de la vitrine (commande, panier, pixels, produits…) : jamais réécrite vers /boutique/<nom>/api/…, qui n'existe pas (404)
    if (pathname.startsWith("/api/")) {
      const apiPassthrough = NextResponse.next();
      apiPassthrough.headers.set("x-shop-slug", storeMatch.storeSlug);
      return apiPassthrough;
    }

    // Réécriture transparente vers le contenu de la boutique
    const shopPath = pathname.replace(/^\/products(?=\/|$)/, "/produits");
    const rewritePath = `/boutique/${storeMatch.storeSlug}${shopPath === "/" ? "" : shopPath}${search}`;
    const rewriteUrl = new URL(rewritePath, request.url);
    const response = NextResponse.rewrite(rewriteUrl);
    response.headers.set("x-shop-slug", storeMatch.storeSlug);
    response.headers.set("x-shop-domain", host);
    return response;
  }

  // Anciennes adresses /boutique/<nom>/... de la plateforme : renvoi (temporaire) vers le sous-domaine de la boutique.
  // Les aperçus de l'éditeur (iframe, ?studio, ?preview, /apercu) restent sur la plateforme.
  if (host === "novika-delta.vercel.app" || isPlatformDomainHost(host)) {
    const old = pathname.match(/^\/boutique\/([^/]+)(\/.*)?$/);
    if (
      old &&
      !(old[2] || "").startsWith("/apercu") &&
      !request.nextUrl.searchParams.has("studio") &&
      !request.nextUrl.searchParams.has("preview") &&
      request.headers.get("sec-fetch-dest") !== "iframe"
    ) {
      const slug = decodeURIComponent(old[1]).toLowerCase();
      if (/^[a-z0-9-]{1,60}$/.test(slug)) {
        const match = await resolveHostToShop(`${slug}.${PLATFORM_DOMAIN}`);
        if (match && match.storeSlug.toLowerCase() === slug) {
          return NextResponse.redirect(`${shopSubdomainUrl(slug, old[2] || "")}${search}`, 307);
        }
      }
    }
  }

  // Adresse courte des produits sur le domaine de la plateforme : /produits/<slug> (sans « boutique/<nom> »)
  const shortProduct = pathname.match(/^\/(?:produits|products)\/([^/]+)\/?$/);
  if (shortProduct) {
    const shop = await resolveProductShop(decodeURIComponent(shortProduct[1]));
    if (shop) {
      const response = NextResponse.rewrite(new URL(`/boutique/${shop}/produits/${shortProduct[1]}${search}`, request.url));
      response.headers.set("x-shop-slug", shop);
      return response;
    }
  }
  // Ancienne adresse /boutique/<nom>/produits/<slug> : redirigée (301) vers l'adresse courte quand elle est sans ambiguïté
  const legacyProduct = pathname.match(/^\/boutique\/([^/]+)\/produits\/([^/]+)\/?$/);
  if (legacyProduct) {
    const shop = await resolveProductShop(decodeURIComponent(legacyProduct[2]));
    if (shop && shop === decodeURIComponent(legacyProduct[1])) {
      return NextResponse.redirect(new URL(`/produits/${legacyProduct[2]}${search}`, request.url), 301);
    }
  }

  // Redirection 301 des routes supprimées sur l'adresse de secours (Prompt 21-b)
  const matchBoutiqueRemoved = pathname.match(
    /^\/boutique\/([^/]+)\/(collections|recherche|blog|a-propos)(\/.*)?$/
  );
  if (matchBoutiqueRemoved) {
    const store = matchBoutiqueRemoved[1];
    return NextResponse.redirect(new URL(`/boutique/${store}`, request.url), 301);
  }

  // 1. Détection des cookies de session
  const novikaSessionCookie = request.cookies.get("novika_session")?.value;
  const afribuilderSessionCookie = request.cookies.get("afribuilder_session")?.value;
  const sbAccessToken = request.cookies.get("sb-access-token")?.value;
  const hasAuthToken = Boolean(
    request.cookies.getAll().some((c) => c.name.startsWith("sb-") && c.name.endsWith("-auth-token"))
  );

  let sessionUserRole = "owner";
  let hasValidSession = Boolean(
    novikaSessionCookie || afribuilderSessionCookie || sbAccessToken || hasAuthToken
  );

  // Session SIGNÉE (non falsifiable) : exigée dès que AUTH_COOKIE_SECRET est configuré
  if (isSessionSigningEnabled()) {
    const verified = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
    hasValidSession = Boolean(verified);
    if (verified) sessionUserRole = verified.role;
  } else if (process.env.NODE_ENV === "production" && process.env.E2E_PROD !== "1") {
    // Sans clé de signature en production, aucune session n'est reconnue (jamais d'accès ouvert par défaut)
    hasValidSession = false;
  } else if (novikaSessionCookie) {
    try {
      const parsed = JSON.parse(novikaSessionCookie);
      if (parsed && parsed.role) {
        sessionUserRole = parsed.role;
      }
    } catch { }
  } else if (request.cookies.get("novika_active_role")?.value) {
    sessionUserRole = request.cookies.get("novika_active_role")!.value;
  }

  // 2. Redirection permanente /auth/connexion -> ROUTES.login
  if (pathname === "/auth/connexion") {
    const targetUrl = new URL(ROUTES.login + search, request.url);
    return NextResponse.redirect(targetUrl, 308);
  }

  // 2b. Blocage des inscriptions publiques (Prompt 18)
  if (pathname === "/inscription" || pathname === "/auth/inscription" || pathname === "/register") {
    const targetUrl = new URL(ROUTES.login, request.url);
    targetUrl.searchParams.set("message", "signup_closed");
    return NextResponse.redirect(targetUrl, 308);
  }

  if (
    pathname === "/api/auth/register" ||
    pathname === "/api/auth/signup" ||
    pathname === "/api/auth/inscription"
  ) {
    return NextResponse.json(
      {
        error: "Les inscriptions publiques sont fermées. L'accès à la plateforme se fait uniquement sur invitation du propriétaire.",
        code: "SIGNUP_CLOSED",
      },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  // 3. Gestion de la page de connexion
  if (pathname === ROUTES.login) {
    const hasMessageParam = request.nextUrl.searchParams.has("message");
    // Si l'utilisateur a déjà une session valide ET qu'il ne vient pas d'effectuer une déconnexion
    if (hasValidSession && !hasMessageParam) {
      // Boutique réelle du membre (cookie posé à la connexion), sinon /app choisit la première boutique
      const savedStore = request.cookies.get("novika_login_store")?.value || "";
      const targetSpace = /^[a-z0-9-]+$/i.test(savedStore)
        ? getDefaultSpaceForRole(sessionUserRole, savedStore)
        : "/app";
      return NextResponse.redirect(new URL(targetSpace, request.url));
    }
    return NextResponse.next();
  }

  // 2b'. API fermée par défaut : sans session signée valide, seules les routes publiques de la vitrine répondent.
  if (pathname.startsWith("/api/") && !hasValidSession && !isPublicApi(pathname, request.method)) {
    const isE2E = process.env.E2E_PROD === "1" || process.env.NODE_ENV === "test";
    if (!isE2E) {
      return NextResponse.json(
        { error: "Non autorisé. Session absente ou expirée.", code: "UNAUTHORIZED" },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }
  }

  // 2c. Rôles restreints (closer, livreur, agence) : liste blanche des API, vérifiée pour toute requête /api
  if (pathname.startsWith("/api/") && hasValidSession && isSessionSigningEnabled() && !isApiAllowedForRole(pathname, request.method, sessionUserRole)) {
    return NextResponse.json(
      { error: "Accès refusé : cette action n'est pas autorisée pour votre rôle.", code: "FORBIDDEN_ROLE" },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  // 3. Définition des routes privées (Dashboard et APIs d'administration)
  const isPrivatePage =
    pathname.startsWith("/app") ||
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/demarrer") ||
    pathname.startsWith("/nouvelle-boutique") ||
    pathname.startsWith("/platform-admin");

  const isPrivateApi =
    (pathname.startsWith("/api/orders") && request.method !== "POST") ||
    pathname.startsWith("/api/stores") ||
    pathname.startsWith("/api/scaling") ||
    (pathname.startsWith("/api/team") && !pathname.startsWith("/api/team/invitations/accept")) ||
    (pathname.startsWith("/api/live") && request.method !== "POST");

  // 4. Si la route est privée : authentification obligatoire (promisesbedi@gmail.com ou membre invité)
  if (isPrivatePage || isPrivateApi) {
    const isE2EEnv = process.env.E2E_PROD === "1" || process.env.NODE_ENV === "test";

    if (!hasValidSession && !isE2EEnv) {
      if (isPrivateApi) {
        return NextResponse.json(
          { error: "Non autorisé. Session absente ou expirée.", code: "UNAUTHORIZED" },
          { status: 401, headers: NO_STORE_HEADERS }
        );
      }

      // Redirection vers ROUTES.login avec mémorisation de l'URL cible (param redirect)
      const redirectTarget = pathname + search;
      const loginUrl = new URL(ROUTES.login, request.url);
      loginUrl.searchParams.set("message", "session_expired");
      loginUrl.searchParams.set("redirect", redirectTarget);

      const redirectRes = NextResponse.redirect(loginUrl);
      Object.entries(NO_STORE_HEADERS).forEach(([k, v]) => {
        redirectRes.headers.set(k, v);
      });
      return redirectRes;
    }

    // Contrôle d'accès par rôle (appliqué côté serveur, impossible à contourner depuis le navigateur)
    if (hasValidSession && isSessionSigningEnabled()) {
      const slug = pathname.split("/")[2] || "";
      const hasStoreSegment = pathname.startsWith("/app/") && Boolean(slug);
      if (isPrivatePage && (hasStoreSegment || !pathname.startsWith("/app")) && !isPathAllowedForRole(pathname, sessionUserRole)) {
        const safeSlug = hasStoreSegment && /^[a-z0-9-]+$/i.test(slug) ? slug : undefined;
        const target = safeSlug ? getDefaultSpaceForRole(sessionUserRole, safeSlug) : "/app";
        const res = NextResponse.redirect(new URL(target, request.url));
        Object.entries(NO_STORE_HEADERS).forEach(([k, v]) => res.headers.set(k, v));
        return res;
      }
    }

    // Réponse autorisée avec en-têtes Cache-Control: no-store stricts
    if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
      const target = pathname.replace(/^\/dashboard/, "/app");
      return NextResponse.redirect(new URL(target + search, request.url));
    }

    const response = NextResponse.next();
    Object.entries(NO_STORE_HEADERS).forEach(([k, v]) => {
      response.headers.set(k, v);
    });
    return response;
  }

  return NextResponse.next();
}
