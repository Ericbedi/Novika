import { createClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { NextRequest, NextResponse } from "next/server";
import { authorizeShop } from "@/server/auth/shop-access";
import { fetchPublicImage } from "@/lib/safe-fetch-image";
import {
  validateSafePublicImageUrl,
  detectImageMagicBytes,
  saveShopMediaItem,
  MAX_MEDIA_FILE_SIZE_BYTES,
  MAX_GIF_FILE_SIZE_BYTES,
  StoredMediaItem,
} from "@/lib/media-storage";
import { optimizeImageForStorage } from "@/lib/optimize-image";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { url, storeSlug: rawSlug, altText = "", contextType = "product" } = body;
    const storeSlug = String(rawSlug || "");
    const access = await authorizeShop(req, storeSlug);
    if (!access.ok) return access.res;

    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "L'URL de l'image est obligatoire." }, { status: 400 });
    }

    // 1. Protection SSRF stricte
    const safety = validateSafePublicImageUrl(url);
    if (!safety.safe) {
      return NextResponse.json(
        {
          error: safety.error || "URL rejetée pour raisons de sécurité (SSRF).",
          code: "SSRF_BLOCKED",
        },
        { status: 400 }
      );
    }

    // 2. Téléchargement côté serveur : adresses vérifiées (redirections comprises), taille plafonnée
    const got = await fetchPublicImage(url, { timeoutMs: 6000, maxBytes: MAX_GIF_FILE_SIZE_BYTES });
    if (!got.ok) {
      return NextResponse.json({ error: got.error, code: "FETCH_BLOCKED" }, { status: got.status && got.status >= 400 ? (got.status === 413 ? 413 : 502) : 400 });
    }
    const buffer = got.buffer;

    // 3. Vérification Magic Bytes
    const magicCheck = detectImageMagicBytes(buffer);
    if (!magicCheck.valid || !magicCheck.mimeType) {
      return NextResponse.json(
        {
          error: magicCheck.error || "Type de fichier non autorisé. Seuls les formats JPEG, PNG, WebP et GIF sont acceptés.",
          code: "INVALID_FILE_TYPE",
        },
        { status: 415 }
      );
    }

    // 4. Vérification de la taille (8 Mo max pour GIF, 5 Mo max pour les autres)
    const isGif = magicCheck.mimeType === "image/gif";
    const maxSizeBytes = isGif ? MAX_GIF_FILE_SIZE_BYTES : MAX_MEDIA_FILE_SIZE_BYTES;

    if (buffer.length > maxSizeBytes) {
      return NextResponse.json(
        {
          error: isGif
            ? "L'animation GIF distante dépasse la limite maximale autorisée de 8 Mo."
            : "L'image distante dépasse la limite maximale autorisée de 5 Mo.",
          code: "FILE_TOO_LARGE",
        },
        { status: 413 }
      );
    }

    // 5. Copie dans notre stockage interne avec conservation de l'extension .gif
    // Photo allégée (1600 px max, WebP) pour limiter la bande passante ; GIF intacts
    const optimized = await optimizeImageForStorage(buffer, magicCheck.mimeType);
    const mediaId = `med_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const extension = optimized.extension;
    const fileName = `${mediaId}.${extension}`;
    const safeSlug = String(storeSlug).replace(/[^a-z0-9-]/gi, "").slice(0, 60) || "boutique";
    const { url: sbUrl, anonKey } = getSupabaseEnv();
    const sb = createClient(sbUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const objectPath = `${safeSlug}/${fileName}`;
    const { error: uploadError } = await sb.storage
      .from("product-media")
      .upload(objectPath, optimized.buffer, { contentType: optimized.mimeType, upsert: false, cacheControl: "31536000" });
    if (uploadError) {
      return NextResponse.json({ error: "Échec de l'enregistrement de l'image. Réessayez." }, { status: 502 });
    }
    const storageUrl = sb.storage.from("product-media").getPublicUrl(objectPath).data.publicUrl;

    const mediaItem: StoredMediaItem = {
      id: mediaId,
      storeSlug,
      url: storageUrl,
      originalName: url.split("/").pop() || (isGif ? "animation.gif" : "image-importee.webp"),
      mimeType: optimized.mimeType,
      sizeBytes: optimized.buffer.length,
      altText: altText.trim() || "Image importée",
      usageCount: 1,
      usedIn: [{ type: contextType as any, id: `ctx_${Date.now()}`, title: "Lien importé" }],
      createdAt: new Date().toISOString(),
    };

    saveShopMediaItem(mediaItem);

    return NextResponse.json({
      success: true,
      url: storageUrl,
      mediaItem,
      message: "Image distante importée et copiée dans votre stockage sécurisé.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erreur lors du téléchargement de l'image distante";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
