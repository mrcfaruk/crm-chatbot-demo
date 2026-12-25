// One-off: copies data/seed.json (fake demo data) into YOUR HubSpot account.
// Needs extra token scopes: crm.objects.contacts.write, crm.objects.deals.write, crm.objects.notes.write.
// Run once:  node --env-file=.env scripts/seed-hubspot.js
import { readFileSync } from "node:fs";

const token = process.env.HUBSPOT_TOKEN;
if (!token) throw new Error("HUBSPOT_TOKEN is missing in .env");

const seed = JSON.parse(readFileSync(new URL("../data/seed.json", import.meta.url), "utf8"));
const STAGE = { proposal: "presentationscheduled", negotiation: "contractsent", won: "closedwon", lost: "closedlost" };

async function hs(path, method, body) {
  const res = await fetch(`https://api.hubapi.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}
const link = (from, fromId, to, toId) =>
  hs(`/crm/v4/objects/${from}/${fromId}/associations/default/${to}/${toId}`, "PUT");

const idMap = {};
for (const c of seed.contacts) {
  const [first, ...rest] = c.name.split(" ");
  const r = await hs("/crm/v3/objects/contacts", "POST", {
    properties: { firstname: first, lastname: rest.join(" "), email: c.email, company: c.company, phone: c.phone },
  });
  idMap[c.id] = r.id;
  console.log("contact", c.name, r.id);
}
for (const d of seed.deals) {
  const r = await hs("/crm/v3/objects/deals", "POST", {
    properties: {
      dealname: d.name, amount: String(d.amount), dealstage: STAGE[d.stage], pipeline: "default",
      closedate: new Date(d.closeDate).toISOString(), deal_currency_code: d.currency,
    },
  });
  await link("deals", r.id, "contacts", idMap[d.contactId]);
  console.log("deal", d.name, r.id);
}
for (const n of seed.notes) {
  const r = await hs("/crm/v3/objects/notes", "POST", {
    properties: { hs_note_body: n.text, hs_timestamp: new Date(n.date).toISOString() },
  });
  await link("notes", r.id, "contacts", idMap[n.contactId]);
  console.log("note", r.id);
}
console.log("Done.");
