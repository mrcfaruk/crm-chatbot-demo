// Tool definitions Claude can call, plus the code that runs them against a CRM adapter.

export const toolDefinitions = [
  {
    name: "search_contacts",
    description:
      "Find contacts by name, email or company (partial, case-insensitive). Returns contact records including their id.",
    input_schema: {
      type: "object",
      properties: { query: { type: "string", description: "Text to search for" } },
      required: ["query"],
    },
  },
  {
    name: "list_deals",
    description:
      "List deals, optionally filtered by contact id and/or stage (e.g. proposal, negotiation, won, lost).",
    input_schema: {
      type: "object",
      properties: {
        contact_id: { type: "string" },
        stage: { type: "string" },
      },
    },
  },
  {
    name: "get_notes",
    description: "Get the most recent notes for a contact, newest first.",
    input_schema: {
      type: "object",
      properties: {
        contact_id: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 20 },
      },
      required: ["contact_id"],
    },
  },
];

/** Run one tool call. Always returns a JSON-serialisable value; errors become { error }. */
export async function runTool(crm, name, input = {}) {
  try {
    switch (name) {
      case "search_contacts":
        return await crm.searchContacts(input.query);
      case "list_deals":
        return await crm.listDeals({ contactId: input.contact_id, stage: input.stage });
      case "get_notes":
        return await crm.getNotes(input.contact_id, input.limit);
      default:
        return { error: `Unknown tool: ${name}` };
    }
  } catch (err) {
    return { error: String(err?.message ?? err) };
  }
}
