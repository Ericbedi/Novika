"use client";

import { useState } from "react";
import { StoredMediaItem, MediaUsageType } from "@/lib/media-storage";

export interface UseImageUploadOptions {
  storeSlug?: string;
  contextType?: MediaUsageType;
  onSuccess?: (mediaItem: StoredMediaItem) => void;
  onError?: (error: string) => void;
}

/**
 * Réduit une photo trop lourde (WebP, puis dimensions plus petites) jusqu'à passer sous `maxBytes`.
 * Les GIF ne passent pas ici. Lance une erreur si le navigateur ne sait pas la lire.
 */
async function shrinkImage(file: File, maxBytes: number): Promise<File> {
  const bitmap = await createImageBitmap(file);
  let maxSide = 2400;
  try {
    for (let attempt = 0; attempt < 6; attempt++) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas");
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.86, 0.75]) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
        if (blob && blob.size <= maxBytes) {
          const name = file.name.replace(/\.[^.]+$/, "") + ".webp";
          return new File([blob], name, { type: "image/webp" });
        }
      }
      maxSide = Math.round(maxSide * 0.8);
    }
    throw new Error("too large");
  } finally {
    bitmap.close();
  }
}

export function useImageUpload(options: UseImageUploadOptions = {}) {
  const { storeSlug = "kelio", contextType = "product", onSuccess, onError } = options;

  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const uploadFile = async (file: File, altText?: string): Promise<StoredMediaItem | null> => {
    setIsUploading(true);
    setProgress(15);
    setError(null);

    // Jusqu'à 20 Mo acceptés : une photo trop lourde est réduite dans le navigateur avant envoi
    const MAX_PICK_BYTES = 20 * 1024 * 1024;
    const SEND_LIMIT_BYTES = 4 * 1024 * 1024; // au-delà, la requête serait refusée par l'hébergeur
    const isGif = file.type === "image/gif";
    if (file.size > MAX_PICK_BYTES) {
      const err = "Le fichier dépasse la limite maximale autorisée de 20 Mo.";
      setError(err);
      setIsUploading(false);
      onError?.(err);
      return null;
    }
    let toSend: File = file;
    if (file.size > SEND_LIMIT_BYTES) {
      if (isGif) {
        const err = "Ce GIF est trop lourd (plus de 4 Mo). Utilisez une version plus légère.";
        setError(err);
        setIsUploading(false);
        onError?.(err);
        return null;
      }
      try {
        toSend = await shrinkImage(file, SEND_LIMIT_BYTES);
      } catch {
        const err = "Impossible de réduire cette image. Essayez une autre photo.";
        setError(err);
        setIsUploading(false);
        onError?.(err);
        return null;
      }
    }

    try {
      const formData = new FormData();
      formData.append("file", toSend);
      formData.append("storeSlug", storeSlug);
      formData.append("contextType", contextType);
      if (altText) formData.append("altText", altText);

      setProgress(45);

      const res = await fetch("/api/media/upload", {
        method: "POST",
        body: formData,
      });

      setProgress(85);

      const data = await res.json();

      if (!res.ok) {
        const errMsg = data.error || "Échec du téléversement de l'image.";
        setError(errMsg);
        setIsUploading(false);
        onError?.(errMsg);
        return null;
      }

      setProgress(100);
      setIsUploading(false);
      onSuccess?.(data.mediaItem);
      return data.mediaItem;
    } catch {
      const errMsg = "Erreur de connexion lors du téléversement.";
      setError(errMsg);
      setIsUploading(false);
      onError?.(errMsg);
      return null;
    }
  };

  const uploadFromUrl = async (url: string, altText?: string): Promise<StoredMediaItem | null> => {
    setIsUploading(true);
    setProgress(20);
    setError(null);

    try {
      const res = await fetch("/api/media/upload-from-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url,
          storeSlug,
          contextType,
          altText,
        }),
      });

      setProgress(80);
      const data = await res.json();

      if (!res.ok) {
        const errMsg = data.error || "Impossible de récupérer l'image distante.";
        setError(errMsg);
        setIsUploading(false);
        onError?.(errMsg);
        return null;
      }

      setProgress(100);
      setIsUploading(false);
      onSuccess?.(data.mediaItem);
      return data.mediaItem;
    } catch {
      const errMsg = "Erreur réseau lors de l'importation de l'image distante.";
      setError(errMsg);
      setIsUploading(false);
      onError?.(errMsg);
      return null;
    }
  };

  return {
    isUploading,
    progress,
    error,
    uploadFile,
    uploadFromUrl,
    clearError: () => setError(null),
  };
}
