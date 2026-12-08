/** Droits de changement de statut des rôles restreints (closeuse, livreur, agence). */
export const STAFF_ROLES = ["closer", "rider", "courier", "agency"] as const;

/** Statuts qu'un livreur peut poser. */
export const RIDER_ALLOWED_STATUSES = ["shipped", "delivered", "failed", "postponed", "returned", "rejected", "unreachable", "scheduled"];

export function isStaffRole(role?: string | null): boolean {
  return STAFF_ROLES.includes((role || "").toLowerCase() as (typeof STAFF_ROLES)[number]);
}

/** Une commande livrée est définitive pour closeuses, livreurs et agences : seuls l'admin et le propriétaire peuvent la rouvrir. */
export function isStatusLockedForRole(role: string | null | undefined, currentStatus: string | null | undefined): boolean {
  return isStaffRole(role) && currentStatus === "delivered";
}

export function isStatusAllowedForRole(role: string | null | undefined, status: string): boolean {
  const r = (role || "").toLowerCase();
  if (r === "closer" || r === "agency") return status !== "delivered";
  if (r === "rider" || r === "courier") return RIDER_ALLOWED_STATUSES.includes(status);
  return true;
}
