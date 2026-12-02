import { test, expect } from "../../../src/runner/fixtures.js";
import { addToCart, login } from "./support.js";

test("adds an item to the cart and shows it in the cart", async ({ page, credentials }) => {
  await login(page, credentials);
  await addToCart(page, "Sauce Labs Backpack");

  await expect(page.locator(".shopping_cart_badge")).toHaveText("1");

  await page.locator(".shopping_cart_link").click();
  await expect(page).toHaveURL(/\/cart\.html$/);
  await expect(page.locator(".cart_item")).toHaveCount(1);
  await expect(page.locator(".cart_item")).toContainText("Sauce Labs Backpack");
});
