import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { allowRequest, clientIp, TOO_MANY } from "@/server/rate-limit";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, code } = body;

    if (!email || !code || typeof code !== "string" || code.trim().length !== 6) {
      return NextResponse.json(
        { error: "Adresse email et code à 6 chiffres obligatoires." },
        { status: 400 }
      );
    }

    const normalizedEmail = email.trim().toLowerCase();
    const cleanCode = code.trim();

    const supabase = await createClient();
    // Anti force brute sur le code à 6 chiffres
    if (!(await allowRequest(supabase, `vcode:email:${normalizedEmail}`, 6, 900)) || !(await allowRequest(supabase, `vcode:ip:${clientIp(req)}`, 20, 900))) {
      return NextResponse.json(TOO_MANY, { status: 429 });
    }

    // 0. Si le compte est déjà vérifié (ex: utilisateur ayant cliqué sur le lien de confirmation reçu par e-mail)
    try {
      const { data: existingAccount } = await (supabase as any)
        .from("merchant_accounts")
        .select("is_verified")
        .eq("email", normalizedEmail)
        .maybeSingle();

      if (existingAccount?.is_verified) {
        return NextResponse.json({
          success: true,
          source: "already_verified",
          message: "Adresse e-mail confirmée avec succès.",
        });
      }
    } catch {
      // Poursuivre la vérification
    }

    // 1. Tenter la validation via Supabase Auth
    try {
      const { data: authData, error: authError } = await supabase.auth.verifyOtp({
        email: normalizedEmail,
        token: cleanCode,
        type: "email",
      });

      if (!authError && authData.session) {
        await (supabase as any)
          .from("merchant_accounts")
          .update({ is_verified: true, updated_at: new Date().toISOString() })
          .eq("email", normalizedEmail);

        return NextResponse.json({
          success: true,
          source: "supabase_auth",
          user: authData.user,
          message: "Adresse e-mail vérifiée avec succès via Supabase Auth.",
        });
      }
    } catch {
      // Poursuivre vers la vérification de la table email_verification_codes
    }

    // 2. Vérification dans la table Supabase email_verification_codes
    const { data: codeRecord } = await (supabase as any)
      .from("email_verification_codes")
      .select("*")
      .eq("email", normalizedEmail)
      .eq("code", cleanCode)
      .eq("used", false)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (codeRecord) {
      // Marquer le code comme consommé
      await (supabase as any)
        .from("email_verification_codes")
        .update({ used: true })
        .eq("id", codeRecord.id);

      // Activer définitivement le compte marchand
      await (supabase as any)
        .from("merchant_accounts")
        .update({ is_verified: true, updated_at: new Date().toISOString() })
        .eq("email", normalizedEmail);

      return NextResponse.json({
        success: true,
        source: "database",
        message: "Adresse e-mail vérifiée avec succès.",
      });
    }

    return NextResponse.json(
      { error: "Code de vérification incorrect ou expiré. Veuillez vérifier votre e-mail ou demander un nouveau code." },
      { status: 400 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur serveur";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
