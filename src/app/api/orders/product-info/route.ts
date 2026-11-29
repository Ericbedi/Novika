import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";

export const dynamic = "force-dynamic";

/**
 * Fiche produit simplifiée pour l'équipe (closers, livreurs) : de quoi présenter le produit au client.
 * Ne renvoie jamais les prix d'achat, marges ni fournisseurs.
 * GET ?store=…&ref=<identifiant>&slug=<slug>&title=<titre>
 */
export async function GET(req: NextRequest) {
  const store = req.nextUrl.searchParams.get("store") || "";
  const ref = (req.nextUrl.searchParams.get("ref") || "").trim();
  const slug = (req.nextUrl.searchParams.get("slug") || "").trim().toLowerCase();
  const title = (req.nextUrl.searchParams.get("title") || "").trim().toLowerCase();
  const a = await authorizeShop(req, store);
  if (!a.ok) return a.res;
  const { data, error } = await (a.supabase as any).rpc("admin_products_list_server", { p_secret: a.secret, p_shop_slug: store });
  if (error || !data?.success) return NextResponse.json({ success: false, error: "Lecture impossible." }, { status: 500 });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const list: any[] = (data.products || []).filter((p: any) => !p?.deleted);
  const norm = (v: unknown) => String(v || "").trim().toLowerCase();
  const p =
    list.find((x) => ref && (x.id === ref || x.legacy_id === ref)) ||
    list.find((x) => slug && norm(x.slug) === slug) ||
    list.find((x) => title && (norm(x.title) === title || norm(x.name) === title));
  if (!p) return NextResponse.json({ success: true, product: null });
  const images: string[] = (Array.isArray(p.images) ? p.images : []).filter((u: unknown) => typeof u === "string" && /^https?:\/\//i.test(u)).slice(0, 5);
  const variants = Array.isArray(p.variants)
    ? p.variants.slice(0, 20).map((v: any) => ({ name: String(v?.title || v?.name || v?.label || "").slice(0, 80), price: Number(v?.price) || undefined })).filter((v: any) => v.name)
    : [];
  return NextResponse.json({
    success: true,
    product: {
      title: p.title || p.name || "",
      price: Number(p.price) || Number(p.salePrice) || 0,
      compareAtPrice: Number(p.compareAtPrice) || 0,
      image: images[0] || null,
      images,
      description: typeof p.description === "string" ? p.description : "",
      variants,
    },
  });
}
