/** Message WhatsApp envoyé au client après livraison pour demander son avis (le lien est à usage unique). */
export function reviewRequestMessage(firstName: string, productName: string, link: string): string {
  const who = firstName ? `Bonjour ${firstName}` : "Bonjour";
  return `${who}, merci pour votre achat de ${productName} ! Votre avis compte beaucoup pour nous. Partagez-le en quelques secondes, avec une photo ou un vocal si vous le souhaitez, et recevez un code de 15 % pour votre prochaine commande : ${link}`;
}

export const REVIEW_MAX_PHOTOS = 3;
export const REVIEW_MAX_BYTES = 8 * 1024 * 1024;
export const REVIEW_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const REVIEW_AUDIO_TYPES = ["audio/webm", "audio/mp4", "audio/ogg", "audio/mpeg", "audio/wav"] as const;
