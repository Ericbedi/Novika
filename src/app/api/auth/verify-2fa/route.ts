import { SESSION_COOKIE, signSessionToken } from "@/lib/session-token";
import { NextRequest, NextResponse } from "next/server";
import { verify2FACode } from "@/server/auth/password-security";
import { createServerSession } from "@/server/auth/session-manager";
import { recordLoginSuccess } from "@/server/auth/rate-limiter";
import { isOwnerEmail, getOwnerEmail } from "@/config/owner";
import { teamRpc } from "@/server/auth/team-store";
import { createAdminClient as createClient } from "@/lib/supabase/admin";
import { listOwnerShops } from "@/server/auth/shop-owner";
import { logAuthAudit } from "@/lib/audit-auth";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, code } = body;
    const clientIp = req.headers.get("x-forwarded-for") || "127.0.0.1";

    if (!email || !code) {
      return NextResponse.json(
        { error: "L'adresse e-mail et le code à 6 chiffres sont obligatoires." },
        { status: 400 }
      );
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Vérification du code 2FA
    const verification = verify2FACode(normalizedEmail, code);
    if (!verification.success) {
      logAuthAudit({
        event: "login_failure",
        userEmailMasked: normalizedEmail,
        ip: clientIp,
        details: "Échec de validation du code 2FA.",
      });

      return NextResponse.json(
        { error: verification.error || "Code de validation 2FA incorrect ou expiré." },
        { status: 401 }
      );
    }

    // Détermination du rôle
    const isOwner = isOwnerEmail(normalizedEmail);

    let userRole: string;
    let memberName: string | null = null;
    let memberSlugs: string[] | null = null;
    if (isOwner) {
      userRole = "owner";
    } else {
      const m = await teamRpc("team_login_get_server", { p_email: normalizedEmail });
      if (!m?.success || !m.active) {
        return NextResponse.json({ error: "Identifiants incorrects." }, { status: 401 });
      }
      userRole = m.role;
      memberName = m.name || null;
      memberSlugs = Array.isArray(m.store_slugs) ? m.store_slugs : [];
    }

    let shopRows: { id: string; name: string; slug: string; country_code: string; primary_currency: string }[] = [];
    try {
      const supabaseStores = await createClient();
      if (memberSlugs) {
        if (memberSlugs.length) {
          const { data: rows } = await (supabaseStores as any).from("shops").select("id,name,slug,country_code,primary_currency").in("slug", memberSlugs);
          shopRows = rows || [];
        }
      } else {
        shopRows = (await listOwnerShops(supabaseStores, normalizedEmail)) as typeof shopRows;
      }
    } catch {
      shopRows = [];
    }
    const sessionStores = shopRows.map((r) => ({ id: r.id, name: r.name, slug: r.slug, country: r.country_code, currency: r.primary_currency }));

    // Création de session
    recordLoginSuccess(normalizedEmail, clientIp);
    const session = createServerSession({
      userEmail: normalizedEmail,
      role: userRole,
      ipAddress: clientIp,
      deviceInfo: req.headers.get("user-agent") || "Navigateur Web (2FA validée)",
    });

    logAuthAudit({
      event: "login_success",
      userEmailMasked: normalizedEmail,
      role: userRole,
      ip: clientIp,
      details: "Validation 2FA réussie. Session établie.",
    });

    const response = NextResponse.json({
      success: true,
      user: {
        id: session.id,
        email: normalizedEmail,
        fullName: memberName || normalizedEmail.split("@")[0],
        role: userRole,
        hasStores: sessionStores.length > 0,
        stores: sessionStores,
      },
    });

    const sessionPayload = JSON.stringify({
      id: session.id,
      email: normalizedEmail,
      role: userRole,
      createdAt: Date.now(),
    });

    const signedToken = await signSessionToken({ email: normalizedEmail, role: userRole });
    if (signedToken) {
      response.cookies.set(SESSION_COOKIE, signedToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
    }
    response.cookies.set("novika_session", sessionPayload, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    response.cookies.set("novika_active_role", userRole, {
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
      sameSite: "lax",
    });
    response.cookies.set("novika_user_email", normalizedEmail, {
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
      sameSite: "lax",
    });
    response.cookies.set("afribuilder_session", "true", {
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
      sameSite: "lax",
    });

    return response;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur serveur";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
