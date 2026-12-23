/**
 * Indicatif pays en double.
 * Le préfixe (ex. +224) est affiché à côté du champ, mais le client le retape souvent dans le champ.
 * Ces fonctions ne gardent qu'un seul indicatif.
 */

export function digitsOf(value: string): string {
  return String(value ?? "").replace(/\D/g, "");
}

/**
 * Pour le champ local (le préfixe est déjà affiché à part) :
 * retire chaque indicatif tapé au début, tant qu'il reste des chiffres après.
 * Ne touche pas au texte tant qu'il n'y a rien à retirer (la saisie garde ses espaces).
 */
export function stripTypedDial(raw: string, dialCode: string): string {
  const dial = digitsOf(dialCode);
  let d = digitsOf(raw);
  if (!dial) return raw;
  while (d.length > dial.length && d.startsWith(dial)) d = d.slice(dial.length);
  return d === digitsOf(raw) ? raw : d;
}

/**
 * Pour un numéro complet reçu par le serveur : si l'indicatif apparaît deux fois au début,
 * n'en garde qu'un (ex. +224224612936062 -> +224612936062).
 */
export function fixDoubledDial(phone: string, dialCode: string | null | undefined): string {
  const dial = digitsOf(dialCode ?? "");
  if (!dial) return phone;
  const digits = digitsOf(phone);
  if (digits.startsWith(dial + dial)) return "+" + digits.slice(dial.length);
  return phone;
}
