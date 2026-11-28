import { createHash, randomBytes } from "node:crypto";

/** Clé d'accès d'une boutique : affichée une seule fois, seul son empreinte (SHA-256) est stockée. */
export function generateMcpKey(): string {
  return `nvk_${randomBytes(32).toString("base64url")}`;
}

export function hashMcpKey(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

export function looksLikeMcpKey(key: string): boolean {
  return /^nvk_[A-Za-z0-9_-]{40,60}$/.test(key);
}
