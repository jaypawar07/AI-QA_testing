import { GoogleGenAI } from "@google/genai";
import { getGeminiConfig } from "./env.js";

/**
 * Shared Gemini client plus the configured model name.
 * Use this only for Gemini-specific features; otherwise use createLlm() from llm.ts.
 */
export function createGemini(): { client: GoogleGenAI; model: string } {
  const { apiKey, model } = getGeminiConfig();
  return { client: new GoogleGenAI({ apiKey }), model };
}
