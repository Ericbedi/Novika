import type { MetadataRoute } from "next";
import { PLATFORM_URL } from "@/lib/platform-domain";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || PLATFORM_URL;
  return {
    sitemap: `${baseUrl}/sitemap.xml`,
    rules: [
      {
        // Robots d'espionnage et de collecte de boutiques : pas d'accès aux pages de vitrine.
        // Les robots qui respectent robots.txt s'arrêtent ici ; les autres ne sont pas bloqués par ce fichier.
        userAgent: [
          "AhrefsBot",
          "SemrushBot",
          "MJ12bot",
          "DotBot",
          "PetalBot",
          "BLEXBot",
          "DataForSeoBot",
          "Bytespider",
          "serpstatbot",
          "Barkrowler",
        ],
        disallow: ["/"],
      },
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
