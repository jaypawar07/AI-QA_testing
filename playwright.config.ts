import { defineConfig, devices } from "@playwright/test";

// Hand-written client tests: tests/clients/<client>/
// AI-generated tests:        tests/generated/<client>/
// Both import { test, expect } from src/runner/fixtures.ts, which sets baseURL,
// guards allowedDomains and captures evidence. Chromium only for now.
const runDir = process.env.QA_RUN_DIR; // set by `npm run run-tests`

export default defineConfig({
  testDir: "./tests",
  outputDir: "./test-results",
  fullyParallel: true,
  retries: 0,
  reporter: runDir
    ? [["list"], ["./src/runner/reporter.ts"]]
    : [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]],
  use: {
    // Screenshots are taken by the evidence fixture. Traces/videos stay in test-results/
    // (local only) because they can contain typed credentials.
    screenshot: "off",
    trace: "retain-on-failure",
    video: "off",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
