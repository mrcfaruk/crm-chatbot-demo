// HubSpot adapter: same four methods as the mock CRM, backed by the HubSpot CRM v3 API.
// Auth: a Private App access token in HUBSPOT_TOKEN (scopes: crm.objects.contacts.read,
// crm.objects.deals.read, crm.objects.notes.read; crm.schemas.deals.read for stage labels).

const BASE = "https://api.hubapi.com";
const norm = (s) => String(s ?? "").toLowerCase();

export function createHubspotCrm({ token = process.env.HUBSPOT_TOKEN, fetchImpl = fetch } = {}) {
  if (!token) throw new Error("HUBSPOT_TOKEN is missing. Add it to .env.");

  async function api(path, { method = "GET", body } = {}) {
    const res = await fetchImpl(`${BASE}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error(`HubSpot ${method} ${path} failed: ${res.status} ${await res.text()}`);
    return res.json();
  }

  let stageLabels; // stage id -> label, loaded once
  async function loadStages() {
    if (stageLabels) return stageLabels;
    const data = await api("/crm/v3/pipelines/deals");
    stageLabels = {};
    for (const p of data.results) for (const s of p.stages) stageLabels[s.id] = s.label;
    return stageLabels;
  }

  const toContact = (r) => ({
    id: r.id,
    name: [r.properties.firstname, r.properties.lastname].filter(Boolean).join(" "),
    email: r.properties.email ?? null,
    company: r.properties.company ?? null,
    phone: r.properties.phone ?? null,
  });

  return {
    async searchContacts(query) {
      if (!norm(query)) return [];
      const data = await api("/crm/v3/objects/contacts/search", {
        method: "POST",
        body: { query, limit: 10, properties: ["firstname", "lastname", "email", "company", "phone"] },
      });
      return data.results.map(toContact);
    },

    async getContact(id) {
      try {
        const r = await api(`/crm/v3/objects/contacts/${id}?properties=firstname,lastname,email,company,phone`);
        return toContact(r);
      } catch {
        return null;
      }
    },

    async listDeals({ contactId, stage } = {}) {
      const labels = await loadStages();
      const filters = contactId
        ? [{ propertyName: "associations.contact", operator: "EQ", value: contactId }]
        : [];
      const data = await api("/crm/v3/objects/deals/search", {
        method: "POST",
        body: {
          limit: 50,
          properties: ["dealname", "amount", "dealstage", "closedate", "deal_currency_code"],
          ...(filters.length ? { filterGroups: [{ filters }] } : {}),
        },
      });
      return data.results
        .map((r) => ({
          id: r.id,
          contactId: contactId ?? null,
          name: r.properties.dealname,
          stage: labels[r.properties.dealstage] ?? r.properties.dealstage,
          amount: r.properties.amount ? Number(r.properties.amount) : null,
          currency: r.properties.deal_currency_code ?? null,
          closeDate: r.properties.closedate?.slice(0, 10) ?? null,
        }))
        .filter((d) => !stage || norm(d.stage) === norm(stage));
    },

    async getNotes(contactId, limit = 5) {
      const data = await api("/crm/v3/objects/notes/search", {
        method: "POST",
        body: {
          limit,
          sorts: [{ propertyName: "hs_timestamp", direction: "DESCENDING" }],
          properties: ["hs_note_body", "hs_timestamp"],
          filterGroups: [{ filters: [{ propertyName: "associations.contact", operator: "EQ", value: contactId }] }],
        },
      });
      return data.results.map((r) => ({
        id: r.id,
        contactId,
        date: r.properties.hs_timestamp?.slice(0, 10) ?? null,
        text: r.properties.hs_note_body ?? "",
      }));
    },
  };
}
