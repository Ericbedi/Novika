import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { fetchPublicImage } from "@/lib/safe-fetch-image";
import { validateSafePublicImageUrl, detectImageMagicBytes, MAX_GIF_FILE_SIZE_BYTES } from "@/lib/media-storage";
import { optimizeImageForStorage } from "@/lib/optimize-image";

/** Adresse de nos photos produits : on ne les recopie pas une seconde fois. */
export function isOwnProductMediaUrl(u: string): boolean {
  return u.includes("/storage/v1/object/public/product-media/");
}

/**
 * Télécharge une photo hébergée ailleurs (ex. boutique Shopify d'origine) et la réenregistre
 * dans notre stockage, pour qu'elle s'affiche partout. Renvoie l'adresse interne, ou null si
 * la photo ne peut pas être récupérée (l'adresse d'origine est alors conservée).
 */
export async function mirrorExternalImage(storeSlug: string, url: string): Promise<string | null> {
  try {
    if (!/^https?:\/\//.test(url) || isOwnProductMediaUrl(url)) return null;
    if (!validateSafePublicImageUrl(url).safe) return null;
    const got = await fetchPublicImage(url, { timeoutMs: 15000, maxBytes: MAX_GIF_FILE_SIZE_BYTES });
    if (!got.ok) {
      console.warn("[mirror-image] échec téléchargement", url.slice(0, 120), got.error);
      return null;
    }
    const buffer = got.buffer;
    const magic = detectImageMagicBytes(buffer);
    if (!magic.valid || !magic.mimeType) {
      console.warn("[mirror-image] format non reconnu", url.slice(0, 120), magic.error);
      return null;
    }
    // Photos d'origine souvent lourdes (PNG) : plafond GIF (8 Mo) pour toutes les copies
    if (buffer.length > MAX_GIF_FILE_SIZE_BYTES) return null;
    // Copie allégée (1600 px max, WebP) pour limiter la bande passante ; GIF intacts
    const optimized = await optimizeImageForStorage(buffer, magic.mimeType);
    const ext = optimized.extension;
    const safeSlug = String(storeSlug).replace(/[^a-z0-9-]/gi, "").slice(0, 60) || "boutique";
    const objectPath = `${safeSlug}/med_${Date.now()}_${Math.random().toString(36).slice(2, 9)}.${ext}`;
    const { url: sbUrl, anonKey } = getSupabaseEnv();
    const sb: SupabaseClient = createClient(sbUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await sb.storage
      .from("product-media")
      .upload(objectPath, optimized.buffer, { contentType: optimized.mimeType, upsert: false, cacheControl: "31536000" });
    if (error) {
      console.warn("[mirror-image] échec envoi", objectPath, error.message);
      return null;
    }
    return sb.storage.from("product-media").getPublicUrl(objectPath).data.publicUrl;
  } catch {
    return null;
  }
}

/** Remplace, dans une liste d'adresses, chaque photo externe par notre copie (les autres restent telles quelles). */
export async function mirrorImageList(storeSlug: string, list: unknown): Promise<{ list: unknown; changed: number }> {
  if (!Array.isArray(list)) return { list, changed: 0 };
  let changed = 0;
  const out: unknown[] = [];
  for (const item of list) {
    if (typeof item === "string") {
      const mirrored = await mirrorExternalImage(storeSlug, item);
      if (mirrored) {
        out.push(mirrored);
        changed++;
      } else out.push(item);
    } else if (item && typeof item === "object" && typeof (item as { url?: unknown }).url === "string") {
      const mirrored = await mirrorExternalImage(storeSlug, (item as { url: string }).url);
      if (mirrored) {
        out.push({ ...(item as object), url: mirrored });
        changed++;
      } else out.push(item);
    } else out.push(item);
  }
  return { list: out, changed };
}
