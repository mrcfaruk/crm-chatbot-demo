import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const DEFAULT_SEED = join(here, "..", "..", "data", "seed.json");

const norm = (s) => String(s ?? "").toLowerCase();

/**
 * A CRM adapter exposes the same four methods whatever the backend is.
 * Swap this for a HubSpot adapter later without touching the chatbot.
 */
export function createMockCrm(seedPath = DEFAULT_SEED) {
  const data = JSON.parse(readFileSync(seedPath, "utf8"));

  return {
    async searchContacts(query) {
      const q = norm(query);
      if (!q) return [];
      return data.contacts.filter((c) =>
        [c.name, c.email, c.company].some((f) => norm(f).includes(q)),
      );
    },

    async getContact(id) {
      return data.contacts.find((c) => c.id === id) ?? null;
    },

    async listDeals({ contactId, stage } = {}) {
      return data.deals.filter(
        (d) =>
          (!contactId || d.contactId === contactId) &&
          (!stage || norm(d.stage) === norm(stage)),
      );
    },

    async getNotes(contactId, limit = 5) {
      return data.notes
        .filter((n) => n.contactId === contactId)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, limit);
    },
  };
}
