import type { MetadataRoute } from "next";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface SitemapShop {
  slug: string;
  domain: string | null;
  products: { slug: string; updated_at: string }[];
}

/** Sitemap lu en base : chaque boutique, sa page d'accueil, son catalogue, son contact et ses produits publiés. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://novika-delta.vercel.app";
  const entries: MetadataRoute.Sitemap = [{ url: baseUrl, changeFrequency: "monthly", priority: 0.5 }];

  let shops: SitemapShop[] = [];
  try {
    const supabase = await createClient();
    const { data } = await (supabase as any).rpc("sitemap_public");
    if (Array.isArray(data)) shops = data as SitemapShop[];
  } catch {
    return entries;
  }

  for (const shop of shops) {
    // Domaine personnalisé actif : adresses /products/<slug> ; sinon adresse courte /produits/<slug> de la plateforme
    const root = shop.domain ? `https://${shop.domain}` : `${baseUrl}/boutique/${shop.slug}`;
    const productPath = shop.domain ? "products" : "produits";
    const productBase = shop.domain ? root : baseUrl;
    entries.push(
      { url: root, changeFrequency: "daily", priority: 1 },
      { url: `${root}/catalogue`, changeFrequency: "daily", priority: 0.9 },
      { url: `${root}/contact`, changeFrequency: "monthly", priority: 0.5 }
    );
    for (const p of shop.products || []) {
      if (!p?.slug) continue;
      entries.push({
        url: `${productBase}/${productPath}/${encodeURIComponent(p.slug)}`,
        lastModified: p.updated_at ? new Date(p.updated_at) : undefined,
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }
  }
  return entries;
}
