import { test } from "node:test";
import assert from "node:assert/strict";
import { createMockCrm } from "../src/crm/mock.js";
import { runTool } from "../src/tools.js";
import { ask } from "../src/agent.js";

const crm = createMockCrm();

test("searchContacts matches name, company and email case-insensitively", async () => {
  assert.equal((await crm.searchContacts("ayşe"))[0].id, "c1");
  assert.equal((await crm.searchContacts("CARTER PLUMBING"))[0].id, "c2");
  assert.equal((await crm.searchContacts("example-salon"))[0].id, "c3");
  assert.deepEqual(await crm.searchContacts(""), []);
  assert.deepEqual(await crm.searchContacts("nobody"), []);
});

test("listDeals filters by contact and stage", async () => {
  assert.equal((await crm.listDeals({ contactId: "c1" })).length, 1);
  assert.deepEqual((await crm.listDeals({ stage: "won" })).map((d) => d.id), ["d2"]);
  assert.equal((await crm.listDeals()).length, 4);
});

test("getNotes returns newest first and respects limit", async () => {
  const notes = await crm.getNotes("c1");
  assert.deepEqual(notes.map((n) => n.id), ["n1", "n2"]);
  assert.equal((await crm.getNotes("c1", 1)).length, 1);
});

test("runTool maps inputs and turns unknown tools into errors", async () => {
  const deals = await runTool(crm, "list_deals", { contact_id: "c3" });
  assert.equal(deals[0].name, "Booking system setup");
  assert.match((await runTool(crm, "nope", {})).error, /Unknown tool/);
});

test("agent loop executes tool calls and returns the final text (fake model)", async () => {
  const script = [
    { stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "search_contacts", input: { query: "Lopez" } }] },
    { stop_reason: "end_turn", content: [{ type: "text", text: "Maria Lopez is in negotiation." }] },
  ];
  const seen = [];
  const client = { messages: { create: async (req) => { seen.push(req.messages.length); return script.shift(); } } };
  const messages = [];
  const answer = await ask({ client, crm, messages, userText: "Where is Lopez?", model: "fake" });
  assert.equal(answer, "Maria Lopez is in negotiation.");
  // second call must include the tool_result for t1
  const toolResult = messages.find((m) => Array.isArray(m.content) && m.content[0]?.type === "tool_result");
  assert.equal(toolResult.content[0].tool_use_id, "t1");
  assert.match(toolResult.content[0].content, /Maria Lopez/);
});
