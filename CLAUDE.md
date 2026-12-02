# AI QA Testing Service

Given a client web app URL, AI agents explore the app, generate Playwright tests, run them, and draft bug reports. **A human reviews every report before anything is sent to a client.**

Pipeline: `explorer → generator → runner → analyzer → (human review) → delivery`

## Folder structure

| Path | Purpose |
|---|---|
| `src/explorer/` | Drives a browser through the client app and records pages, elements and flows. |
| `src/generator/` | Turns exploration results + key flows into Playwright test files. |
| `src/runner/` | Runs a client's tests and collects evidence. No AI calls. `run.ts` (CLI), `fixtures.ts` (shared `test`/`expect` with evidence capture + domain guard), `reporter.ts` (writes `results.json`). |
| `src/analyzer/` | Uses Claude to triage failures into clear, reproducible bug reports. |
| `src/delivery/` | Packages human-approved reports for the client. Never sends unreviewed output. |
| `src/shared/` | Config loading (`env.ts`), provider-neutral AI client (`llm.ts`) with Claude (`anthropic.ts`) and Gemini (`gemini.ts`) behind it, client config types and safety checks (`client-config.ts`). |
| `clients/` | One JSON config per client (`clients/<name>.json`), validated against `clients/client.schema.json`. |
| `reports/<client>/<runId>/` | One folder per run: `results.json` (shape: `RunResults` in `src/shared/results.ts`) + `screenshots/`. Git-ignored. |
| `tests/clients/<client>/` | Hand-written Playwright specs for a client. |
| `tests/generated/<client>/` | AI-generated Playwright specs (created by the generator). |

## Commands

- `npm run typecheck` — type-check everything
- `npm run check-client -- clients/<name>.json` — validate a client config and check its env vars are set
- `npm run llm:ping` — one tiny request to the configured AI provider to confirm the key and model work
- `npm run run-tests -- --client <name>` — run that client's tests and save evidence to `reports/<name>/<runId>/` (extra Playwright args pass through, e.g. `--headed`, `--grep login`)
- `npm run test:e2e` — plain Playwright run, no results.json (Chromium only)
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
- AI calls go through `createLlm()` in `src/shared/llm.ts`. `AI_PROVIDER` (`anthropic` or `gemini`) picks the provider; feature code must not depend on which one is active.
- Never hardcode a model name; it comes from `ANTHROPIC_MODEL` or `GEMINI_MODEL`.
- If a feature truly needs one provider's special capability, use `createAnthropic()` / `createGemini()` directly, keep it in one module, and use that SDK's own types instead of redefining them.
- Read config through `src/shared/env.ts`; don't read `process.env` ad hoc in feature code (credentials go through `resolveCredentials`).
- Keep modules small and single-purpose; pass the `ClientConfig` object explicitly rather than using globals.
- Write outputs to `reports/<client>/<timestamp>/`. No database for now; plain JSON and Markdown files.
- Every client test (hand-written or generated) imports `{ test, expect }` from `src/runner/fixtures.ts`, never from `@playwright/test`. That gives it `baseURL`, `clientConfig`, `credentials`, evidence capture and the domain guard automatically. Use `page.goto("/")`-style relative URLs and the `credentials` fixture; never put credentials in a spec.
- Prefer Playwright role/label/text locators over CSS/XPath in generated tests.
- No web UI yet; everything runs from the CLI.

## Safety rules (non-negotiable)

1. **Only test allowed domains.** Before any navigation, request or link-follow, check `isUrlAllowed(config, url)`. Block and log anything outside `allowedDomains` (including redirects, third-party login, and external links). Never run tests against a site that has no client config. In tests, the evidence fixture enforces this: off-domain navigations and non-GET requests are aborted; off-domain GET assets (fonts, analytics scripts) are allowed and logged in `offDomainRequests`.
2. **Never store secrets in code.** API keys and test credentials live only in `.env` (git-ignored). Client JSON files hold env var *names*, never values. Never log, print, screenshot-annotate, or write credentials into reports, generated tests, or prompts sent to the model — generated tests must read credentials from `process.env`.
3. **Never perform destructive actions.** Do not delete data, cancel or close accounts, change passwords, send emails/messages to real people, make real payments, or submit real orders. Avoid buttons and flows labeled delete, remove account, pay, purchase, confirm order, etc., unless the client config explicitly marks the site as a sandbox where that flow is safe (e.g. Sauce Demo checkout uses no real payment). When unsure, skip the action and note it in the report.
4. **Human review before delivery.** `src/delivery` only sends reports a human has approved.
