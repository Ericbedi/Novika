import type { MetadataRoute } from "next";
import { PLATFORM_URL } from "@/lib/platform-domain";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || PLATFORM_URL;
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
