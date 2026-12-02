import { test, expect } from "../../../src/runner/fixtures.js";
import { login } from "./support.js";

test("logs in with the test account and shows the product list", async ({ page, credentials }) => {
  await login(page, credentials);

  await expect(page.getByText("Products", { exact: true })).toBeVisible();
  await expect(page.locator(".inventory_item").first()).toBeVisible();
});
