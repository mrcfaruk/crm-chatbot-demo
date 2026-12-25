import Anthropic from "@anthropic-ai/sdk";
import { toolDefinitions, runTool } from "./tools.js";

export const SYSTEM_PROMPT = `You are a CRM assistant for a small business.
Answer ONLY from data returned by your tools. If the data does not contain the answer, say so.
Never invent contacts, deals, amounts or dates. Quote amounts with their currency.
Reply in the language the user writes in. Keep answers short.`;

const MAX_STEPS = 8;

/**
 * Runs one user turn: lets Claude call tools until it produces a final answer.
 * `messages` is mutated so the conversation continues across turns.
 * `client` is injectable so tests can run without network access.
 */
export async function ask({ client, crm, messages, userText, model }) {
  messages.push({ role: "user", content: userText });

  for (let step = 0; step < MAX_STEPS; step++) {
    const res = await client.messages.create({
      model,
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      tools: toolDefinitions,
      messages,
    });
    messages.push({ role: "assistant", content: res.content });

    if (res.stop_reason !== "tool_use") {
      return res.content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("\n");
    }

    const results = [];
    for (const block of res.content) {
      if (block.type !== "tool_use") continue;
      const out = await runTool(crm, block.name, block.input);
      results.push({
        type: "tool_result",
        tool_use_id: block.id,
        content: JSON.stringify(out),
        ...(out?.error ? { is_error: true } : {}),
      });
    }
    messages.push({ role: "user", content: results });
  }
  return "I couldn't finish that request (too many tool steps).";
}

export function createClient() {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY is missing. Copy .env.example to .env and add your key.");
  }
  return new Anthropic();
}
