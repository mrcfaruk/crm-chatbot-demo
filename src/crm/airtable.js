// Airtable adapter: same four methods as the mock CRM.
// Expects three tables in one base:
//   Contacts: Name, Email, Company, Phone
//   Deals:    Name, Contact (link to Contacts), Stage, Amount, Currency, CloseDate
//   Notes:    Text, Contact (link to Contacts), Date
// Records are fetched and filtered in code, which is fine for small CRMs (a few thousand rows).
// Auth: Personal Access Token with data.records:read on the base.

const BASE = "https://api.airtable.com/v0";
const MAX_PAGES = 20; // safety cap: 20 pages x 100 records
const norm = (s) => String(s ?? "").toLowerCase();

export function createAirtableCrm({
  token = process.env.AIRTABLE_TOKEN,
  baseId = process.env.AIRTABLE_BASE_ID?.match(/app[A-Za-z0-9]+/)?.[0],
  tables = { contacts: "Contacts", deals: "Deals", notes: "Notes" },
  fetchImpl = fetch,
} = {}) {
  if (!token) throw new Error("AIRTABLE_TOKEN is missing. Add it to .env.");
  if (!baseId) throw new Error("AIRTABLE_BASE_ID is missing. Add it to .env.");

  async function listAll(table) {
    const records = [];
    let offset;
    for (let page = 0; page < MAX_PAGES; page++) {
      const qs = new URLSearchParams({ pageSize: "100" });
      if (offset) qs.set("offset", offset);
      const res = await fetchImpl(`${BASE}/${baseId}/${encodeURIComponent(table)}?${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`Airtable ${table} failed: ${res.status} ${await res.text()}`);
      const data = await res.json();
      records.push(...data.records);
      offset = data.offset;
      if (!offset) break;
    }
    return records;
  }

  const toContact = (r) => ({
    id: r.id,
    name: r.fields.Name ?? "",
    email: r.fields.Email ?? null,
    company: r.fields.Company ?? null,
    phone: r.fields.Phone ?? null,
  });

  const toDeal = (r) => ({
    id: r.id,
    contactId: r.fields.Contact?.[0] ?? null,
    name: r.fields.Name ?? "",
    stage: r.fields.Stage ?? null,
    amount: r.fields.Amount ?? null,
    currency: r.fields.Currency ?? null,
    closeDate: r.fields.CloseDate ?? null,
  });

  return {
    async searchContacts(query) {
      const q = norm(query);
      if (!q) return [];
      const all = (await listAll(tables.contacts)).map(toContact);
      return all.filter((c) => [c.name, c.email, c.company].some((f) => norm(f).includes(q)));
    },

    async getContact(id) {
      const all = await listAll(tables.contacts);
      const r = all.find((x) => x.id === id);
      return r ? toContact(r) : null;
    },

    async listDeals({ contactId, stage } = {}) {
      const all = (await listAll(tables.deals)).map(toDeal);
      return all.filter(
        (d) => (!contactId || d.contactId === contactId) && (!stage || norm(d.stage) === norm(stage)),
      );
    },

    async getNotes(contactId, limit = 5) {
      const all = await listAll(tables.notes);
      return all
        .filter((r) => r.fields.Contact?.includes(contactId))
        .map((r) => ({ id: r.id, contactId, date: r.fields.Date ?? null, text: r.fields.Text ?? "" }))
        .sort((a, b) => String(b.date).localeCompare(String(a.date)))
        .slice(0, limit);
    },
  };
}
