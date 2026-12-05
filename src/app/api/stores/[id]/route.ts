import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient as createClient } from "@/lib/supabase/admin";
import { authorizeShop } from "@/server/auth/shop-access";
import { getAuthFromRequest } from "@/server/auth/request-auth";
import { getShopById, shopToStore } from "@/server/stores/shops-db";
import { getCountryByCode } from "@/config/countries";
import { canEditStore, canDeleteStore } from "@/config/permissions";
import type { UserRole } from "@/server/data/types";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const UpdateStoreSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(250).optional(),
  whatsappNumber: z.string().trim().min(8).max(20).optional(),
  country: z.string().length(2).optional(),
  fxRateXof: z.number().positive().max(1000000000).nullable().optional(),
});

const DeleteStoreSchema = z.object({ confirmName: z.string().min(1) });

const fail = (error: string, status: number) => NextResponse.json({ success: false, error }, { status });

/** Charge la boutique et vérifie que la session y a droit. */
async function resolve(req: NextRequest, id: string) {
  if (!UUID.test(id)) return { res: fail("Boutique introuvable.", 404) } as const;
  const secret = process.env.PRODUCT_SYNC_SECRET;
  if (!secret) return { res: fail("Serveur non configuré.", 500) } as const;
  const auth = await getAuthFromRequest(req);
  if (!auth) return { res: fail("Session absente ou expirée.", 401) } as const;
  const supabase = await createClient();
  const shop = await getShopById(supabase, secret, id);
  if (!shop) return { res: fail("Boutique introuvable.", 404) } as const;
  const access = await authorizeShop(req, shop.slug);
  if (!access.ok) return { res: access.res } as const;
  return { shop, auth, supabase, secret } as const;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await resolve(req, id);
  if ("res" in r) return r.res;
  return NextResponse.json({ store: shopToStore(r.shop, r.auth.role) });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const r = await resolve(req, id);
    if ("res" in r) return r.res;
    if (!canEditStore(r.auth.role as UserRole)) return fail("Accès refusé : seuls le propriétaire et les administrateurs modifient la boutique.", 403);

    const parsed = UpdateStoreSchema.safeParse(await req.json());
    if (!parsed.success) return fail("Données de modification invalides.", 400);
    const u = parsed.data;

    const brand: Record<string, string | number | null> = {};
    if (u.description !== undefined) brand.description = u.description;
    if (u.whatsappNumber !== undefined) brand.whatsapp = u.whatsappNumber;
    if (u.fxRateXof !== undefined) brand.fx_rate_xof = u.fxRateXof;

    let currency: string | null = null;
    if (u.country && u.country !== r.shop.country_code) {
      const c = getCountryByCode(u.country);
      if (!c) return fail("Pays non pris en charge.", 400);
      currency = c.currency;
    }

    const { data, error } = await (r.supabase as any).rpc("shop_update_server", {
      p_secret: r.secret,
      p_id: id,
      p_name: u.name ?? null,
      p_country: u.country ?? null,
      p_currency: currency,
      p_brand: brand,
    });
    if (error || !data?.success) {
      if (data?.error === "country_locked") return fail("Le pays ne peut plus changer : la boutique a déjà des commandes.", 409);
      return fail("Modification impossible pour le moment.", 400);
    }

    const fresh = await getShopById(r.supabase, r.secret, id);
    return NextResponse.json({
      success: true,
      store: fresh ? shopToStore(fresh, r.auth.role) : undefined,
      message: "Boutique mise à jour.",
    });
  } catch {
    return fail("Erreur interne.", 500);
  }
}

/** Suppression définitive : la boutique et toutes ses données. Réservée au propriétaire, avec confirmation du nom. */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const r = await resolve(req, id);
    if ("res" in r) return r.res;
    if (!canDeleteStore(r.auth.role as UserRole)) return fail("Accès refusé : seul le propriétaire supprime une boutique.", 403);

    const parsed = DeleteStoreSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) return fail("Saisissez le nom de la boutique pour confirmer.", 400);

    const { data, error } = await (r.supabase as any).rpc("shop_delete_server", {
      p_secret: r.secret,
      p_id: id,
      p_confirm_name: parsed.data.confirmName,
    });
    if (error || !data?.success) {
      if (data?.error === "name_mismatch") return fail("Le nom saisi ne correspond pas au nom de la boutique.", 400);
      return fail("Suppression impossible pour le moment.", 400);
    }
    return NextResponse.json({ success: true, message: "Boutique supprimée définitivement." });
  } catch {
    return fail("Erreur interne.", 500);
  }
}
