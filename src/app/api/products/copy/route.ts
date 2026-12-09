import { mirrorImageList } from "@/lib/mirror-external-image";
import { shortSlug } from "@/lib/slug";
import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";

export const dynamic = "force-dynamic";

/** Clés de stock : le stock physique appartient à la boutique d'origine, il n'est jamais copié. */
const STOCK_KEYS = ["stock", "stockCount", "physicalStock", "availableStock", "reservedStock"];
/** Informations propres à la boutique d'origine ou à son historique. */
const DROP_KEYS = ["importedAt", "importBatchId", "deletedAt", "auditTrail", "__deleted", "ownerEmail", "short_code", "shortCode", "shortcode"];

/** Champs de prix convertis lors d'une copie vers une boutique dans une autre devise. */
const PRICE_KEYS = ["price", "salePrice", "compareAtPrice", "originalPrice", "costPrice", "purchasePrice", "deliveryFee"];

function scale(v: unknown, f: number): unknown {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.round(n * f) : v;
}

/** Convertit les prix d'une fiche (et de ses variantes et remises fixes) avec le facteur de change. */
function convertPrices(c: Record<string, any>, f: number) {
  for (const k of PRICE_KEYS) if (k in c) c[k] = scale(c[k], f);
  if (Array.isArray(c.variants)) {
    c.variants = c.variants.map((v: any) => {
      const o = { ...v };
      for (const k of PRICE_KEYS) if (k in o) o[k] = scale(o[k], f);
      return o;
    });
  }
  if (Array.isArray(c.offers)) {
    c.offers = c.offers.map((o: any) => (o && o.discountType === "fixed" ? { ...o, discountValue: scale(o.discountValue, f) } : o));
  }
  // Formules par quantité affichées sur la vitrine : leurs prix suivent aussi la devise
  if (Array.isArray(c.quantityOffers)) {
    c.quantityOffers = c.quantityOffers.map((o: any) =>
      o ? { ...o, unitPrice: scale(o.unitPrice, f), totalPrice: scale(o.totalPrice, f) } : o
    );
  }
  const groupOffers = c.quantityOfferGroup?.offers;
  if (Array.isArray(groupOffers)) {
    c.quantityOfferGroup = {
      ...c.quantityOfferGroup,
      offers: groupOffers.map((o: any) => (o && o.discountType === "fixed" ? { ...o, discountValue: scale(o.discountValue, f) } : o)),
    };
  }
}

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

  // Devises des deux boutiques : si elles diffèrent, les prix sont convertis avec le taux saisi dans les paramètres de chaque boutique.
  const { data: shopsRes } = await supabase.rpc("shops_overview_server", { p_secret: secret, p_email: null, p_slugs: [fromStore, toStore] });
  const shopList: any[] = shopsRes?.success && Array.isArray(shopsRes.shops) ? shopsRes.shops : [];
  const fromShop = shopList.find((s) => s.slug === fromStore);
  const toShop = shopList.find((s) => s.slug === toStore);
  if (!fromShop || !toShop) return NextResponse.json({ success: false, error: "Lecture des devises impossible." }, { status: 500 });
  const fromCur = String(fromShop.currency || "XOF").toUpperCase();
  const toCur = String(toShop.currency || "XOF").toUpperCase();
  const rateOf = (cur: string, shop: any): number | null =>
    cur === "XOF" || cur === "XAF" ? 1 : Number(shop?.brand?.fx_rate_xof) > 0 ? Number(shop.brand.fx_rate_xof) : null;
  const fromRate = rateOf(fromCur, fromShop);
  const toRate = rateOf(toCur, toShop);
  if (fromCur !== toCur && (!fromRate || !toRate)) {
    const missing = !fromRate ? fromCur : toCur;
    return NextResponse.json({ success: false, error: `Renseigne le taux de change ${missing} → FCFA dans les paramètres de la boutique avant de copier.` }, { status: 400 });
  }
  // 1 unité de la boutique d'origine = factor unités de la boutique d'arrivée
  const factor = fromCur === toCur ? 1 : (fromRate as number) / (toRate as number);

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
    if (factor !== 1) convertPrices(c, factor);
    for (const k of STOCK_KEYS) c[k] = 0;
    if (Array.isArray(c.variants)) {
      c.variants = c.variants.map((v: any) => ({ ...v, stock: 0, stockCount: 0 }));
    }
    c.trackQuantity = false;
    c.trackStock = false;
    // Un slug provisoire (« nouveau-produit… ») est remplacé par un slug tiré du titre
    const currentSlug = String(c.slug || "");
    if (!currentSlug || /^nouveau-produit/.test(currentSlug)) {
      const fromTitle = shortSlug(String(c.title || c.name || ""), "");
      if (fromTitle) {
        c.slug = fromTitle;
        c.seo = { ...(c.seo && typeof c.seo === "object" ? c.seo : {}), slug: fromTitle };
      }
    }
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

  // Photos hébergées ailleurs (ex. Shopify) : on les recopie dans notre stockage pour qu'elles s'affichent partout
  for (const c of copies) {
    c.images = (await mirrorImageList(toStore, c.images)).list;
    if (Array.isArray(c.mediaItems)) c.mediaItems = (await mirrorImageList(toStore, c.mediaItems)).list;
  }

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
