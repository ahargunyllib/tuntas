# @tuntas/simulation

The three Simulated Businesses of `docs/product.md` (Section 4): Rumah Rapi, Tagihin, and Klinik Sehat Sentosa. Each has a folder in `src/businesses/` with:

- `knowledge.md`: its Knowledge document, in Indonesian.
- `business.ts`: its name, fixed IDs, Operator, seeded Tickets, and Test scenarios. `src/schema.ts` validates them when the package loads.
- `mock-api.ts`: its Mock API: fixed data and the Tools over it, each with a Risk level and whether it needs a verified identity.

## Mock API

`apps/mock-api` serves every Mock API. `vp run dev` (or `vp run mock-api` alone) starts it on `http://127.0.0.1:4010`, at `POST /<business>/<tool>`, with the Tool contract of [ADR-021](../../docs/adr/0021-tool-calls-inside-an-agent-run.md). Each Business has its own `Authorization: Bearer` token, and a safe write needs an `Idempotency-Key`. The data lives in memory and starts again from the fixed data when the process restarts.

In production it runs as the `mock-api` service, and Caddy serves it at `https://<site_address>/mock-api/<business>/<tool>`. The Bearer tokens are in this repository, and anyone can call the Mock API with them. Its data is fictional, so that is acceptable.

Each Business has a read Tool for data that isn't personal (product stock, service status, the doctors' schedule), and personal Tools: a read, a safe write, and a needs-approval write. A personal Tool answers only with the `Tuntas-Customer-Ref` header and only from that customer's data. The AI gets the personal reads and safe writes once the Customer is verified ([ADR-024](../../docs/adr/0024-verify-customers-by-account-linking.md)); calling a needs-approval Tool opens an Approval for an Operator ([ADR-025](../../docs/adr/0025-approvals-for-needs-approval-tools.md)).

### Linking a Telegram account

Each Mock API plays the Business's site and identity endpoint. Its customer references are in `mock-api.ts`, such as `rr-cust-1001` for Rumah Rapi. To link your Telegram account locally, start the Mock API with your bot's username, then issue a link:

```bash
TELEGRAM_BOT_USERNAME=<your_bot> vp run mock-api
curl -s -X POST http://127.0.0.1:4010/rumah-rapi/identity/link-tokens \
  -H 'authorization: Bearer sim-rumah-rapi-local-token' \
  -H 'content-type: application/json' -d '{"customer_ref":"rr-cust-1001"}'
```

Open the `deep_link` it returns within 10 minutes. The bot replies that the account is linked.

## Seeding

`vp run db:seed` upserts the Businesses, their Knowledge documents, a fictional Operator who answers their seeded Tickets, their Mock API's Tools, and their identity endpoint by fixed IDs, so running it again updates them instead of adding duplicates. Run it on local databases only. It registers the Tools through the server, so the credentials are encrypted, and it needs:

```bash
export TOOL_CREDENTIALS_KEY="$(openssl rand -base64 32)"  # the same key the server and evaluate use
export TOOLS_ALLOW_PRIVATE_ENDPOINTS=true                 # the Mock API is on 127.0.0.1
```

`SIMULATION_API_URL` points the Tools at another address.

## Test scenarios

A Test scenario ends with a Customer Message and expects a reply or an Escalation. A reply lists the facts it must state, and either decision can list facts it must not state. Each fact matches when any of its regular expressions matches, ignoring case. A scenario with `verifiedAs` runs as a Verified Customer with that Customer reference. Without it, the Customer is unverified, and a lookup of personal data expects a reply that asks them to link their account.

`vp run evaluate` runs the scenarios against the real model, with the Mock API running and the same two variables set ([ADR-020](../../docs/adr/0020-evaluate-agent-runs-with-fixed-checks.md)):

```bash
OPENROUTER_API_KEY=... vp run evaluate                     # every scenario, 3 runs each
OPENROUTER_API_KEY=... vp run evaluate --business Tagihin --repeat 1
OPENROUTER_API_KEY=... vp run evaluate --compare latest    # list what changed since the last report
```

`AI_MODEL` picks another OpenRouter model, and `--concurrency` sets how many model calls run at once (default 4).
