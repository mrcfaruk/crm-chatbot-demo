import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { createCrm } from "./crm/index.js";
import { ask, createClient } from "./agent.js";

const model = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-6";
const crm = createCrm();
const client = createClient();
const messages = [];

const rl = createInterface({ input: stdin, output: stdout });
console.log("CRM chatbot demo. Type a question, or 'exit' to quit.\n");

while (true) {
  const text = (await rl.question("you> ")).trim();
  if (!text) continue;
  if (text.toLowerCase() === "exit") break;
  try {
    console.log(`bot> ${await ask({ client, crm, messages, userText: text, model })}\n`);
  } catch (err) {
    console.error(`error: ${err.message}\n`);
  }
}
rl.close();
