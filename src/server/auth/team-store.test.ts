import { describe, expect, it, vi } from "vitest";
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
import { hashInviteToken, hashPassword, newInviteToken, verifyPassword, roleLabel } from "./team-store";

describe("invitations d'équipe", () => {
  it("jeton unique et empreinte stable", () => {
    const a = newInviteToken(), b = newInviteToken();
    expect(a).not.toBe(b);
    expect(a.startsWith("inv_")).toBe(true);
    expect(hashInviteToken(a)).toBe(hashInviteToken(a));
    expect(hashInviteToken(a)).toHaveLength(64);
  });
  it("mot de passe haché puis vérifié", () => {
    const h = hashPassword("MonMotDePasse2026!");
    expect(h).not.toContain("MonMotDePasse");
    expect(verifyPassword("MonMotDePasse2026!", h)).toBe(true);
    expect(verifyPassword("autre-mot-de-passe", h)).toBe(false);
    expect(verifyPassword("x", "n'importe quoi")).toBe(false);
  });
  it("libellés de rôle", () => {
    expect(roleLabel("closer")).toBe("closer");
    expect(roleLabel("rider")).toBe("livreur");
  });
});
