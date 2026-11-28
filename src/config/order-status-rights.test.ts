import { describe, it, expect } from "vitest";
import { isStatusAllowedForRole, isStatusLockedForRole } from "./order-status-rights";

describe("droits de statut des rôles restreints", () => {
  it("une commande livrée est définitive pour closeuse, livreur et agence", () => {
    for (const r of ["closer", "rider", "courier", "agency"]) expect(isStatusLockedForRole(r, "delivered")).toBe(true);
    expect(isStatusLockedForRole("closer", "confirmed")).toBe(false);
    expect(isStatusLockedForRole("admin", "delivered")).toBe(false);
    expect(isStatusLockedForRole("owner", "delivered")).toBe(false);
  });
  it("la closeuse ne pose pas Livrée, le livreur reste dans ses statuts", () => {
    expect(isStatusAllowedForRole("closer", "delivered")).toBe(false);
    expect(isStatusAllowedForRole("closer", "rejected")).toBe(true);
    expect(isStatusAllowedForRole("rider", "delivered")).toBe(true);
    expect(isStatusAllowedForRole("rider", "pending")).toBe(false);
    expect(isStatusAllowedForRole("admin", "delivered")).toBe(true);
  });
});
