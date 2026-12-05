import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { createAdminClient as createClient } from "@/lib/supabase/admin";
import { isEmail, sendShopEmail } from "@/server/email/shop-mail";

/** Jeton d'invitation : seul son hash est stocké en base. */
export const newInviteToken = () => `inv_${randomBytes(24).toString("base64url")}`;
export const hashInviteToken = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");

/** Mot de passe haché (scrypt + sel) côté serveur Novika, jamais stocké en clair. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const dk = scryptSync(password, salt, 64);
  return `scrypt$${salt.toString("base64")}$${dk.toString("base64")}`;
}
export function verifyPassword(password: string, stored: string): boolean {
  const [alg, s, h] = (stored || "").split("$");
  if (alg !== "scrypt" || !s || !h) return false;
  try {
    const expected = Buffer.from(h, "base64");
    const dk = scryptSync(password, Buffer.from(s, "base64"), expected.length);
    return dk.length === expected.length && timingSafeEqual(dk, expected);
  } catch {
    return false;
  }
}

/** Appel d'une fonction Supabase `*_server` avec le secret serveur. */
export async function teamRpc(fn: string, args: Record<string, unknown>): Promise<any> {
  const secret = process.env.PRODUCT_SYNC_SECRET;
  if (!secret) return { success: false, error: "Serveur non configuré." };
  const supabase = (await createClient()) as any;
  const { data, error } = await supabase.rpc(fn, { p_secret: secret, ...args });
  if (error) return { success: false, error: "Opération impossible." };
  return data;
}

const ROLE_LABELS: Record<string, string> = {
  admin: "administrateur", manager: "manager", closer: "closer", rider: "livreur", agency: "agence de livraison partenaire",
};
export const roleLabel = (r: string) => ROLE_LABELS[r] || r;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

/** E-mail d'invitation. Retourne false si l'envoi n'est pas configuré ou échoue (le lien reste copiable). */
export async function sendInvitationEmail(a: { to: string; shopName: string; role: string; link: string; invitedBy: string }): Promise<boolean> {
  if (!isEmail(a.to)) return false;
  const role = roleLabel(a.role);
  const html = `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#111">
<h2 style="margin:0 0 12px">Vous êtes invité(e) à rejoindre ${esc(a.shopName)}</h2>
<p style="line-height:1.5">${esc(a.invitedBy)} vous invite comme <strong>${esc(role)}</strong>. Cliquez sur le bouton pour créer votre mot de passe et activer votre accès.</p>
<p style="margin:24px 0"><a href="${esc(a.link)}" style="background:#0B0B0F;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold">Activer mon accès</a></p>
<p style="font-size:12px;color:#666">Ce lien est valable 7 jours et ne fonctionne qu'une fois. Si le bouton ne marche pas, copiez cette adresse :<br>${esc(a.link)}</p></div>`;
  const text = `${a.invitedBy} vous invite à rejoindre ${a.shopName} comme ${role}.\nActivez votre accès (lien valable 7 jours) : ${a.link}`;
  return sendShopEmail({ shopName: a.shopName, to: a.to, subject: `Invitation à rejoindre ${a.shopName}`, html, text });
}
