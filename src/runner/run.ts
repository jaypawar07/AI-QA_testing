// Usage: npm run run-tests -- --client <name> [extra Playwright args, e.g. --headed]
// Loads clients/<name>.json, runs that client's tests, and saves evidence to reports/<name>/<runId>/.
// This module never calls an AI model.
import "dotenv/config";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { loadClientConfig, resolveCredentials } from "../shared/client-config.js";
import type { RunResults } from "../shared/results.js";
import { ENV_BASE_URL, ENV_CLIENT, ENV_RUN_DIR, ENV_RUN_ID } from "./constants.js";

const ROOT = process.cwd();

function parseArgs(argv: string[]): { client: string; extra: string[] } {
  let client: string | undefined;
  const extra: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "--client") client = argv[++i];
    else if (arg.startsWith("--client=")) client = arg.slice("--client=".length);
    // PowerShell's npm shim strips "--client", leaving the bare name as the first argument.
    else if (i === 0 && !client && !arg.startsWith("-")) client = arg;
    else extra.push(arg);
  }
  if (!client || !/^[a-z0-9][a-z0-9_-]*$/i.test(client)) {
    throw new Error("Usage: npm run run-tests -- --client <name>   (name = file in clients/ without .json)");
  }
  return { client, extra };
}

async function main(): Promise<number> {
  const { client, extra } = parseArgs(process.argv.slice(2));

  const configPath = path.join(ROOT, "clients", `${client}.json`);
  if (!fs.existsSync(configPath)) throw new Error(`No client config at clients/${client}.json`);
  const config = await loadClientConfig(configPath);
  resolveCredentials(config); // fail fast if login env vars are missing

  const testDirs = [`tests/clients/${client}`, `tests/generated/${client}`].filter((d) =>
    fs.existsSync(path.join(ROOT, d)),
  );
  if (testDirs.length === 0) throw new Error(`No tests found for ${client} in tests/clients/ or tests/generated/`);

  const runId = new Date().toISOString().replace(/\.\d+Z$/, "Z").replace(/:/g, "-");
  const runDir = path.join(ROOT, "reports", client, runId);
  fs.mkdirSync(runDir, { recursive: true });

  console.log(`Client:  ${config.name} (${config.baseUrl})`);
  console.log(`Tests:   ${testDirs.join(", ")}`);
  console.log(`Output:  ${path.relative(ROOT, runDir)}\n`);

  const cli = path.join(ROOT, "node_modules", "@playwright", "test", "cli.js");
  const exitCode = await new Promise<number>((resolve, reject) => {
    const child = spawn(process.execPath, [cli, "test", ...testDirs, ...extra], {
      stdio: "inherit",
      env: {
        ...process.env,
        [ENV_CLIENT]: client,
        [ENV_RUN_DIR]: runDir,
        [ENV_RUN_ID]: runId,
        [ENV_BASE_URL]: config.baseUrl,
      },
    });
    child.on("error", reject);
    child.on("exit", (code) => resolve(code ?? 1));
  });

  const resultsFile = path.join(runDir, "results.json");
  if (!fs.existsSync(resultsFile)) {
    console.error(`\nPlaywright exited with code ${exitCode} and no results.json was written.`);
    return exitCode || 1;
  }
  const results = JSON.parse(fs.readFileSync(resultsFile, "utf8")) as RunResults;
  const s = results.summary;
  console.log(
    `\nRun ${results.status}: ${s.passed}/${s.total} passed, ${s.failed} failed, ${s.timedOut} timed out, ${s.skipped} skipped`,
  );
  console.log(`Results: ${path.relative(ROOT, resultsFile)}`);
  return exitCode;
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  },
);
