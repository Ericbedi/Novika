import type { Product } from "@/server/data/types";

/**
 * Les images ajoutées à un produit sont d'abord conservées en base64 dans le navigateur.
 * Ces fonctions les envoient vers le stockage réel (adresse publique), indispensable pour que
 * la vitrine, le catalogue et les autres appareils puissent les afficher.
 */

export const isDataImage = (u: unknown): u is string => typeof u === "string" && u.startsWith("data:image/");

/** Convertit une image data: (base64) en fichier, sans passer par fetch (qui peut être bloqué). */
async function dataUrlToFile(dataUrl: string, name: string): Promise<File> {
  const match = /^data:([^;,]+);base64,([\s\S]*)$/.exec(dataUrl);
  if (!match) throw new Error("Format d'image non reconnu.");
  const mime = match[1];
  const binary = atob(match[2].replace(/\s/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const ext = mime === "image/png" ? "png" : mime === "image/gif" ? "gif" : mime === "image/jpeg" ? "jpg" : "webp";
  return new File([bytes], `${name}.${ext}`, { type: mime });
}

/** Envoie une image base64 vers le stockage ; renvoie l'adresse publique, ou null en cas d'échec. */
export async function uploadDataImage(storeSlug: string, dataUrl: string, altText = ""): Promise<string | null> {
  try {
    const file = await dataUrlToFile(dataUrl, "produit");
    const fd = new FormData();
    fd.append("file", file);
    fd.append("storeSlug", storeSlug);
    fd.append("altText", altText);
    fd.append("contextType", "product");
    const res = await fetch("/api/media/upload", { method: "POST", body: fd });
    if (!res.ok) return null;
    const data = await res.json();
    const url: string | undefined = data?.url || data?.media?.url || data?.file?.url;
    return typeof url === "string" && /^https?:\/\//.test(url) ? url : null;
  } catch {
    return null;
  }
}

/**
 * Remplace les images base64 d'un produit (images + mediaItems) par des adresses publiques.
 * Renvoie le produit mis à jour et `changed` si au moins une image a été envoyée.
 */
export async function ensureProductImagesRemote(
  storeSlug: string,
  product: Product
): Promise<{ product: Product; changed: boolean; failed: number }> {
  const cache = new Map<string, string | null>();
  const resolve = async (u: string, alt: string) => {
    if (!cache.has(u)) cache.set(u, await uploadDataImage(storeSlug, u, alt));
    return cache.get(u) ?? null;
  };

  let changed = false;
  let failed = 0;
  const title = (product as { title?: string }).title || product.name || "Produit";

  const images: string[] = [];
  for (const u of product.images || []) {
    if (isDataImage(u)) {
      const url = await resolve(u, title);
      if (url) {
        images.push(url);
        changed = true;
      } else {
        images.push(u);
        failed++;
      }
    } else images.push(u);
  }

  const items = (product as { mediaItems?: { url: string }[] }).mediaItems;
  let mediaItems = items;
  if (Array.isArray(items)) {
    mediaItems = [];
    for (const m of items) {
      if (isDataImage(m?.url)) {
        const url = await resolve(m.url, title);
        mediaItems.push(url ? { ...m, url } : m);
        if (url) changed = true;
      } else mediaItems.push(m);
    }
  }

  if (!changed) return { product, changed: false, failed };
  return { product: { ...product, images, ...(mediaItems ? { mediaItems } : {}) } as Product, changed: true, failed };
}

/**
 * Comme uploadDataImage, mais lève une erreur lisible (raison renvoyée par le serveur) au lieu de renvoyer null.
 * Utilisé à l'ajout d'une photo, pour que l'échec soit visible et qu'aucune image locale ne soit gardée.
 */
export async function uploadDataImageStrict(storeSlug: string, dataUrl: string, altText = ""): Promise<string> {
  let file: File;
  try {
    file = await dataUrlToFile(dataUrl, "produit");
  } catch {
    throw new Error("Image illisible. Choisissez un autre fichier.");
  }
  const fd = new FormData();
  fd.append("file", file);
  fd.append("storeSlug", storeSlug);
  fd.append("altText", altText);
  fd.append("contextType", "product");
  let res: Response;
  try {
    res = await fetch("/api/media/upload", { method: "POST", body: fd });
  } catch {
    throw new Error("Connexion impossible pendant l'envoi de la photo. Vérifiez le réseau et réessayez.");
  }
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* réponse non JSON */
  }
  if (!res.ok) {
    throw new Error(data?.error || `Envoi refusé par le serveur (code ${res.status}). Reconnectez-vous puis réessayez.`);
  }
  const url: string | undefined = data?.url || data?.media?.url || data?.file?.url;
  if (typeof url !== "string" || !/^https?:\/\//.test(url)) {
    throw new Error("Le serveur n'a pas renvoyé l'adresse de la photo. Réessayez.");
  }
  return url;
}

/** Envoie les images base64 d'une liste de produits (au plus `limit` produits par appel). */
export async function ensureListImagesRemote(
  storeSlug: string,
  products: Product[],
  limit = 50
): Promise<{ products: Product[]; changed: boolean; failed: number }> {
  let changed = false;
  let failed = 0;
  let done = 0;
  const out: Product[] = [];
  for (const p of products) {
    const hasData =
      (p.images || []).some(isDataImage) ||
      ((p as { mediaItems?: { url: string }[] }).mediaItems || []).some((m) => isDataImage(m?.url));
    if (hasData && done < limit) {
      done++;
      const r = await ensureProductImagesRemote(storeSlug, p);
      failed += r.failed;
      if (r.changed) changed = true;
      out.push(r.product);
    } else out.push(p);
  }
  return { products: out, changed, failed };
}

/** Envoie directement un fichier image vers le stockage réel ; renvoie l'adresse publique ou null. */
export async function uploadImageFile(storeSlug: string, file: File, altText = ""): Promise<string | null> {
  try {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("storeSlug", storeSlug);
    fd.append("altText", altText);
    fd.append("contextType", "product");
    const res = await fetch("/api/media/upload", { method: "POST", body: fd });
    if (!res.ok) return null;
    const data = await res.json();
    return typeof data?.url === "string" && /^https?:\/\//.test(data.url) ? data.url : null;
  } catch {
    return null;
  }
}
