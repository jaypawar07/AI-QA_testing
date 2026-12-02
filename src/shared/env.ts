import "dotenv/config";

/** Read a required environment variable or throw a clear error. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(`Missing required environment variable ${name}. See .env.example.`);
  }
  return value;
}

export interface AnthropicConfig {
  apiKey: string;
  model: string;
}

/** Anthropic settings come only from the environment; the model is never hardcoded. */
export function getAnthropicConfig(): AnthropicConfig {
  return {
    apiKey: requireEnv("ANTHROPIC_API_KEY"),
    model: requireEnv("ANTHROPIC_MODEL"),
  };
}
