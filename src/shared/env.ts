import "dotenv/config";

/** Read a required environment variable or throw a clear error. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(`Missing required environment variable ${name}. See .env.example.`);
  }
  return value;
}

export type AiProvider = "anthropic" | "gemini";

/** Which AI provider to use, from AI_PROVIDER. Defaults to "anthropic". */
export function getAiProvider(): AiProvider {
  const value = (process.env.AI_PROVIDER ?? "anthropic").trim().toLowerCase();
  if (value !== "anthropic" && value !== "gemini") {
    throw new Error(`AI_PROVIDER must be "anthropic" or "gemini", got "${value}".`);
  }
  return value;
}

export interface ProviderConfig {
  apiKey: string;
  model: string;
}

/** Anthropic settings come only from the environment; the model is never hardcoded. */
export function getAnthropicConfig(): ProviderConfig {
  return {
    apiKey: requireEnv("ANTHROPIC_API_KEY"),
    model: requireEnv("ANTHROPIC_MODEL"),
  };
}

/** Gemini settings come only from the environment; the model is never hardcoded. */
export function getGeminiConfig(): ProviderConfig {
  return {
    apiKey: requireEnv("GEMINI_API_KEY"),
    model: requireEnv("GEMINI_MODEL"),
  };
}
