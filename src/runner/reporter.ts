/**
 * Playwright reporter that turns a run into reports/<client>/<runId>/results.json
 * plus a screenshots/ folder. Enabled by playwright.config.ts when QA_RUN_DIR is set.
 */
import fs from "node:fs";
import path from "node:path";
import type { FullResult, Reporter, TestCase, TestResult as PwTestResult } from "@playwright/test/reporter";
import type { RunResults, Screenshot, TestEvidence, TestResult } from "../shared/results.js";
import {
  ENV_BASE_URL,
  ENV_CLIENT,
  ENV_RUN_DIR,
  ENV_RUN_ID,
  EVIDENCE_ATTACHMENT,
  SCREENSHOT_ATTACHMENT_PREFIX,
} from "./constants.js";

const ANSI = /\u001b\[[0-9;]*m/g;
const stripAnsi = (s: string) => s.replace(ANSI, "");
const toPosix = (p: string) => p.split(path.sep).join("/");

export default class QaEvidenceReporter implements Reporter {
  private readonly runDir = process.env[ENV_RUN_DIR];
  private readonly results = new Map<string, TestResult>();
  private startedAt = new Date();

  printsToStdio(): boolean {
    return false;
  }

  onBegin(): void {
    this.startedAt = new Date();
    if (this.runDir) fs.mkdirSync(path.join(this.runDir, "screenshots"), { recursive: true });
  }

  onTestEnd(test: TestCase, result: PwTestResult): void {
    if (!this.runDir) return;
    const file = toPosix(path.relative(process.cwd(), test.location.file));
    const evidence = readEvidence(result);
    const notes = [...evidence.notes];

    const slugBase = slug(`${path.basename(test.location.file, ".spec.ts")}-${test.title}`);
    const screenshots: Screenshot[] = [];
    for (const att of result.attachments) {
      if (!att.name.startsWith(SCREENSHOT_ATTACHMENT_PREFIX) || !att.path) continue;
      const kind = att.name.slice(SCREENSHOT_ATTACHMENT_PREFIX.length) as Screenshot["kind"];
      const rel = `screenshots/${slugBase}${result.retry ? `-retry${result.retry}` : ""}-${kind}.png`;
      try {
        fs.copyFileSync(att.path, path.join(this.runDir, rel));
        screenshots.push({ kind, path: rel });
      } catch (err) {
        notes.push(`Could not copy screenshot: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    const err = result.error;
    this.results.set(test.id, {
      id: test.id,
      title: test.title,
      titlePath: test.titlePath().slice(3), // drop root, project and file suites
      file,
      source: file.startsWith("tests/generated/") ? "generated" : "hand-written",
      status: result.status,
      durationMs: result.duration,
      retry: result.retry,
      ...(err
        ? {
            error: {
              message: stripAnsi(err.message ?? err.value ?? "Unknown error"),
              ...(err.stack ? { stack: stripAnsi(err.stack) } : {}),
              ...(err.location
                ? {
                    location: {
                      file: toPosix(path.relative(process.cwd(), err.location.file)),
                      line: err.location.line,
                      column: err.location.column,
                    },
                  }
                : {}),
            },
          }
        : {}),
      ...(evidence.urlAtFailure ? { urlAtFailure: evidence.urlAtFailure } : {}),
      ...(evidence.finalUrl ? { finalUrl: evidence.finalUrl } : {}),
      screenshots,
      consoleMessages: evidence.consoleMessages,
      failedRequests: evidence.failedRequests,
      offDomainRequests: evidence.offDomainRequests,
      notes,
    });
  }

  onEnd(result: FullResult): void {
    if (!this.runDir) return;
    const tests = [...this.results.values()];
    const count = (s: TestResult["status"]) => tests.filter((t) => t.status === s).length;
    const finishedAt = new Date();
    const output: RunResults = {
      schemaVersion: 1,
      client: process.env[ENV_CLIENT] ?? "unknown",
      baseUrl: process.env[ENV_BASE_URL] ?? "",
      runId: process.env[ENV_RUN_ID] ?? path.basename(this.runDir),
      startedAt: this.startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      durationMs: finishedAt.getTime() - this.startedAt.getTime(),
      status: result.status,
      summary: {
        total: tests.length,
        passed: count("passed"),
        failed: count("failed"),
        timedOut: count("timedOut"),
        skipped: count("skipped"),
        interrupted: count("interrupted"),
      },
      tests,
    };
    fs.writeFileSync(path.join(this.runDir, "results.json"), JSON.stringify(output, null, 2));
  }
}

function readEvidence(result: PwTestResult): TestEvidence {
  const att = result.attachments.find((a) => a.name === EVIDENCE_ATTACHMENT && a.body);
  if (att?.body) {
    try {
      return JSON.parse(att.body.toString("utf8")) as TestEvidence;
    } catch {
      /* fall through */
    }
  }
  return {
    consoleMessages: [],
    failedRequests: [],
    offDomainRequests: [],
    notes: ["No evidence captured (test may have failed before the evidence fixture started)."],
  };
}

function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
