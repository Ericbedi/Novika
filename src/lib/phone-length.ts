/**
 * Nombre de chiffres du numéro local (sans l'indicatif pays), par indicatif.
 * Un pays absent de la liste garde une limite générale de 12 chiffres.
 */
const LOCAL_DIGITS_BY_DIAL: Record<string, number> = {
  "+20": 10, // Égypte
  "+212": 9, // Maroc
  "+213": 9, // Algérie
  "+216": 8, // Tunisie
  "+221": 9, // Sénégal
  "+223": 8, // Mali
  "+224": 9, // Guinée
  "+225": 10, // Côte d'Ivoire
  "+226": 8, // Burkina Faso
  "+227": 8, // Niger
  "+228": 8, // Togo
  "+229": 8, // Bénin
  "+233": 9, // Ghana
  "+234": 10, // Nigeria
  "+237": 9, // Cameroun
  "+241": 8, // Gabon
  "+242": 9, // Congo-Brazzaville
  "+243": 9, // RD Congo
  "+254": 9, // Kenya
  "+27": 9, // Afrique du Sud
};

const DEFAULT_LOCAL_DIGITS = 12;

export function maxLocalDigits(dialCode: string): number {
  return LOCAL_DIGITS_BY_DIAL[dialCode] ?? DEFAULT_LOCAL_DIGITS;
}

/** Garde au plus le nombre de chiffres autorisé pour ce pays ; la saisie reste inchangée tant qu'elle respecte la limite. */
export function limitLocalDigits(raw: string, dialCode: string): string {
  const max = maxLocalDigits(dialCode);
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length <= max) return raw;
  return digits.slice(0, max);
}
