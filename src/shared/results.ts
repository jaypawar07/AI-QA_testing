/**
 * Shape of reports/<client>/<runId>/results.json, written by the runner.
 * The analyzer reads this file; change it only together with schemaVersion.
 */

export interface RunResults {
  schemaVersion: 1;
  client: string;
  baseUrl: string;
  /** Folder name under reports/<client>/, e.g. "2026-12-02T16-40-12Z". */
  runId: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  /** Overall Playwright outcome. */
  status: "passed" | "failed" | "timedout" | "interrupted";
  summary: {
    total: number;
    passed: number;
    failed: number;
    timedOut: number;
    skipped: number;
    interrupted: number;
  };
  tests: TestResult[];
}

export type TestStatus = "passed" | "failed" | "timedOut" | "skipped" | "interrupted";

export interface TestResult {
  /** Stable Playwright test id. */
  id: string;
  title: string;
  /** describe blocks + title. */
  titlePath: string[];
  /** Spec file, relative to the project root, forward slashes. */
  file: string;
  /** Where the test came from: tests/clients/... or tests/generated/... */
  source: "hand-written" | "generated";
  status: TestStatus;
  durationMs: number;
  retry: number;
  error?: TestError;
  /** Page URL when the test failed. Only set for failed / timed-out tests. */
  urlAtFailure?: string;
  /** Page URL when the test ended. */
  finalUrl?: string;
  /** Screenshot paths are relative to the run folder. */
  screenshots: Screenshot[];
  consoleMessages: ConsoleEntry[];
  failedRequests: FailedRequest[];
  offDomainRequests: OffDomainRequest[];
  /** Problems collecting evidence (e.g. screenshot failed). */
  notes: string[];
}

export interface TestError {
  message: string;
  stack?: string;
  location?: { file: string; line: number; column: number };
}

export interface Screenshot {
  /** "failure" when the test failed (taken at the moment of failure), otherwise "final". */
  kind: "failure" | "final";
  path: string;
}

export interface ConsoleEntry {
  /** "pageerror" is an uncaught exception in the page. */
  type: "error" | "warning" | "pageerror";
  text: string;
  /** Script location that produced the message, if known. */
  location?: string;
  pageUrl: string;
}

export interface FailedRequest {
  url: string;
  method: string;
  /** HTTP status, or null when the request never got a response (DNS, connection reset, ...). */
  status: number | null;
  statusText?: string;
  /** Browser error text for requests without a response. */
  failure?: string;
  resourceType: string;
}

export interface OffDomainRequest {
  url: string;
  method: string;
  resourceType: string;
  /** "blocked": aborted by the safety guard. "allowed-logged": third-party asset let through. */
  action: "blocked" | "allowed-logged";
  reason: string;
}

/** What the fixture captures inside the test process; the reporter merges it into TestResult. */
export interface TestEvidence {
  consoleMessages: ConsoleEntry[];
  failedRequests: FailedRequest[];
  offDomainRequests: OffDomainRequest[];
  finalUrl?: string;
  urlAtFailure?: string;
  notes: string[];
}
