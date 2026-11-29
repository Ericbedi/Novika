import { describe, it, expect } from "vitest";
import { isPrivateIpAddress } from "./safe-fetch-image";
import { validateSafePublicImageUrl } from "./media-storage";

describe("Protection contre l'accès au réseau interne (SSRF)", () => {
  it("bloque les adresses locales, privées et réservées (IPv4 et IPv6)", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.5", "172.31.255.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "::", "fd00::1", "fe80::1", "::ffff:127.0.0.1"]) {
      expect(isPrivateIpAddress(ip), ip).toBe(true);
    }
  });
  it("laisse passer les adresses publiques", () => {
    for (const ip of ["8.8.8.8", "93.184.216.34", "172.32.0.1", "2606:4700:4700::1111"]) {
      expect(isPrivateIpAddress(ip), ip).toBe(false);
    }
  });
  it("refuse les adresses web dangereuses avant tout téléchargement", () => {
    for (const u of ["http://localhost/a.png", "http://[::1]/a.png", "http://100.64.0.1/a.png", "http://0.0.0.0/a.png", "http://user:pw@example.com/a.png", "http://metadata.internal/a.png", "http://printer.local/a.png", "ftp://example.com/a.png", "http://2130706433/a.png"]) {
      expect(validateSafePublicImageUrl(u).safe, u).toBe(false);
    }
    expect(validateSafePublicImageUrl("https://images.example.com/a.png").safe).toBe(true);
  });
});
