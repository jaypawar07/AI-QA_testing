import { readFile } from "node:fs/promises";

/**
 * Format of a file in clients/<name>.json.
 * Credentials are NEVER stored here — only the names of env vars that hold them.
 */
export interface ClientConfig {
  name: string;
  baseUrl: string;
  /** Hostnames the agents may visit, e.g. "www.saucedemo.com". Exact match only. */
  allowedDomains: string[];
  testLogin?: TestLogin;
  keyFlows: KeyFlow[];
}

export interface TestLogin {
  /** Path or absolute URL of the login page. Defaults to baseUrl. */
  loginUrl?: string;
  /** Name of the env var that holds the username, e.g. "SAUCEDEMO_USERNAME". */
  usernameEnv: string;
  /** Name of the env var that holds the password, e.g. "SAUCEDEMO_PASSWORD". */
  passwordEnv: string;
}

export interface KeyFlow {
  name: string;
  description: string;
}

export interface ResolvedCredentials {
  username: string;
  password: string;
}

const ENV_NAME = /^[A-Z][A-Z0-9_]*$/;

export async function loadClientConfig(path: string): Promise<ClientConfig> {
  const raw: unknown = JSON.parse(await readFile(path, "utf8"));
  return validateClientConfig(raw, path);
}

export function validateClientConfig(raw: unknown, source = "client config"): ClientConfig {
  const errors: string[] = [];
  const obj = (raw ?? {}) as Record<string, unknown>;

  if (typeof obj.name !== "string" || !obj.name.trim()) errors.push("name must be a non-empty string");

  let baseHost: string | undefined;
  if (typeof obj.baseUrl !== "string") {
    errors.push("baseUrl must be a string");
  } else {
    try {
      const url = new URL(obj.baseUrl);
      if (url.protocol !== "https:" && url.protocol !== "http:") errors.push("baseUrl must be http(s)");
      baseHost = url.hostname;
    } catch {
      errors.push(`baseUrl is not a valid URL: ${obj.baseUrl}`);
    }
  }

  const domains = obj.allowedDomains;
  if (!Array.isArray(domains) || domains.length === 0 || !domains.every((d) => typeof d === "string" && d)) {
    errors.push("allowedDomains must be a non-empty array of hostnames");
  } else if (baseHost && !domains.map((d: string) => d.toLowerCase()).includes(baseHost.toLowerCase())) {
    errors.push(`allowedDomains must include the baseUrl host (${baseHost})`);
  }

  if (obj.testLogin !== undefined) {
    const login = obj.testLogin as Record<string, unknown>;
    for (const key of ["usernameEnv", "passwordEnv"] as const) {
      const v = login[key];
      if (typeof v !== "string" || !ENV_NAME.test(v)) {
        errors.push(`testLogin.${key} must be an env var NAME like MY_APP_USERNAME (not the credential itself)`);
      }
    }
    for (const forbidden of ["username", "password", "user", "pass"]) {
      if (forbidden in login) errors.push(`testLogin.${forbidden} is not allowed — store credentials in env vars`);
    }
  }

  const flows = obj.keyFlows;
  if (!Array.isArray(flows) || flows.length === 0) {
    errors.push("keyFlows must be a non-empty array");
  } else {
    flows.forEach((f, i) => {
      const flow = (f ?? {}) as Record<string, unknown>;
      if (typeof flow.name !== "string" || !flow.name) errors.push(`keyFlows[${i}].name is required`);
      if (typeof flow.description !== "string" || !flow.description)
        errors.push(`keyFlows[${i}].description is required`);
    });
  }

  if (errors.length) throw new Error(`Invalid ${source}:\n  - ${errors.join("\n  - ")}`);
  return obj as unknown as ClientConfig;
}

/** Reads test credentials from the env vars the config names. Throws if any are missing. */
export function resolveCredentials(config: ClientConfig): ResolvedCredentials | undefined {
  if (!config.testLogin) return undefined;
  const { usernameEnv, passwordEnv } = config.testLogin;
  const username = process.env[usernameEnv];
  const password = process.env[passwordEnv];
  const missing = [!username && usernameEnv, !password && passwordEnv].filter(Boolean);
  if (missing.length) throw new Error(`Missing test login env vars for ${config.name}: ${missing.join(", ")}`);
  return { username: username!, password: password! };
}

/** Safety gate: true only if the URL is http(s) and its host is in allowedDomains. */
export function isUrlAllowed(config: ClientConfig, url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url, config.baseUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
  const host = parsed.hostname.toLowerCase();
  return config.allowedDomains.some((d) => d.toLowerCase() === host);
}
