/**
 * Shared Playwright fixtures. Every client test (hand-written or generated) imports
 * `test` and `expect` from here instead of from "@playwright/test", and gets:
 *   - clientConfig: the client's config (clients/<name>.json)
 *   - credentials:  test login read from the env vars the config names
 *   - baseURL:      the client's baseUrl, so page.goto("/") works
 *   - evidence capture + domain guard, automatically for every test
 */
import path from "node:path";
import { test as base, expect, type Request } from "@playwright/test";
import {
  isUrlAllowed,
  loadClientConfig,
  resolveCredentials,
  type ClientConfig,
  type ResolvedCredentials,
} from "../shared/client-config.js";
import type { TestEvidence } from "../shared/results.js";
import { ENV_CLIENT, EVIDENCE_ATTACHMENT, SCREENSHOT_ATTACHMENT_PREFIX } from "./constants.js";

interface QaFixtures {
  clientConfig: ClientConfig;
  credentials: ResolvedCredentials;
  evidence: TestEvidence;
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export const test = base.extend<QaFixtures>({
  clientConfig: async ({}, use, testInfo) => {
    const name = resolveClientName(testInfo.file, testInfo.project.testDir);
    const projectRoot = testInfo.config.configFile ? path.dirname(testInfo.config.configFile) : process.cwd();
    await use(await loadClientConfig(path.join(projectRoot, "clients", `${name}.json`)));
  },

  baseURL: async ({ clientConfig }, use) => {
    await use(clientConfig.baseUrl);
  },

  credentials: async ({ clientConfig }, use) => {
    const creds = resolveCredentials(clientConfig);
    if (!creds) throw new Error(`Client "${clientConfig.name}" has no testLogin in its config.`);
    await use(creds);
  },

  evidence: [
    async ({ page, context, clientConfig }, use, testInfo) => {
      const evidence: TestEvidence = { consoleMessages: [], failedRequests: [], offDomainRequests: [], notes: [] };
      const blocked = new WeakSet<Request>();

      // Safety guard: nothing leaves allowedDomains except read-only third-party assets, which are logged.
      await context.route("**/*", async (route) => {
        const request = route.request();
        const url = request.url();
        if (!/^https?:/i.test(url) || isUrlAllowed(clientConfig, url)) return route.fallback();

        const method = request.method();
        const resourceType = request.resourceType();
        const isNavigation = request.isNavigationRequest();
        if (isNavigation || !SAFE_METHODS.has(method)) {
          blocked.add(request);
          evidence.offDomainRequests.push({
            url,
            method,
            resourceType,
            action: "blocked",
            reason: isNavigation ? "navigation outside allowedDomains" : `${method} request outside allowedDomains`,
          });
          return route.abort("blockedbyclient");
        }
        evidence.offDomainRequests.push({
          url,
          method,
          resourceType,
          action: "allowed-logged",
          reason: "third-party asset outside allowedDomains",
        });
        return route.fallback();
      });

      page.on("console", (msg) => {
        const type = msg.type();
        if (type !== "error" && type !== "warning") return;
        const loc = msg.location();
        evidence.consoleMessages.push({
          type,
          text: msg.text(),
          location: loc.url ? `${loc.url}:${loc.lineNumber}:${loc.columnNumber}` : undefined,
          pageUrl: page.url(),
        });
      });
      page.on("pageerror", (err) => {
        evidence.consoleMessages.push({ type: "pageerror", text: err.stack ?? err.message, pageUrl: page.url() });
      });
      context.on("requestfailed", (request) => {
        if (blocked.has(request)) return; // already recorded as offDomain "blocked"
        evidence.failedRequests.push({
          url: request.url(),
          method: request.method(),
          status: null,
          failure: request.failure()?.errorText,
          resourceType: request.resourceType(),
        });
      });
      context.on("response", (response) => {
        if (response.status() < 400) return;
        const request = response.request();
        evidence.failedRequests.push({
          url: response.url(),
          method: request.method(),
          status: response.status(),
          statusText: response.statusText(),
          resourceType: request.resourceType(),
        });
      });

      await use(evidence);

      // --- after the test body ---
      const failed = testInfo.status !== testInfo.expectedStatus;
      if (!page.isClosed()) {
        evidence.finalUrl = page.url();
        if (failed) evidence.urlAtFailure = evidence.finalUrl;
        if (testInfo.status !== "skipped") {
          const kind = failed ? "failure" : "final";
          const file = testInfo.outputPath(`${kind}.png`);
          try {
            await page.screenshot({ path: file, fullPage: true, timeout: 10_000 });
            await testInfo.attach(`${SCREENSHOT_ATTACHMENT_PREFIX}${kind}`, { path: file, contentType: "image/png" });
          } catch (err) {
            evidence.notes.push(`Screenshot failed: ${err instanceof Error ? err.message : String(err)}`);
          }
        }
      } else {
        evidence.notes.push("Page was closed before the test ended; no screenshot or final URL.");
      }

      await testInfo.attach(EVIDENCE_ATTACHMENT, {
        body: JSON.stringify(evidence),
        contentType: "application/json",
      });
    },
    { auto: true },
  ],
});

export { expect };

/** Client name from QA_CLIENT, else from the test path: tests/clients/<name>/... or tests/generated/<name>/... */
function resolveClientName(testFile: string, testDir: string): string {
  const fromEnv = process.env[ENV_CLIENT];
  if (fromEnv) return fromEnv;
  const [group, name] = path.relative(testDir, testFile).split(path.sep);
  if ((group === "clients" || group === "generated") && name) return name;
  throw new Error(
    `Cannot tell which client ${testFile} belongs to. Put it under tests/clients/<name>/ or tests/generated/<name>/, or run via npm run run-tests -- --client <name>.`,
  );
}
