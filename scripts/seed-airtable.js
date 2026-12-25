// One-off: creates Contacts / Deals / Notes tables in an EMPTY Airtable base and loads data/seed.json (fake demo data).
// Token scopes needed: schema.bases:read, schema.bases:write, data.records:write (and data.records:read to chat later).
// Run once:  node --env-file=.env scripts/seed-airtable.js
import { readFileSync } from "node:fs";

const token = process.env.AIRTABLE_TOKEN;
// Keep only the "app..." id, even if a trailing "/" or a full URL was pasted.
const baseId = process.env.AIRTABLE_BASE_ID?.match(/app[A-Za-z0-9]+/)?.[0];
if (!token || !baseId) throw new Error("AIRTABLE_TOKEN and AIRTABLE_BASE_ID (starts with app...) must be set in .env");

const seed = JSON.parse(readFileSync(new URL("../data/seed.json", import.meta.url), "utf8"));
const H = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

async function call(url, method, body) {
  const res = await fetch(url, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
  if (!res.ok) throw new Error(`${method} ${url}: ${res.status} ${await res.text()}`);
  return res.json();
}
const createTable = (name, fields) =>
  call(`https://api.airtable.com/v0/meta/bases/${baseId}/tables`, "POST", { name, fields });
const addRecords = (table, rows) =>
  call(`https://api.airtable.com/v0/${baseId}/${table}`, "POST", {
    typecast: true,
    records: rows.map((fields) => ({ fields })),
  });

const contactsTable = await createTable("Contacts", [
  { name: "Name", type: "singleLineText" },
  { name: "Email", type: "email" },
  { name: "Company", type: "singleLineText" },
  { name: "Phone", type: "phoneNumber" },
]);
const link = { type: "multipleRecordLinks", options: { linkedTableId: contactsTable.id } };
await createTable("Deals", [
  { name: "Name", type: "singleLineText" },
  { name: "Contact", ...link },
  { name: "Stage", type: "singleSelect", options: { choices: ["proposal", "negotiation", "won", "lost"].map((name) => ({ name })) } },
  { name: "Amount", type: "number", options: { precision: 0 } },
  { name: "Currency", type: "singleLineText" },
  { name: "CloseDate", type: "date", options: { dateFormat: { name: "iso" } } },
]);
await createTable("Notes", [
  { name: "Text", type: "multilineText" },
  { name: "Contact", ...link },
  { name: "Date", type: "date", options: { dateFormat: { name: "iso" } } },
]);

const created = await addRecords("Contacts", seed.contacts.map((c) => ({ Name: c.name, Email: c.email, Company: c.company, Phone: c.phone })));
const idMap = Object.fromEntries(seed.contacts.map((c, i) => [c.id, created.records[i].id]));
console.log("contacts:", created.records.length);

await addRecords("Deals", seed.deals.map((d) => ({
  Name: d.name, Contact: [idMap[d.contactId]], Stage: d.stage, Amount: d.amount, Currency: d.currency, CloseDate: d.closeDate,
})));
await addRecords("Notes", seed.notes.map((n) => ({ Text: n.text, Contact: [idMap[n.contactId]], Date: n.date })));
console.log("Done. Set CRM_BACKEND=airtable and run: npm run chat");
