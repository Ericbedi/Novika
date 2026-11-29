import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";

export const dynamic = "force-dynamic";

/** Clés de stock : le stock physique appartient à la boutique d'origine, il n'est jamais copié. */
const STOCK_KEYS = ["stock", "stockCount", "physicalStock", "availableStock", "reservedStock"];
/** Informations propres à la boutique d'origine ou à son historique. */
const DROP_KEYS = ["importedAt", "importBatchId", "deletedAt", "auditTrail", "__deleted", "ownerEmail", "short_code", "shortCode", "shortcode"];

/**
 * Copie des produits d'une boutique vers une autre boutique du même propriétaire :
 * fiche complète (photos, description, variantes, offres), publiée directement, avec un slug unique.
 * POST { fromStore, toStore, productIds: string[] }
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const fromStore = String(body.fromStore || "").replace(/[^a-z0-9-]/gi, "");
  const toStore = String(body.toStore || "").replace(/[^a-z0-9-]/gi, "");
  const ids: string[] = Array.isArray(body.productIds) ? body.productIds.map((x: unknown) => String(x)).slice(0, 50) : [];
  if (!fromStore || !toStore || fromStore === toStore || ids.length === 0) {
    return NextResponse.json({ success: false, error: "Choisissez au moins un produit et une autre boutique." }, { status: 400 });
  }

  // Les deux boutiques doivent appartenir au compte connecté (ou à son équipe) ; seule la direction copie.
  const from = await authorizeShop(req, fromStore);
  if (!from.ok) return from.res;
  const to = await authorizeShop(req, toStore);
  if (!to.ok) return to.res;
  if (!["owner", "admin", "manager"].includes(from.role)) {
    return NextResponse.json({ success: false, error: "Seule la direction peut copier des produits." }, { status: 403 });
  }
  const supabase = from.supabase as any;
  const secret = from.secret;

  const { data: list, error: listErr } = await supabase.rpc("admin_products_list_server", { p_secret: secret, p_shop_slug: fromStore });
  if (listErr || !list?.success) return NextResponse.json({ success: false, error: "Lecture de la boutique d'origine impossible." }, { status: 500 });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sources: any[] = (list.products || []).filter((p: any) => p && !p.__deleted && !p.deleted && !p.deletedAt && ids.includes(p.id));
  if (sources.length === 0) return NextResponse.json({ success: false, error: "Produit introuvable dans la boutique d'origine." }, { status: 404 });

  const now = new Date().toISOString();
  const copies = sources.map((src) => {
    const id = `prod_cp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const c: Record<string, any> = JSON.parse(JSON.stringify(src));
    for (const k of DROP_KEYS) delete c[k];
    for (const k of STOCK_KEYS) c[k] = 0;
    if (Array.isArray(c.variants)) {
      c.variants = c.variants.map((v: any) => ({ ...v, stock: 0, stockCount: 0 }));
    }
    c.trackQuantity = false;
    c.trackStock = false;
    c.id = id;
    c.legacy_id = id;
    c.storeId = toStore;
    c.shop_id = toStore;
    c.storeSlug = toStore;
    c.shortCode = Math.random().toString(36).slice(2, 8);
    c.short_code = c.shortCode;
    // Publié directement sur la vitrine de la boutique d'arrivée
    c.status = "active";
    c.productStatus = "active";
    c.published_to_storefront = true;
    c.createdAt = now;
    c.updatedAt = now;
    return c;
  });

  const { data: up, error: upErr } = await supabase.rpc("admin_products_upsert_server", { p_secret: secret, p_shop_slug: toStore, p_products: copies });
  if (upErr || !up?.success) return NextResponse.json({ success: false, error: "Enregistrement dans la boutique d'arrivée impossible." }, { status: 500 });

  // Relecture : le serveur a pu rendre le slug unique (adresse /produits/<slug> sans nom de boutique)
  const { data: after } = await supabase.rpc("admin_products_list_server", { p_secret: secret, p_shop_slug: toStore });
  const finalById = new Map<string, any>((after?.products || []).map((p: any) => [p.id, p]));
  const toPublish = copies.map((c) => {
    const f = finalById.get(c.id) || c;
    const p: Record<string, any> = { ...f };
    for (const k of STOCK_KEYS) delete p[k]; // pas de stock inventé sur la vitrine
    return p;
  });

  let published = 0;
  try {
    const { data: sync } = await supabase.rpc("sync_products_server", { p_secret: secret, p_shop_slug: toStore, p_products: toPublish });
    published = Number(sync?.synced_count) || 0;
  } catch {
    /* la fiche admin existe ; la publication peut être relancée depuis la liste */
  }

  return NextResponse.json({
    success: true,
    copied: toPublish.map((p) => ({ id: p.id, title: p.title || p.name || "", slug: p.slug || "" })),
    published,
  });
}
