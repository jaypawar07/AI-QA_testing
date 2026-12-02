// Usage: npm run check-client -- clients/saucedemo.json
// Validates a client config and reports whether its login env vars are set (never prints values).
import "dotenv/config";
import { loadClientConfig } from "./client-config.js";

const path = process.argv[2];
if (!path) {
  console.error("Usage: npm run check-client -- clients/<name>.json");
  process.exit(1);
}

try {
  const config = await loadClientConfig(path);
  console.log(`OK: ${config.name}`);
  console.log(`  baseUrl:        ${config.baseUrl}`);
  console.log(`  allowedDomains: ${config.allowedDomains.join(", ")}`);
  console.log(`  keyFlows:       ${config.keyFlows.map((f) => f.name).join(", ")}`);
  if (config.testLogin) {
    for (const name of [config.testLogin.usernameEnv, config.testLogin.passwordEnv]) {
      console.log(`  env ${name}: ${process.env[name] ? "set" : "MISSING"}`);
    }
  } else {
    console.log("  testLogin:      none");
  }
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
