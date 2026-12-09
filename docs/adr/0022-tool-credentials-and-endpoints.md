# ADR-022: Encrypted Tool credentials and public endpoints only

- **Status:** Accepted. The same rules cover MCP servers (ADR-026).
- **Date:** 2026-12-09

## Context

- A Tool's credentials are secret headers, such as `Authorization`, for the Business's own systems (ADR-021). A leak of the database would leak them.
- A Business admin types the Tool's endpoint. The server then calls it, so a bad endpoint could make the server reach its own network: the database, the cloud metadata address, or other services on the VPS (ADR-013). That is server-side request forgery (SSRF).
- Tuntas runs as one server on one VPS (ADR-013), and keeps its secrets in Ansible Vault.

## Decision

- **Secret headers are encrypted with AES-256-GCM** (`node:crypto`) before they are stored.
  - The key is `TOOL_CREDENTIALS_KEY`: 32 random bytes in base64, kept in Ansible Vault like the other secrets.
  - Each encryption has a new 12-byte IV. The Business and Tool IDs are authenticated data, so credentials copied to another Tool don't decrypt.
  - The stored value carries a key ID (a hash of the key), so a key change shows which Tools need their credentials again.
  - Credentials are decrypted only when a Tool is called. The console shows header names, never values, and nothing logs them.
- **Without `TOOL_CREDENTIALS_KEY`**, the server starts and warns. Tools without credentials still work; a Tool with credentials can't be registered, and its calls fail.
- **Tool endpoints must be public:**
  - At registration, the endpoint must use `https` and must not be `localhost` or a private, loopback, link-local, shared, or multicast IP address.
  - At call time, the hostname is resolved, and every address must be public. The check runs in the HTTP client's DNS lookup, so the address that was checked is the one that is connected to.
  - Redirects are refused, so a public endpoint can't forward the request to a private one.
- **`TOOLS_ALLOW_PRIVATE_ENDPOINTS=true` turns the endpoint rules off**, for local development and tests that call a stub server on `127.0.0.1`. It is never set in production.

## Reasons

- **AES-GCM in `node:crypto`** encrypts and authenticates without a new dependency.
- **An env key is enough for one VPS.** The key lives apart from the database, so a database dump alone reveals nothing.
- **Checking the resolved address**, not only the URL, stops a hostname that resolves to a private address, including one that changes between checks (DNS rebinding).

## Consequences

- **Losing the key loses every Tool's credentials.** Business admins enter them again.
- **Changing the key** means entering credentials again too; there is no re-encryption step yet.
- **A Business's system behind a private network can't be a Tool.** It needs a public `https` endpoint.
- **The Simulated Businesses' mock APIs** need `TOOLS_ALLOW_PRIVATE_ENDPOINTS` locally, or a public address.

## Alternatives considered

- **A secrets manager or KMS** (Vault, AWS KMS): key rotation and audit, but another service for one VPS.
- **PostgreSQL `pgcrypto`:** the key would travel to the database with each query.
- **Plaintext with database access control:** any backup or dump leaks every credential.
- **An outbound proxy that blocks private ranges:** stronger, but another process to run; the lookup check covers the same cases here.

## Not decided here

Re-encrypting credentials under a new key, per-Business keys, and allow-lists of endpoints.
