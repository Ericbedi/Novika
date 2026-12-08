import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";
import { mirrorImageList } from "@/lib/mirror-external-image";

/**
 * Recopie chez nous les photos produits encore hébergées ailleurs (ex. Shopify),
 * pour que la vitrine les affiche partout. Réservé à la direction de la boutique.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const storeSlug = String(body?.storeSlug || "");
    const auth = await authorizeShop(req, storeSlug);
    if (!auth.ok) return auth.res;
    if (!["owner", "admin", "manager"].includes(auth.role)) {
      return NextResponse.json({ success: false, error: "Seule la direction peut lancer cette opération." }, { status: 403 });
    }
    const supabase = auth.supabase as any;
    const secret = auth.secret;

    const { data: list, error: listErr } = await supabase.rpc("admin_products_list_server", { p_secret: secret, p_shop_slug: storeSlug });
    if (listErr || !list?.success) return NextResponse.json({ success: false, error: "Lecture des produits impossible." }, { status: 500 });

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const products: any[] = (list.products || []).filter((p: any) => p && !p.__deleted && !p.deleted && !p.deletedAt);
    const updated: any[] = [];
    let photosCopied = 0;
    const stillExternal: { product: string; urls: string[] }[] = [];
    const isExternal = (u: unknown) =>
      typeof u === "string" && /^https?:\/\//.test(u) && !u.includes("/storage/v1/object/public/product-media/");
    const urlOf = (item: unknown) => (typeof item === "string" ? item : (item as { url?: unknown } | null)?.url);
    for (const p of products) {
      const imgs = await mirrorImageList(storeSlug, p.images);
      const media = await mirrorImageList(storeSlug, p.mediaItems);
      // Après recopie : on relit ce qui reste hébergé ailleurs (les échecs sont visibles dans le résultat)
      const left = [
        ...((imgs.list as unknown[]) || []),
        ...((media.list as unknown[]) || []),
      ].map(urlOf).filter(isExternal) as string[];
      if (left.length > 0) stillExternal.push({ product: p.title || p.name || p.id, urls: left.slice(0, 3) });
      const changed = imgs.changed + media.changed;
      if (changed === 0) continue;
      photosCopied += changed;
      updated.push({ ...p, images: imgs.list, mediaItems: p.mediaItems ? media.list : p.mediaItems, updatedAt: new Date().toISOString() });
    }

    if (updated.length > 0) {
      const { data: up, error: upErr } = await supabase.rpc("admin_products_upsert_server", { p_secret: secret, p_shop_slug: storeSlug, p_products: updated });
      if (upErr || !up?.success) return NextResponse.json({ success: false, error: "Enregistrement impossible." }, { status: 500 });
      await supabase.rpc("sync_products_server", { p_secret: secret, p_shop_slug: storeSlug, p_products: updated });
    }

    return NextResponse.json({
      success: true,
      productsUpdated: updated.length,
      photosCopied,
      productsWithPhotosStillExternal: stillExternal.length,
      stillExternal,
    });
  } catch (err: unknown) {
    return NextResponse.json({ success: false, error: err instanceof Error ? err.message : "Erreur" }, { status: 500 });
  }
}
