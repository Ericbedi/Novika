import "server-only";

/**
 * Allège une photo avant de l'enregistrer dans le stockage (bucket product-media).
 *
 * Pourquoi : chaque visiteur télécharge la photo d'origine. Des PNG de 2 à 3 Mo font
 * dépasser le quota de bande passante Supabase et ralentissent les pages sur mobile.
 *
 * Ce que fait la fonction :
 * - réduit l'image à 1600 px au plus (largeur ou hauteur), sans jamais l'agrandir ;
 * - la convertit en WebP (qualité 80), en gardant la transparence ;
 * - respecte l'orientation des photos de téléphone ;
 * - laisse les GIF tels quels (animation conservée) ;
 * - garde l'original si la version allégée n'est pas plus petite, ou si l'outil
 *   de compression n'est pas disponible : l'envoi ne bloque jamais à cause d'elle.
 */

export const OPTIMIZED_MAX_DIMENSION = 1600;
export const OPTIMIZED_WEBP_QUALITY = 80;

export type OptimizedImage = {
  buffer: Buffer;
  mimeType: string;
  extension: "gif" | "png" | "jpg" | "webp";
  optimized: boolean;
};

function extensionFor(mimeType: string): OptimizedImage["extension"] {
  if (mimeType === "image/gif") return "gif";
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/jpeg") return "jpg";
  return "webp";
}

type SharpFactory = (input: Buffer, options?: Record<string, unknown>) => {
  rotate: () => ReturnType<SharpFactory>;
  resize: (options: Record<string, unknown>) => ReturnType<SharpFactory>;
  webp: (options: Record<string, unknown>) => ReturnType<SharpFactory>;
  toBuffer: () => Promise<Buffer>;
};

let sharpPromise: Promise<SharpFactory | null> | null = null;

/** sharp est fourni avec Next.js (optimisation d'images) ; s'il manque, on renvoie null. */
async function loadSharp(): Promise<SharpFactory | null> {
  if (!sharpPromise) {
    sharpPromise = import("sharp")
      .then((mod) => ((mod as { default?: unknown }).default ?? mod) as SharpFactory)
      .catch((err) => {
        console.warn("[optimize-image] sharp indisponible, images envoyées sans compression", err?.message);
        return null;
      });
  }
  return sharpPromise;
}

export async function optimizeImageForStorage(buffer: Buffer, mimeType: string): Promise<OptimizedImage> {
  const original: OptimizedImage = { buffer, mimeType, extension: extensionFor(mimeType), optimized: false };
  if (mimeType === "image/gif") return original;

  const sharp = await loadSharp();
  if (!sharp) return original;

  try {
    const out = await sharp(buffer, { failOn: "none" })
      .rotate()
      .resize({
        width: OPTIMIZED_MAX_DIMENSION,
        height: OPTIMIZED_MAX_DIMENSION,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: OPTIMIZED_WEBP_QUALITY, effort: 4 })
      .toBuffer();

    if (out.length >= buffer.length) return original;
    return { buffer: out, mimeType: "image/webp", extension: "webp", optimized: true };
  } catch (err) {
    console.warn("[optimize-image] compression impossible, original conservé", (err as Error)?.message);
    return original;
  }
}
