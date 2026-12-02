import Anthropic from "@anthropic-ai/sdk";
import { getAnthropicConfig } from "./env.js";

/**
 * Shared Anthropic client plus the configured model name.
 * Every module should get its client and model from here.
 */
export function createAnthropic(): { client: Anthropic; model: string } {
  const { apiKey, model } = getAnthropicConfig();
  return { client: new Anthropic({ apiKey }), model };
}
