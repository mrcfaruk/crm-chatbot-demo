import { test } from "node:test";
import assert from "node:assert/strict";
import { createAirtableCrm } from "../src/crm/airtable.js";

// Fake Airtable: serves canned pages per table, supports offset pagination.
function fakeFetch(tables, calls = []) {
  return async (url, init) => {
    const u = new URL(url);
    const table = decodeURIComponent(u.pathname.split("/").pop());
    calls.push({ table, offset: u.searchParams.get("offset"), auth: init.headers.Authorization });
    const pages = tables[table];
    if (!pages) return { ok: false, status: 404, text: async () => "no table" };
    const idx = Number(u.searchParams.get("offset") ?? 0);
    const body = { records: pages[idx] };
    if (idx + 1 < pages.length) body.offset = String(idx + 1);
    return { ok: true, status: 200, json: async () => body };
  };
}

const data = {
  Contacts: [[
    { id: "recA", fields: { Name: "Maria Lopez", Email: "m@x.test", Company: "Lopez Hair Studio" } },
    { id: "recB", fields: { Name: "John Carter", Company: "Carter Plumbing" } },
  ]],
  Deals: [[
    { id: "recD1", fields: { Name: "Booking system", Contact: ["recA"], Stage: "negotiation", Amount: 1800, Currency: "USD", CloseDate: "2027-01-05" } },
  ], [
    { id: "recD2", fields: { Name: "Maintenance", Contact: ["recB"], Stage: "won", Amount: 300 } },
  ]],
  Notes: [[
    { id: "recN1", fields: { Text: "old", Contact: ["recA"], Date: "2026-12-01" } },
    { id: "recN2", fields: { Text: "new", Contact: ["recA"], Date: "2026-12-20" } },
    { id: "recN3", fields: { Text: "other", Contact: ["recB"], Date: "2026-12-21" } },
  ]],
};

test("requires token and base id", () => {
  assert.throws(() => createAirtableCrm({ token: "", baseId: "b" }), /AIRTABLE_TOKEN/);
  assert.throws(() => createAirtableCrm({ token: "t", baseId: "" }), /AIRTABLE_BASE_ID/);
});

test("searchContacts filters in code and maps fields", async () => {
  const calls = [];
  const crm = createAirtableCrm({ token: "t", baseId: "b", fetchImpl: fakeFetch(data, calls) });
  const res = await crm.searchContacts("lopez");
  assert.deepEqual(res, [{ id: "recA", name: "Maria Lopez", email: "m@x.test", company: "Lopez Hair Studio", phone: null }]);
  assert.equal(calls[0].auth, "Bearer t");
  assert.deepEqual(await crm.searchContacts(""), []);
});

test("listDeals follows pagination and filters by contact and stage", async () => {
  const crm = createAirtableCrm({ token: "t", baseId: "b", fetchImpl: fakeFetch(data) });
  assert.equal((await crm.listDeals()).length, 2); // both pages
  assert.deepEqual((await crm.listDeals({ contactId: "recA" })).map((d) => d.name), ["Booking system"]);
  assert.deepEqual((await crm.listDeals({ stage: "WON" })).map((d) => d.id), ["recD2"]);
});

test("getNotes returns only that contact's notes, newest first", async () => {
  const crm = createAirtableCrm({ token: "t", baseId: "b", fetchImpl: fakeFetch(data) });
  const notes = await crm.getNotes("recA");
  assert.deepEqual(notes.map((n) => n.text), ["new", "old"]);
  assert.equal((await crm.getNotes("recA", 1)).length, 1);
});

test("API errors include the table and status", async () => {
  const crm = createAirtableCrm({ token: "t", baseId: "b", fetchImpl: fakeFetch({}) });
  await assert.rejects(() => crm.searchContacts("x"), /Contacts failed: 404/);
});
