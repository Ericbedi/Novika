import { listOwnerShops } from "@/server/auth/shop-owner";
import { NextRequest, NextResponse } from "next/server";
import { applyModelConfigToNewShop } from "@/server/shop-sync";
import { createAdminClient as createClient } from "@/lib/supabase/admin";
import { getAuthFromRequest } from "@/server/auth/request-auth";
import { getCountryByCode, getCountriesInSameCurrencyZone } from "@/config/countries";

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthFromRequest(req);
    if (!auth) {
      return NextResponse.json({ error: "Session absente ou expirée. Reconnectez-vous." }, { status: 401 });
    }
    const body = await req.json();
    const { name, country, whatsapp, brand } = body;
    // Le propriétaire est toujours le compte connecté (jamais une adresse fournie par le client)
    const ownerEmail: string = auth.email;
    const slug = body.slug || (name ? String(name).toLowerCase().trim().replace(/[^a-z0-9-]+/g, "-") : "");

    // La devise est celle du pays choisi (jamais celle envoyée par le navigateur)
    const countryInfo = getCountryByCode(typeof country === "string" ? country : "");
    const currency = countryInfo?.currency;

    if (!name || !slug || !country || !currency) {
      return NextResponse.json(
        { error: "Champs obligatoires manquants (nom, slug, pays, devise)." },
        { status: 400 }
      );
    }

    let cleanSlug = slug.toLowerCase().trim().replace(/[^a-z0-9-]+/g, "-");
    const supabase = await createClient();
    // Lien déjà pris : on ajoute un numéro (nom-2, nom-3…)
    {
      const base = cleanSlug;
      for (let i = 2; i < 30; i++) {
        const { data: taken } = await (supabase as any).from("shops").select("id").eq("slug", cleanSlug).maybeSingle();
        if (!taken) break;
        cleanSlug = `${base}-${i}`;
      }
    }

    // Règle Kelio : 1 e-mail = 1 boutique, sauf les administrateurs de la plateforme (plusieurs marques)
    const admins = (process.env.PLATFORM_ADMIN_EMAILS || "promisesbedi@gmail.com")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    const maxShops = admins.includes(ownerEmail.toLowerCase()) ? 20 : 1;
    const ownedShops = await listOwnerShops(supabase as any, ownerEmail);
    if ((ownedShops?.length || 0) >= maxShops) {
      return NextResponse.json(
        {
          error: "Un compte marchand ne peut créer qu'une seule boutique sur la plateforme.",
          existingStore: ownedShops?.[0],
        },
        { status: 409 }
      );
    }

    const secret = process.env.PRODUCT_SYNC_SECRET;
    if (!secret) {
      return NextResponse.json({ error: "Création de boutique non configurée sur le serveur." }, { status: 500 });
    }
    // Pays où la boutique vend : tous les pays qui utilisent la même monnaie (ex. les 8 pays du FCFA UEMOA)
    const zone = getCountriesInSameCurrencyZone(currency).map((c) => c.code);
    const asked = Array.isArray(body.servedCountries)
      ? body.servedCountries.map((c: unknown) => String(c).toUpperCase()).filter((c: string) => zone.includes(c))
      : [];
    const shippingCountries = Array.from(new Set([countryInfo!.code, ...(asked.length ? asked : zone)]));
    const brandData = {
      ...(brand && typeof brand === "object" ? brand : {}),
      whatsapp: whatsapp || undefined,
      shippingCountries,
    };
    const { data: created, error: shopErr } = await (supabase as any).rpc("shop_create_server", {
      p_secret: secret,
      p_name: name.trim(),
      p_slug: cleanSlug,
      p_country: country,
      p_currency: currency,
      p_owner_email: ownerEmail,
      p_city: typeof body.city === "string" ? body.city : "",
      p_brand: brandData,
    });
    if (shopErr || !created?.success) {
      const taken = created?.code === "SLUG_TAKEN";
      return NextResponse.json(
        { error: created?.error || "La boutique n'a pas pu être créée." },
        { status: taken ? 409 : 500 }
      );
    }
    const newShop = { id: created.id };
    // Configuration de départ de la plateforme (formulaire de commande, mise en page de la vitrine) : copiée une fois
    await applyModelConfigToNewShop(supabase, cleanSlug);

    return NextResponse.json({
      success: true,
      store: {
        id: newShop?.id || `store_${cleanSlug}`,
        name: name.trim(),
        slug: cleanSlug,
        country,
        currency,
        whatsappNumber: whatsapp || "",
        role: "owner",
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur serveur";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
