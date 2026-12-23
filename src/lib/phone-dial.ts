import { limitLocalDigits } from "./phone-length";

/**
 * Indicatif pays en double.
 * Le préfixe (ex. +224) est affiché à côté du champ, mais le client le retape souvent dans le champ,
 * parfois précédé de 00 (ex. 00224 ou +224 00242). Ces fonctions ne gardent qu'un seul indicatif.
 */

export function digitsOf(value: string): string {
  return String(value ?? "").replace(/\D/g, "");
}

/**
 * Pour le champ local (le préfixe est déjà affiché à part) :
 * retire chaque indicatif tapé au début (avec ou sans 00 devant), tant qu'il reste des chiffres après.
 * Ne touche pas au texte tant qu'il n'y a rien à retirer (la saisie garde ses espaces).
 */
export function stripTypedDial(raw: string, dialCode: string): string {
  const dial = digitsOf(dialCode);
  let d = digitsOf(raw);
  if (!dial) return raw;
  for (;;) {
    if (d.startsWith("00" + dial) && d.length > dial.length + 2) d = d.slice(dial.length + 2);
    else if (d.startsWith(dial) && d.length > dial.length) d = d.slice(dial.length);
    else break;
  }
  return d === digitsOf(raw) ? raw : d;
}

/**
 * Pour un numéro complet reçu par le serveur : si l'indicatif apparaît deux fois au début
 * (avec ou sans 00 entre les deux), n'en garde qu'un.
 * Ex. +224224612936062 -> +224612936062 ; +24200242069356565 -> +242069356565
 */
export function fixDoubledDial(phone: string, dialCode: string | null | undefined): string {
  const dial = digitsOf(dialCode ?? "");
  if (!dial) return phone;
  const digits = digitsOf(phone);
  if (digits.startsWith(dial + dial)) return "+" + digits.slice(dial.length);
  if (digits.startsWith(dial + "00" + dial)) return "+" + dial + digits.slice(dial.length * 2 + 2);
  return phone;
}

/** Champ local : retire l'indicatif retapé, puis limite au nombre de chiffres du pays. */
export function cleanLocalPhone(raw: string, dialCode: string): string {
  return limitLocalDigits(stripTypedDial(raw, dialCode), dialCode);
}
