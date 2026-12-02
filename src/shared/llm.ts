import { createAnthropic } from "./anthropic.js";
import { createGemini } from "./gemini.js";
import { getAiProvider, type AiProvider } from "./env.js";

export interface LlmRequest {
  /** Instructions for the model (role, rules, output format). */
  system?: string;
  /** The task or content for this call. */
  prompt: string;
  /** Upper limit on the length of the reply. Defaults to 16000 tokens. */
  maxTokens?: number;
}

/** Provider-neutral text generation. Feature code should use this, not a provider SDK directly. */
export interface LlmClient {
  provider: AiProvider;
  model: string;
  generate(request: LlmRequest): Promise<string>;
}

const DEFAULT_MAX_TOKENS = 16000;

/** Builds the client for the provider chosen by AI_PROVIDER. */
export function createLlm(): LlmClient {
  return getAiProvider() === "gemini" ? createGeminiLlm() : createAnthropicLlm();
}

function createAnthropicLlm(): LlmClient {
  const { client, model } = createAnthropic();
  return {
    provider: "anthropic",
    model,
    async generate({ system, prompt, maxTokens }) {
      const response = await client.messages.create({
        model,
        max_tokens: maxTokens ?? DEFAULT_MAX_TOKENS,
        ...(system ? { system } : {}),
        messages: [{ role: "user", content: prompt }],
      });
      if (response.stop_reason === "refusal") {
        throw new Error(`Claude declined the request (${response.stop_details?.category ?? "no category"}).`);
      }
      const text = response.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("");
      if (response.stop_reason === "max_tokens") {
        throw new Error(`Claude reply was cut off at max_tokens (${maxTokens ?? DEFAULT_MAX_TOKENS}).`);
      }
      return text;
    },
  };
}

function createGeminiLlm(): LlmClient {
  const { client, model } = createGemini();
  return {
    provider: "gemini",
    model,
    async generate({ system, prompt, maxTokens }) {
      const response = await client.models.generateContent({
        model,
        contents: prompt,
        config: {
          maxOutputTokens: maxTokens ?? DEFAULT_MAX_TOKENS,
          ...(system ? { systemInstruction: system } : {}),
        },
      });
      const text = response.text;
      if (!text) {
        const reason = response.candidates?.[0]?.finishReason ?? response.promptFeedback?.blockReason ?? "unknown";
        throw new Error(`Gemini returned no text (reason: ${reason}).`);
      }
      return text;
    },
  };
}
