import { test, expect } from "@playwright/test";

const BASE_URL = process.env.PLAYWRIGHT_TEST_BASE_URL || "http://localhost:3000";

test.describe("Novika Smoke Tests (Test de fumée de production)", () => {
  test("1. Page d'accueil accessible avec statut 200", async ({ page }) => {
    const res = await page.goto(`${BASE_URL}/`);
    expect(res?.status()).toBe(200);
    await expect(page.locator("body")).toBeVisible();
  });

  test("2. Page de connexion (design actuel, accès sur invitation)", async ({ page }) => {
    const res = await page.goto(`${BASE_URL}/connexion`);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: "Connexion" })).toBeVisible();
    await expect(page.locator("#login-email")).toBeVisible();
    await expect(page.locator("#login-password")).toBeVisible();
    await expect(page.getByRole("button", { name: /Se connecter/i })).toBeVisible();
  });

  test("3. Inscriptions publiques fermées : /inscription renvoie vers la connexion", async ({ page }) => {
    await page.goto(`${BASE_URL}/inscription`);
    await expect(page).toHaveURL(/\/connexion\?message=signup_closed/);
    await expect(page.getByText(/inscription est fermée/i)).toBeVisible();
  });

  test("4. Page de demande d'accès avec recherche de pays", async ({ page }) => {
    const res = await page.goto(`${BASE_URL}/acces`);
    expect(res?.status()).toBe(200);
    await expect(page.locator("#access-country-select")).toBeVisible();
  });

  test("6. Vitrine en ligne et catalogue de produits", async ({ page }) => {
    const res = await page.goto(`${BASE_URL}/boutique/lome-glow`);
    expect(res?.status()).toBe(200);
    await expect(page.locator("body")).toBeVisible();
  });
});
