// Usage: npm run llm:ping
// Makes one tiny request to the provider chosen by AI_PROVIDER to confirm the key and model work.
import { createLlm } from "./llm.js";

try {
  const llm = createLlm();
  console.log(`Provider: ${llm.provider}  Model: ${llm.model}`);
  const reply = await llm.generate({ prompt: "Reply with exactly: pong", maxTokens: 1000 });
  console.log(`Reply: ${reply.trim()}`);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
