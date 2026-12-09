# @tuntas/simulation

The three Simulated Businesses of `docs/product.md` (Section 4): Rumah Rapi, Tagihin, and Klinik Sehat Sentosa. Each has a folder in `src/businesses/` with:

- `knowledge.md`: its Knowledge document, in Indonesian.
- `business.ts`: its name, fixed IDs, and Test scenarios. `src/schema.ts` validates them when the package loads.
- `mock-api.ts`: its Mock API: fixed data and the Tools over it, each with a Risk level and whether it needs a verified identity.

## Mock API

`vp run dev` (or `vp run mock-api` alone) serves every Mock API on `http://127.0.0.1:4010`, at `POST /<business>/<tool>`, with the Tool contract of [ADR-021](../../docs/adr/0021-tool-calls-inside-an-agent-run.md). Each Business has its own `Authorization: Bearer` token, and a safe write needs an `Idempotency-Key`. The data lives in memory and starts again from the fixed data when the process restarts.

Each Business has a read Tool for data that isn't personal (product stock, service status, the doctors' schedule), and Tools that need a verified identity: a personal read, a safe write, and a needs-approval write. The AI gets only the first kind until identity verification (#102) and Approvals (#101) exist.

## Seeding

`vp run db:seed` upserts the Businesses, their Knowledge documents, and their Mock API's Tools by fixed IDs, so running it again updates them instead of adding duplicates. Run it on local databases only. It registers the Tools through the server, so the credentials are encrypted, and it needs:

```bash
export TOOL_CREDENTIALS_KEY="$(openssl rand -base64 32)"  # the same key the server and evaluate use
export TOOLS_ALLOW_PRIVATE_ENDPOINTS=true                 # the Mock API is on 127.0.0.1
```

`SIMULATION_API_URL` points the Tools at another address.

## Test scenarios

A Test scenario ends with a Customer Message and expects a reply or an Escalation. A reply lists the facts it must state, and either decision can list facts it must not state. Each fact matches when any of its regular expressions matches, ignoring case. A lookup of personal data (an order, an invoice, a lab result) expects an Escalation until the Customer's identity can be verified.

`vp run evaluate` runs the scenarios against the real model, with the Mock API running and the same two variables set ([ADR-020](../../docs/adr/0020-evaluate-agent-runs-with-fixed-checks.md)):

```bash
OPENROUTER_API_KEY=... vp run evaluate                     # every scenario, 3 runs each
OPENROUTER_API_KEY=... vp run evaluate --business Tagihin --repeat 1
OPENROUTER_API_KEY=... vp run evaluate --compare latest    # list what changed since the last report
```

`AI_MODEL` picks another OpenRouter model, and `--concurrency` sets how many model calls run at once (default 4).
