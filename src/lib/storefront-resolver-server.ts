import { groupAvailabilityRows } from "@/lib/variant-rows";
import { Store, Product } from "@/server/data/types";
import { StorefrontData } from "@/server/data/storefront-types";
import { formatStoreSlugToName, createEmptyStorefront, ResolvedStorefront, setMemoryStore, setMemoryStorefront } from "./storefront-resolver";
import { saveShopProductsList } from "./products-store";
import { createPublicClient } from "./supabase/public";
import { getCountryByCode } from "@/config/countries";
import { applyHomeConfig } from "./storefront-home-config";
import { mergeStorefrontExtras } from "./storefront-extras";
import { cache } from "react";

/** Une seule lecture de la base par requête (la page et ses métadonnées partagent le résultat). */
export const resolveStorefrontDataAsync = cache(resolveStorefrontDataAsyncImpl);

async function resolveStorefrontDataAsyncImpl(storeSlug: string): Promise<ResolvedStorefront> {
  let store: Store = {
    id: `store_${storeSlug}`,
    name: formatStoreSlugToName(storeSlug),
    slug: storeSlug,
    country: "TG",
    countryName: "Togo",
    flag: "🇹🇬",
    currency: "XOF",
    whatsappNumber: "",
    role: "owner",
  };

  let products: Product[] = [];

  // Toutes les lectures indépendantes partent en même temps (au lieu de l'une après l'autre)
  const sb = createPublicClient();
  const brandHomeP = Promise.all([
    (sb as any).rpc("shop_brand_public", { p_slug: storeSlug }),
    (sb as any).rpc("shop_home_public", { p_slug: storeSlug }),
  ]).catch(() => [null, null]);

  try {
    const supabase = sb;

    // 1. Boutique et produits (en parallèle)
    const [{ data: dbShop }, availRes] = await Promise.all([
      (supabase as any).from("shops").select("id,name,slug,country_code,primary_currency").eq("slug", storeSlug).maybeSingle(),
      (supabase as any).from("product_availability").select("*").eq("shop_slug", storeSlug),
    ]);

    if (dbShop) {
      store = {
        id: dbShop.id,
        name: dbShop.name,
        slug: dbShop.slug,
        country: dbShop.country_code || "TG",
        countryName: getCountryByCode(dbShop.country_code || "TG")?.name || "Togo",
        flag: String.fromCodePoint(...[...(dbShop.country_code || "TG").toUpperCase()].map((ch) => 127397 + ch.charCodeAt(0))),
        currency: dbShop.primary_currency || "XOF",
        whatsappNumber: "",
        role: "owner",
      };
    }

    // 2. Produits depuis product_availability
    const dbProducts = availRes?.data;

    if (dbProducts && dbProducts.length > 0) {
      const grouped = groupAvailabilityRows(dbProducts as any[]);
      products = grouped.map(({ row: r, variants: gv }): any => ({
        id: r.product_id,
        legacy_id: r.legacy_id || undefined,
        name: r.name,
        title: r.name,
        slug: r.slug,
        shortCode: r.short_code || r.slug?.slice(0, 6) || "prod01",
        short_code: r.short_code || r.slug?.slice(0, 6) || "prod01",
        description: r.description || "",
        category: r.category || "Santé & Bien-être",
        collection: r.category || "Santé & Bien-être",
        images: [r.image_url || "/products/serum-eclat.png"],
        salePrice: Number(r.sale_price) || 0,
        compareAtPrice: Number(r.compare_at_price) || 0,
        costPrice: 0,
        stock: r.stock_tracked === false || Number(r.available_stock) <= 0 ? 9999 : Number(r.available_stock),
        status: r.status || "active",
        productStatus: r.status || "active",
        stockStatus: "in_stock" as const,
        physicalStock: Number(r.physical_stock) || 0,
        reservedStock: 0,
        availableStock: r.stock_tracked === false || Number(r.available_stock) <= 0 ? 9999 : Number(r.available_stock),
        published_to_storefront: Boolean(r.published_to_storefront),
        sku: r.variant_title || "DEFAULT-SKU",
        variants: gv,
      }));

      // Variantes/offres de l'admin et toutes les photos : chargées en parallèle
      const extrasP = mergeStorefrontExtras(supabase, storeSlug, products as any[]);
      // Toutes les photos de chaque produit (la vue n'expose que la première) : miniatures sous l'image principale
      try {
        const ids = products.map((p: any) => p.id).filter(Boolean);
        if (ids.length) {
          const { data: mediaRows } = await (supabase as any)
            .from("product_media")
            .select("product_id, media_url, position, media_type")
            .in("product_id", ids)
            .order("position", { ascending: true });
          const byProduct = new Map<string, string[]>();
          for (const m of (mediaRows || []) as any[]) {
            if (m.media_type && m.media_type !== "image") continue;
            const list = byProduct.get(m.product_id) || [];
            if (m.media_url && !list.includes(m.media_url)) list.push(m.media_url);
            byProduct.set(m.product_id, list);
          }
          for (const p of products as any[]) {
            const imgs = byProduct.get(p.id);
            if (imgs && imgs.length) p.images = imgs;
          }
        }
      } catch {
        /* première image seulement */
      }

      await extrasP;

      // Enregistrement en mémoire pour que les routes enfants et fonctions synchrones aient accès aux produits
      saveShopProductsList(storeSlug, products);
    }
  } catch (err) {
    console.warn("[Storefront Resolver Server] Supabase lookup error:", err);
  }

  const activeProducts = (products || []).filter(
    (p) => (p.productStatus === "active" || p.status === "active") && !p.hiddenFromCatalog
  );

  // Identité et personnalisation enregistrées par le vendeur (même rendu sur mobile et navigateur)
  let brand: { tagline?: string; description?: string; whatsapp?: string } = {};
  let homeConfig: unknown = {};
  try {
    const [b, h] = (await brandHomeP) as any[];
    if (b?.data?.brand && typeof b.data.brand === "object") brand = b.data.brand;
    homeConfig = h?.data || {};
  } catch {
    /* valeurs par défaut */
  }

  let storefront: StorefrontData = createEmptyStorefront(storeSlug, store.name, brand);
  storefront = applyHomeConfig(storefront, homeConfig);
  storefront.isPublished = true;

  const isPreparationMode = !storefront.isPublished || activeProducts.length === 0;

  setMemoryStore(storeSlug, store);
  setMemoryStorefront(storeSlug, storefront);

  return {
    store,
    storefront,
    products,
    activeProducts,
    deliveredOrdersCount: 0,
    averageRating: null,
    totalReviewsCount: 0,
    isPreparationMode,
    canPublish: activeProducts.length > 0,
  };
}
