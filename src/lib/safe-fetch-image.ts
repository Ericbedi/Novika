import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { validateSafePublicImageUrl } from "@/lib/media-storage";

/** Vrai si l'adresse IP est locale, privée, réservée ou de métadonnées (IPv4 et IPv6). */
export function isPrivateIpAddress(ip: string): boolean {
  const v = ip.toLowerCase();
  if (isIP(v) === 4) {
    const [a, b] = v.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  if (isIP(v) === 6) {
    if (v === "::" || v === "::1") return true;
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateIpAddress(mapped[1]);
    return /^(fc|fd|fe[89ab]|ff)/.test(v);
  }
  return true;
}

/**
 * Télécharge une image publique sans jamais atteindre le réseau interne :
 * chaque adresse (y compris après redirection) est vérifiée, la taille est plafonnée.
 */
export async function fetchPublicImage(
  rawUrl: string,
  opts: { timeoutMs?: number; maxBytes?: number; maxRedirects?: number } = {}
): Promise<{ ok: true; buffer: Buffer } | { ok: false; status?: number; error: string }> {
  const timeoutMs = opts.timeoutMs ?? 8000;
  const maxBytes = opts.maxBytes ?? 8 * 1024 * 1024;
  let url = rawUrl.trim();
  for (let hop = 0; hop <= (opts.maxRedirects ?? 3); hop++) {
    const safe = validateSafePublicImageUrl(url);
    if (!safe.safe || !safe.parsedUrl) return { ok: false, error: safe.error || "URL rejetée pour raisons de sécurité." };
    const host = safe.parsedUrl.hostname.replace(/^\[|\]$/g, "");
    try {
      const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
      if (!addrs.length || addrs.some((a) => isPrivateIpAddress(a.address))) {
        return { ok: false, error: "Accès refusé : l'adresse pointe vers un réseau interne (SSRF)." };
      }
    } catch {
      return { ok: false, error: "Adresse introuvable." };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal, redirect: "manual", headers: { "User-Agent": "Novika-MediaDownloader/1.0" } });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc) return { ok: false, status: res.status, error: "Redirection invalide." };
        url = new URL(loc, url).toString();
        continue;
      }
      if (!res.ok) return { ok: false, status: res.status, error: `Échec HTTP ${res.status}` };
      const len = Number(res.headers.get("content-length") || 0);
      if (len > maxBytes) return { ok: false, status: 413, error: "Fichier trop volumineux." };
      const reader = res.body?.getReader();
      if (!reader) return { ok: false, error: "Réponse vide." };
      const chunks: Uint8Array[] = [];
      let total = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > maxBytes) {
          controller.abort();
          return { ok: false, status: 413, error: "Fichier trop volumineux." };
        }
        chunks.push(value);
      }
      return { ok: true, buffer: Buffer.concat(chunks) };
    } catch {
      return { ok: false, error: "Téléchargement impossible." };
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, error: "Trop de redirections." };
}
