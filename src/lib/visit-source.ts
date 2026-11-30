/**
 * Source d'arrivée d'un visiteur, déduite du site référent ou du paramètre utm_source.
 * Aucune donnée personnelle : seul un nom de source court est conservé (ex. "facebook", "google", "direct").
 */
const KNOWN: [RegExp, string][] = [
  [/(^|\.)facebook\.com$|(^|\.)fb\.com$|(^|\.)fb\.me$|(^|\.)l\.facebook\.com$/, "facebook"],
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)tiktok\.com$/, "tiktok"],
  [/(^|\.)whatsapp\.com$|(^|\.)wa\.me$/, "whatsapp"],
  [/(^|\.)google\.[a-z.]+$/, "google"],
  [/(^|\.)youtube\.com$|(^|\.)youtu\.be$/, "youtube"],
  [/(^|\.)snapchat\.com$/, "snapchat"],
  [/(^|\.)t\.co$|(^|\.)twitter\.com$|(^|\.)x\.com$/, "x"],
];

const UTM_ALIASES: Record<string, string> = {
  fb: "facebook", facebook: "facebook", meta: "facebook", ig: "instagram", instagram: "instagram",
  tiktok: "tiktok", tt: "tiktok", wa: "whatsapp", whatsapp: "whatsapp", google: "google",
  youtube: "youtube", yt: "youtube", snapchat: "snapchat", snap: "snapchat", x: "x", twitter: "x",
};

/** Renvoie un nom de source en minuscules (a-z, 0-9, point, tiret), ou "direct". */
export function classifyVisitSource(referrer: string | null | undefined, utmSource: string | null | undefined, ownHost?: string): string {
  const utm = String(utmSource || "").toLowerCase().trim();
  if (utm) {
    const alias = UTM_ALIASES[utm];
    if (alias) return alias;
    if (/^[a-z0-9.-]{1,60}$/.test(utm)) return utm;
  }
  const ref = String(referrer || "").trim();
  if (!ref) return "direct";
  let host = "";
  try {
    host = new URL(ref).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "direct";
  }
  if (!host) return "direct";
  if (ownHost && (host === ownHost.toLowerCase().replace(/^www\./, ""))) return "direct";
  for (const [re, name] of KNOWN) if (re.test(host)) return name;
  return /^[a-z0-9.-]{1,60}$/.test(host) ? host : "autre";
}

/** Nettoie un chemin de page : pas de paramètres, seulement des caractères d'URL sûrs, 120 caractères max. */
export function normalizeVisitPath(path: string | null | undefined): string | null {
  const raw = String(path || "").split("?")[0].split("#")[0];
  if (!raw.startsWith("/")) return null;
  const p = raw.length > 1 ? raw.replace(/\/+$/, "") : raw;
  return /^\/[A-Za-z0-9/_.%~-]{0,119}$/.test(p) ? p : null;
}

export const SOURCE_LABELS: Record<string, string> = {
  direct: "Lien direct",
  facebook: "Facebook",
  instagram: "Instagram",
  tiktok: "TikTok",
  whatsapp: "WhatsApp",
  google: "Google",
  youtube: "YouTube",
  snapchat: "Snapchat",
  x: "X (Twitter)",
};

export function sourceLabel(key: string): string {
  return SOURCE_LABELS[key] || key;
}
