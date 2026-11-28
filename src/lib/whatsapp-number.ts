/**
 * Normalise un numéro WhatsApp vers des chiffres internationaux (format wa.me, sans « + »).
 * - commence par « + » ou « 00 » : déjà international
 * - commence par l'indicatif du pays : conservé
 * - sinon : on retire le 0 de tête et on ajoute l'indicatif du pays
 * Retourne null si le numéro est inutilisable.
 */
export function normalizeWhatsAppNumber(raw: string | null | undefined, dialCode: string | null | undefined): string | null {
  const input = String(raw ?? "").trim();
  if (!input) return null;
  const dial = String(dialCode ?? "").replace(/\D/g, "");
  let digits = input.replace(/\D/g, "");
  if (!digits) return null;

  if (input.startsWith("+")) {
    // déjà international
  } else if (digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (dial && digits.startsWith(dial) && digits.length >= dial.length + 7) {
    // indicatif déjà présent
  } else if (dial) {
    digits = dial + digits.replace(/^0+/, "");
  }
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}
