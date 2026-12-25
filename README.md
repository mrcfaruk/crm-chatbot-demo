# CRM Chatbot (Claude + tool use)

A chatbot that answers questions about your CRM data: contacts, deals and notes.
It looks the answer up in the CRM first and only then replies, so it does not make facts up.
If the data is not in the CRM, it says so.

> All data in this demo is fake (`data/seed.json`).

## Example

```
you> Which stage is the Lopez deal in?
bot> Maria Lopez (Lopez Hair Studio): "Booking system setup" is in negotiation. 1,800 USD, close date 5 Jan 2027.

you> Who is Ahmet Yilmaz?
bot> I could not find anyone called "Ahmet Yilmaz" in the CRM.
```

It answers in the language you write in (tested in Turkish and English).

## How it works

1. You ask a question.
2. Claude decides which CRM lookup it needs: `search_contacts`, `list_deals` or `get_notes`.
3. The app runs the lookup against your CRM and gives the result back to Claude.
4. Claude writes the answer from that result only.

The CRM sits behind a small adapter with four methods, so the bot code does not change when the CRM does.

| Backend | Status |
|---|---|
| `mock` (local JSON file) | Works. Used by the tests. |
| `airtable` | Works. Tested against a real Airtable base. |
| `hubspot` | Implemented and unit-tested with mocked API responses. Not yet checked against a live HubSpot account. |

## Run it

Needs Node 20.6+ and an Anthropic API key.

```
npm install
copy .env.example .env      # then add your ANTHROPIC_API_KEY
npm run chat                # uses the mock CRM by default
npm test                    # 15 tests, no network needed
```

To use Airtable, set `CRM_BACKEND=airtable`, `AIRTABLE_TOKEN` and `AIRTABLE_BASE_ID` in `.env`.
`node --env-file=.env scripts/seed-airtable.js` creates the three tables in an empty base and loads the demo data.

## Limits (honest list)

- Read-only: the bot cannot change CRM records.
- Airtable adapter loads whole tables and filters in code. Fine for small CRMs, not for very large ones.
- No login or per-user permissions yet. Anyone who can run it sees all records.
- Command-line chat only. A web or Slack front end would be the next step.

## Stack

Node.js, Anthropic API (tool use), Airtable / HubSpot REST APIs.
