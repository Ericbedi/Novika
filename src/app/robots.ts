import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://novika-delta.vercel.app";
  return {
    sitemap: `${baseUrl}/sitemap.xml`,
    rules: [
      {
        userAgent: "*",
        allow: ["/boutique/", "/produits/", "/products/", "/$"],
        disallow: [
          "/app/",
          "/connexion",
          "/inscription",
          "/rejoindre",
          "/invitation/",
          "/api/",
          "/auth/",
        ],
      },
    ],
  };
}
