import { test, expect } from "../../../src/runner/fixtures.js";
import { addToCart, login } from "./support.js";

// Sauce Demo is a demo store: checkout takes no payment details and places no real order.
test("completes checkout for one item", async ({ page, credentials }) => {
  await login(page, credentials);
  await addToCart(page, "Sauce Labs Backpack");

  await page.locator(".shopping_cart_link").click();
  await page.getByRole("button", { name: "Checkout" }).click();

  await page.getByPlaceholder("First Name").fill("Test");
  await page.getByPlaceholder("Last Name").fill("User");
  await page.getByPlaceholder("Zip/Postal Code").fill("12345");
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page).toHaveURL(/\/checkout-step-two\.html$/);
  await expect(page.locator(".cart_item")).toContainText("Sauce Labs Backpack");
  await expect(page.locator(".summary_total_label")).toContainText("Total: $");

  await page.getByRole("button", { name: "Finish" }).click();
  await expect(page).toHaveURL(/\/checkout-complete\.html$/);
  await expect(page.getByRole("heading", { name: "Thank you for your order!" })).toBeVisible();
});
