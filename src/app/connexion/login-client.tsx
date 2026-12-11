"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { InstallAppCard } from "@/components/pwa/install-app-card";
import { Eye, EyeOff, AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { getAuthMessage } from "@/content";
import { sanitizeInternalRedirect } from "@/config/spaces";
import { restoreSessionFromDevice } from "@/lib/session-restore";

export function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlEmail = searchParams.get("email");
  const isJustVerified = searchParams.get("verified") === "true";
  const messageKey = searchParams.get("message");
  const statusMessage = getAuthMessage(messageKey);

  const [email, setEmail] = useState(urlEmail || "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Étape Double Authentification (2FA) (Prompt 18)
  const [is2faRequired, setIs2faRequired] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [temp2faEmail, setTemp2faEmail] = useState("");
  const [resendCooldown, setResendCooldown] = useState(60);
  const [isResending, setIsResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState<string | null>(null);

  // Compte à rebours 60s pour le bouton "Renvoyer le code"
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (is2faRequired && resendCooldown > 0) {
      interval = setInterval(() => {
        setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [is2faRequired, resendCooldown]);

  // Sécurité & Limitation de débit
  const [lockoutSeconds, setLockoutSeconds] = useState(0);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const interval = setInterval(() => {
      setLockoutSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [lockoutSeconds]);

  useEffect(() => {
    if (urlEmail) {
      setEmail(urlEmail);
    }
  }, [urlEmail]);

  // Redirection automatique si session valide déjà existante (sans message de déconnexion)
  useEffect(() => {
    if (typeof window !== "undefined" && !messageKey) {
      const userEmail = localStorage.getItem("novika_user_email");
      const userVerified = localStorage.getItem("novika_user_verified");
      const userRole = localStorage.getItem("novika_active_role") || "owner";
      if (userEmail && userVerified === "true") {
        const rawRedirect = searchParams.get("redirect");
        const savedStore = localStorage.getItem("novika_login_store") || undefined;
        const target = sanitizeInternalRedirect(rawRedirect, userRole, savedStore);
        // Rétablir d'abord le cookie de session (app installée), sinon le serveur renverrait vers la connexion
        const go = () => router.replace(target);
        void restoreSessionFromDevice().then(go, go);
        return;
      }
      // Pas d'infos locales (app installée réouverte, stockage vidé) mais cookie de session encore valide :
      // on retrouve la session côté serveur au lieu de redemander e-mail et mot de passe.
      let cancelled = false;
      fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" })
        .then(async (res) => {
          if (res.ok) return res.json();
          // Cookie disparu sur l'appareil : on rétablit la session avec la preuve gardée
          if (await restoreSessionFromDevice()) {
            const again = await fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" });
            return again.ok ? again.json() : null;
          }
          return null;
        })
        .then((data) => {
          if (cancelled || !data?.success || !data.email) return;
          try {
            localStorage.setItem("novika_user_email", String(data.email));
            localStorage.setItem("novika_user_verified", "true");
            if (data.role) localStorage.setItem("novika_active_role", String(data.role));
          } catch {}
          const rawRedirect = searchParams.get("redirect");
          const target = sanitizeInternalRedirect(rawRedirect, String(data.role || "owner"), undefined);
          router.replace(target);
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }
  }, [messageKey, router, searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (lockoutSeconds > 0) {
      setError(`Trop de tentatives. Réessayez dans ${lockoutSeconds} secondes.`);
      return;
    }

    if (!email.trim() || !password.trim()) {
      setError("Saisissez votre adresse e-mail et votre mot de passe.");
      return;
    }

    setIsLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password: password,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (data.retryAfterSeconds) {
          setLockoutSeconds(data.retryAfterSeconds);
        }
        setError(data.error || "Identifiants incorrects.");
        setIsLoading(false);
        return;
      }

      // Si double authentification (2FA) requise pour le propriétaire ou l'administrateur
      if (data.require2FA) {
        setIs2faRequired(true);
        setTemp2faEmail(data.email || email.trim().toLowerCase());
        setResendCooldown(60);
        setResendSuccess(null);
        setError(null);
        setIsLoading(false);
        return;
      }

      // Connexion réussie
      handleSuccessLogin(data.user);
    } catch {
      setError("Connexion impossible pour le moment. Vérifiez votre réseau puis réessayez.");
      setIsLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (resendCooldown > 0 || isResending) return;
    setIsResending(true);
    setError(null);
    setResendSuccess(null);

    try {
      const res = await fetch("/api/auth/resend-2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: temp2faEmail }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || "Le nouveau code n'a pas pu être envoyé. Réessayez dans un instant.");
      } else {
        setResendSuccess("Nouveau code envoyé par e-mail.");
        setResendCooldown(60);
      }
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Erreur de connexion";
      setError(msg);
    } finally {
      setIsResending(false);
    }
  };

  const handle2faSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!twoFactorCode.trim() || twoFactorCode.trim().length !== 6) {
      setError("Saisissez les 6 chiffres du code reçu par e-mail.");
      return;
    }

    setIsLoading(true);

    try {
      const res = await fetch("/api/auth/verify-2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: temp2faEmail,
          code: twoFactorCode.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Ce code est incorrect ou expiré. Vérifiez-le ou demandez-en un nouveau.");
        setIsLoading(false);
        return;
      }

      handleSuccessLogin(data.user);
    } catch {
      setError("La vérification a échoué. Réessayez dans un instant.");
      setIsLoading(false);
    }
  };

  const handleSuccessLogin = (user: any) => {
    if (user.sessionToken) {
      try { localStorage.setItem("novika_session_token", String(user.sessionToken)); } catch {}
    }
    localStorage.setItem("novika_user_email", user.email);
    localStorage.setItem("novika_active_role", user.role);
    localStorage.setItem("novika_user_verified", "true");
    // Boutique réelle du membre (et non la boutique de démonstration par défaut)
    const firstSlug: string | undefined = user.stores?.[0]?.slug;
    if (firstSlug) {
      localStorage.setItem("novika_login_store", firstSlug);
      document.cookie = `novika_login_store=${encodeURIComponent(firstSlug)}; path=/; max-age=${60 * 60 * 24 * 7}; samesite=lax`;
    }

    const rawRedirect = searchParams.get("redirect");
    const target = sanitizeInternalRedirect(rawRedirect, user.role, firstSlug);
    router.replace(target);
  };

  const fieldCls =
    "h-12 w-full rounded-[12px] border border-[color:var(--nv-line)] bg-white px-3.5 text-[15px] text-[color:var(--nv-ink)] placeholder:text-[#7A8A7F] transition-colors hover:border-[#0B0B0F]/40 focus:border-[#0B0B0F]";

  const primaryBtn =
    "h-12 w-full rounded-[12px] bg-[#0B0B0F] px-4 text-[15px] font-semibold text-[#FAF8F5] transition-[background-color,transform] hover:bg-[#1F1F26] active:translate-y-px disabled:cursor-not-allowed disabled:bg-[#0B0B0F]/55 flex items-center justify-center gap-2";

  return (
    <div className="min-h-screen bg-[color:var(--nv-paper)] text-[color:var(--nv-ink)] lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Panneau de marque : visible à partir de 1024 px */}
      <aside className="relative hidden flex-col justify-between bg-[#0B0B0F] p-14 text-[#F3EFE6] lg:flex">
        <Logo variant="full" tone="dark" size={32} className="-ml-1 self-start" />

        <div className="max-w-[30rem]">
          <p className="text-[clamp(2.5rem,3.6vw,3.5rem)] font-bold leading-[1.05] tracking-[-0.03em]">
            De la commande à l&apos;argent encaissé.
          </p>
          <p className="mt-6 max-w-[26rem] text-[17px] leading-relaxed text-[#D9E2D2]">
            Boutique, commandes, livreurs, stock et finances au même endroit, pour vendre en paiement à la livraison.
          </p>
        </div>

        <ol className="max-w-[30rem] divide-y divide-[#F3EFE6]/15 border-y border-[#F3EFE6]/15 text-[15px] text-[#D9E2D2]">
          <li className="py-3">Le client commande sur votre boutique</li>
          <li className="py-3">Une closeuse confirme la commande</li>
          <li className="py-3">Un livreur remet le colis</li>
          <li className="py-3">L&apos;argent encaissé est reversé et comptabilisé</li>
        </ol>
      </aside>

      <main className="flex min-h-screen flex-col justify-center px-5 py-10 sm:px-10 lg:min-h-0">
        <div className="nv-settle mx-auto w-full max-w-[400px]">
          {/* Logo seul sur téléphone et tablette */}
          <div className="mb-10 lg:hidden">
            <Logo variant="full" tone="light" size={32} className="-ml-1" />
          </div>

          <h1 className="text-[28px] font-bold leading-tight tracking-[-0.02em]">
            {is2faRequired ? "Vérification en deux étapes" : "Connexion"}
          </h1>
          <p className="mt-2 text-[15px] leading-relaxed text-[color:var(--nv-ink-soft)]">
            {is2faRequired
              ? "Saisissez le code à 6 chiffres envoyé à votre adresse e-mail."
              : "Réservé au propriétaire et à l'équipe de la boutique."}
          </p>

          {/* État de session (déconnexion, session expirée, inscription fermée) */}
          {statusMessage && !is2faRequired && (
            <div
              id="auth-session-status-message"
              role="status"
              className="mt-6 flex items-start gap-2.5 rounded-[12px] border border-[#E7D9A6] bg-[#FBF5DC] p-3.5 text-[14px] text-[#5C4A0E]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>{statusMessage}</p>
            </div>
          )}

          {isJustVerified && (
            <div role="status" className="mt-6 flex items-start gap-2.5 rounded-[12px] border border-[#BFD9C4] bg-[#E8F3EA] p-3.5 text-[14px] text-[#17432A]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>Adresse e-mail confirmée. Vous pouvez vous connecter.</p>
            </div>
          )}

          {/* ÉTAPE 1 : identifiants */}
          {!is2faRequired ? (
            <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
              <div>
                <label htmlFor="login-email" className="mb-1.5 block text-[14px] font-semibold">
                  Adresse e-mail
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  inputMode="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vous@exemple.com"
                  className={fieldCls}
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-baseline justify-between gap-3">
                  <label htmlFor="login-password" className="block text-[14px] font-semibold">
                    Mot de passe
                  </label>
                  <Link
                    href="/auth/mot-de-passe-oublie"
                    className="rounded text-[13px] font-medium text-[color:var(--nv-ink-soft)] underline decoration-[#0B0B0F]/30 underline-offset-4 transition-colors hover:text-[color:var(--nv-ink)] hover:decoration-[#0B0B0F]"
                  >
                    Mot de passe oublié
                  </Link>
                </div>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${fieldCls} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-[12px] text-[color:var(--nv-ink-soft)] transition-colors hover:text-[color:var(--nv-ink)]"
                  >
                    {showPassword ? <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" /> : <Eye className="h-[18px] w-[18px]" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              {error && (
                <div role="alert" className="flex items-start gap-2.5 rounded-[12px] border border-[#EBC4C4] bg-[#FBEDED] p-3.5 text-[14px] text-[#7A1F1F]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              {lockoutSeconds > 0 && (
                <p role="status" className="text-[14px] text-[color:var(--nv-ink-soft)]">
                  Connexion bloquée par sécurité. Nouvel essai possible dans <span className="num font-semibold text-[color:var(--nv-ink)]">{lockoutSeconds} s</span>.
                </p>
              )}

              <button type="submit" disabled={isLoading || lockoutSeconds > 0} className={primaryBtn}>
                {isLoading ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#FAF8F5] border-t-transparent" aria-hidden="true" />
                    <span>Connexion en cours</span>
                  </>
                ) : (
                  <span>Se connecter</span>
                )}
              </button>
            </form>
          ) : (
            /* ÉTAPE 2 : code à 6 chiffres */
            <form onSubmit={handle2faSubmit} className="mt-8 space-y-5" noValidate>
              <p className="rounded-[12px] border border-[color:var(--nv-line)] bg-white p-3.5 text-[14px] leading-relaxed text-[color:var(--nv-ink-soft)]">
                Code envoyé à <span className="break-all font-semibold text-[color:var(--nv-ink)]">{temp2faEmail}</span>. Il reste valable quelques minutes.
              </p>

              <div>
                <label htmlFor="login-code" className="mb-1.5 block text-[14px] font-semibold">
                  Code à 6 chiffres
                </label>
                <input
                  id="login-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  required
                  maxLength={6}
                  autoFocus
                  value={twoFactorCode}
                  onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="000000"
                  className={`${fieldCls} num text-center text-[22px] font-semibold tracking-[0.35em]`}
                />
              </div>

              {resendSuccess && (
                <div role="status" className="flex items-start gap-2.5 rounded-[12px] border border-[#BFD9C4] bg-[#E8F3EA] p-3.5 text-[14px] text-[#17432A]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{resendSuccess}</span>
                </div>
              )}

              {error && (
                <div role="alert" className="flex items-start gap-2.5 rounded-[12px] border border-[#EBC4C4] bg-[#FBEDED] p-3.5 text-[14px] text-[#7A1F1F]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <button type="submit" disabled={isLoading || twoFactorCode.length !== 6} className={primaryBtn}>
                {isLoading ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#FAF8F5] border-t-transparent" aria-hidden="true" />
                    <span>Vérification en cours</span>
                  </>
                ) : (
                  <span>Valider le code</span>
                )}
              </button>

              <div className="flex flex-col items-start gap-3 pt-1 text-[14px]">
                <button
                  type="button"
                  id="btn-resend-2fa"
                  onClick={handleResendCode}
                  disabled={resendCooldown > 0 || isResending}
                  className="flex items-center gap-2 rounded font-semibold underline decoration-[#0B0B0F]/30 underline-offset-4 transition-colors hover:decoration-[#0B0B0F] disabled:cursor-not-allowed disabled:text-[color:var(--nv-ink-soft)] disabled:no-underline"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isResending ? "animate-spin" : ""}`} aria-hidden="true" />
                  <span className="num">{resendCooldown > 0 ? `Renvoyer un code dans ${resendCooldown} s` : "Renvoyer un code"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIs2faRequired(false);
                    setTwoFactorCode("");
                    setError(null);
                    setResendSuccess(null);
                  }}
                  className="rounded text-[color:var(--nv-ink-soft)] underline decoration-[#0B0B0F]/30 underline-offset-4 transition-colors hover:text-[color:var(--nv-ink)] hover:decoration-[#0B0B0F]"
                >
                  Changer d&apos;adresse e-mail
                </button>
              </div>
            </form>
          )}

          <div className="mt-10 border-t border-[color:var(--nv-line)] pt-6">
            <InstallAppCard />
          </div>
        </div>
      </main>
    </div>
  );
}
