import { describe, it, expect } from "vitest";
import { isPlatformDomainHost, shopSubdomainUrl } from "./platform-domain";
import { getStorePublicUrl } from "./storefront-urls";
import { validateDomainFormat } from "./custom-domains";

describe("sous-domaines oppskelio.com", () => {
  it("construit l'adresse d'une boutique", () => {
    expect(shopSubdomainUrl("kelio")).toBe("https://kelio.oppskelio.com");
    expect(shopSubdomainUrl("mbote-store", "/produits/x")).toBe("https://mbote-store.oppskelio.com/produits/x");
    expect(getStorePublicUrl("kaelis-afrik")).toBe("https://kaelis-afrik.oppskelio.com");
  });
  it("distingue la plateforme des boutiques", () => {
    expect(isPlatformDomainHost("oppskelio.com")).toBe(true);
    expect(isPlatformDomainHost("www.oppskelio.com")).toBe(true);
    expect(isPlatformDomainHost("kelio.oppskelio.com")).toBe(false);
  });
  it("interdit oppskelio.com comme domaine personnalisé", () => {
    expect(validateDomainFormat("kelio.oppskelio.com").isValid).toBe(false);
  });
});
