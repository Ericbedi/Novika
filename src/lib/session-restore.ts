/**
 * Rétablit la session côté serveur à partir de la preuve gardée sur le téléphone (app installée),
 * quand le cookie de session a disparu. Renvoie true si la session est de nouveau active.
 */
export const SESSION_TOKEN_KEY = "novika_session_token";

export async function restoreSessionFromDevice(): Promise<boolean> {
  try {
    const token = localStorage.getItem(SESSION_TOKEN_KEY);
    if (!token) return false;
    const res = await fetch("/api/auth/restore", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ token }),
    });
    if (!res.ok) {
      // Preuve expirée ou invalide : on l'oublie pour demander un nouveau mot de passe proprement
      if (res.status === 401) localStorage.removeItem(SESSION_TOKEN_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
