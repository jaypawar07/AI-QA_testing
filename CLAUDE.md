# AI QA Testing Service

Given a client web app URL, AI agents explore the app, generate Playwright tests, run them, and draft bug reports. **A human reviews every report before anything is sent to a client.**

Pipeline: `explorer → generator → runner → analyzer → (human review) → delivery`

## Folder structure

| Path | Purpose |
|---|---|
| `src/explorer/` | Drives a browser through the client app and records pages, elements and flows. |
| `src/generator/` | Turns exploration results + key flows into Playwright test files. |
| `src/runner/` | Runs generated tests and collects results, traces and screenshots. |
| `src/analyzer/` | Uses Claude to triage failures into clear, reproducible bug reports. |
| `src/delivery/` | Packages human-approved reports for the client. Never sends unreviewed output. |
| `src/shared/` | Config loading (`env.ts`), Anthropic client (`anthropic.ts`), client config types and safety checks (`client-config.ts`). |
| `clients/` | One JSON config per client (`clients/<name>.json`), validated against `clients/client.schema.json`. |
| `reports/` | Generated output, per client and run. Git-ignored. |
| `tests/generated/<client>/` | Generated Playwright specs (created by the generator). |

## Commands

- `npm run typecheck` — type-check everything
- `npm run check-client -- clients/<name>.json` — validate a client config and check its env vars are set
- `npm run test:e2e` — run Playwright tests (Chromium only)
- `npm run playwright:install` — install the Chromium browser

## Client config

```json
{
  "name": "saucedemo",
  "baseUrl": "https://www.saucedemo.com",
  "allowedDomains": ["www.saucedemo.com"],
  "testLogin": { "loginUrl": "/", "usernameEnv": "SAUCEDEMO_USERNAME", "passwordEnv": "SAUCEDEMO_PASSWORD" },
  "keyFlows": [{ "name": "login", "description": "..." }]
}
```

`testLogin` is optional and holds only **env var names**. Read real values with `resolveCredentials()`.

## Coding conventions

- TypeScript, strict mode, ES modules. Use `.js` extensions in relative imports (NodeNext resolution).
- Get the Anthropic client and model from `createAnthropic()` in `src/shared/anthropic.ts`. Never hardcode a model name; it comes from `ANTHROPIC_MODEL`.
- Use SDK types (`Anthropic.MessageParam`, `Anthropic.Message`, ...) instead of redefining them.
- Read config through `src/shared/env.ts`; don't read `process.env` ad hoc in feature code (credentials go through `resolveCredentials`).
- Keep modules small and single-purpose; pass the `ClientConfig` object explicitly rather than using globals.
- Write outputs to `reports/<client>/<timestamp>/`. No database for now; plain JSON and Markdown files.
- Prefer Playwright role/label/text locators over CSS/XPath in generated tests.
- No web UI yet; everything runs from the CLI.

## Safety rules (non-negotiable)

1. **Only test allowed domains.** Before any navigation, request or link-follow, check `isUrlAllowed(config, url)`. Block and log anything outside `allowedDomains` (including redirects, third-party login, and external links). Never run tests against a site that has no client config.
2. **Never store secrets in code.** API keys and test credentials live only in `.env` (git-ignored). Client JSON files hold env var *names*, never values. Never log, print, screenshot-annotate, or write credentials into reports, generated tests, or prompts sent to the model — generated tests must read credentials from `process.env`.
3. **Never perform destructive actions.** Do not delete data, cancel or close accounts, change passwords, send emails/messages to real people, make real payments, or submit real orders. Avoid buttons and flows labeled delete, remove account, pay, purchase, confirm order, etc., unless the client config explicitly marks the site as a sandbox where that flow is safe (e.g. Sauce Demo checkout uses no real payment). When unsure, skip the action and note it in the report.
4. **Human review before delivery.** `src/delivery` only sends reports a human has approved.
