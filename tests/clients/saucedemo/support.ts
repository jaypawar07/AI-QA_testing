import type { Page } from "@playwright/test";
import { expect } from "../../../src/runner/fixtures.js";
import type { ResolvedCredentials } from "../../../src/shared/client-config.js";

/** Log in from the Sauce Demo login page and wait for the products page. */
export async function login(page: Page, { username, password }: ResolvedCredentials): Promise<void> {
  await page.goto("/");
  await page.getByPlaceholder("Username").fill(username);
  await page.getByPlaceholder("Password").fill(password);
  await page.getByRole("button", { name: "Login" }).click();
  await expect(page).toHaveURL(/\/inventory\.html$/);
}

/** Add a product to the cart from the products page. */
export async function addToCart(page: Page, productName: string): Promise<void> {
  const item = page.locator(".inventory_item").filter({ hasText: productName });
  await item.getByRole("button", { name: "Add to cart" }).click();
  await expect(item.getByRole("button", { name: "Remove" })).toBeVisible();
}
