import { test } from "node:test";
import assert from "node:assert/strict";
import { createHubspotCrm } from "../src/crm/hubspot.js";

// Fake HubSpot: records requests, answers from canned JSON by path.
function fakeFetch(routes, calls) {
  return async (url, init) => {
    const path = url.replace("https://api.hubapi.com", "");
    calls.push({ path, method: init.method, body: init.body ? JSON.parse(init.body) : null, auth: init.headers.Authorization });
    const key = Object.keys(routes).find((k) => path.startsWith(k));
    if (!key) return { ok: false, status: 404, text: async () => "not found" };
    return { ok: true, status: 200, json: async () => routes[key] };
  };
}

test("requires a token", () => {
  assert.throws(() => createHubspotCrm({ token: "" }), /HUBSPOT_TOKEN/);
});

test("searchContacts maps HubSpot properties", async () => {
  const calls = [];
  const crm = createHubspotCrm({
    token: "t",
    fetchImpl: fakeFetch({ "/crm/v3/objects/contacts/search": { results: [{ id: "9", properties: { firstname: "Maria", lastname: "Lopez", email: "m@x.test", company: "Lopez Hair Studio" } }] } }, calls),
  });
  const res = await crm.searchContacts("Lopez");
  assert.deepEqual(res[0], { id: "9", name: "Maria Lopez", email: "m@x.test", company: "Lopez Hair Studio", phone: null });
  assert.equal(calls[0].auth, "Bearer t");
  assert.equal(calls[0].body.query, "Lopez");
});

test("listDeals resolves stage labels and filters by stage and contact", async () => {
  const calls = [];
  const crm = createHubspotCrm({
    token: "t",
    fetchImpl: fakeFetch({
      "/crm/v3/pipelines/deals": { results: [{ stages: [{ id: "contractsent", label: "Contract Sent" }, { id: "closedwon", label: "Closed Won" }] }] },
      "/crm/v3/objects/deals/search": { results: [
        { id: "1", properties: { dealname: "Booking system", amount: "1800", dealstage: "contractsent", closedate: "2027-01-05T00:00:00Z", deal_currency_code: "USD" } },
        { id: "2", properties: { dealname: "Maintenance", amount: "300", dealstage: "closedwon" } },
      ] },
    }, calls),
  });
  const won = await crm.listDeals({ contactId: "9", stage: "closed won" });
  assert.deepEqual(won.map((d) => d.name), ["Maintenance"]);
  const search = calls.find((c) => c.path.includes("deals/search"));
  assert.equal(search.body.filterGroups[0].filters[0].propertyName, "associations.contact");
  const all = await crm.listDeals();
  assert.equal(all[0].stage, "Contract Sent");
  assert.equal(all[0].amount, 1800);
});

test("getNotes returns date and text", async () => {
  const crm = createHubspotCrm({
    token: "t",
    fetchImpl: fakeFetch({ "/crm/v3/objects/notes/search": { results: [{ id: "5", properties: { hs_note_body: "Call back", hs_timestamp: "2026-12-20T10:00:00Z" } }] } }, []),
  });
  assert.deepEqual((await crm.getNotes("9"))[0], { id: "5", contactId: "9", date: "2026-12-20", text: "Call back" });
});

test("API errors surface with status", async () => {
  const crm = createHubspotCrm({ token: "t", fetchImpl: fakeFetch({}, []) });
  await assert.rejects(() => crm.searchContacts("x"), /404/);
});
