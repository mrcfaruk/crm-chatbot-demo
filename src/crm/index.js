import { createMockCrm } from "./mock.js";
import { createHubspotCrm } from "./hubspot.js";
import { createAirtableCrm } from "./airtable.js";

export function createCrm(backend = process.env.CRM_BACKEND ?? "mock") {
  if (backend === "mock") return createMockCrm();
  if (backend === "hubspot") return createHubspotCrm();
  if (backend === "airtable") return createAirtableCrm();
  throw new Error(`Unknown CRM_BACKEND "${backend}". Supported: mock, hubspot, airtable`);
}
