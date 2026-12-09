# ADR-024: Verify Customers by account linking

- **Status:** Accepted. Needs-approval identity Tools are offered as proposals by ADR-025.
- **Date:** 2026-12-09

## Context

- Tools that read or change a Customer's own data, such as an order or a lab result, need a verified identity (`docs/product.md`, Section 5). Until now they weren't offered at all (ADR-021).
- What a Customer types, such as an order number or a name, proves nothing. Anyone can type another person's order number.
- The Business already knows its customers: they sign in to its site or app. Tuntas knows only a Channel account, such as a Telegram user.
- A Telegram deep link (`t.me/<bot>?start=<payload>`) carries at most 64 characters of `A-Z a-z 0-9 _ -`.

## Decision

- **Account linking comes first.** A signed-in customer opens the bot from a link on the Business's site. That links their Channel account to the Business's customer record.
- **The Business issues and redeems the one-time token.** Its site puts the token in the deep link. The Telegram adapter sends `/start <token>` to `customerChannel.linkIdentity`. Tuntas then `POST`s `{ "token": ... }` to the Business's identity endpoint, which answers `{ "customerRef": ... }` or an error.
- **The identity endpoint is called like a Tool:** through the same HTTP client, with encrypted credentials (bound to the Business) and the endpoint rules of ADR-022.
- **Tuntas records each redeemed token** by its SHA-256 hash. A token works once, even if the Business's endpoint accepts it twice. If the same Customer sends it again, as a retried Telegram update does, the answer is still "linked".
- **The Customer row keeps the Customer reference** (`verifiedCustomerRef`, `verifiedAt`), per Channel account. Linking again replaces it. Each link is a `customer.verified` Event.
- **For a Verified Customer, an Agent run offers the identity Tools** that are reads or safe writes. They get the Customer reference in a `Tuntas-Customer-Ref` header, never in the input.
- **For an unverified Customer, those Tools aren't offered.** The prompt lists them by name and description, so the AI can tell the Customer to link their account, as the Knowledge document describes, or escalate.
- **The Customer gets a fixed reply** saying whether linking worked.

## Reasons

- **The Business already authenticates its customers.** Linking reuses that sign-in, so Tuntas sends no email or SMS.
- **A token the Business issues fits in a deep link.** A signed token with a Customer reference and an expiry doesn't fit in 64 characters.
- **Calling the Business keeps Tuntas without an inbound API for Businesses.** It reuses the credential and SSRF handling Tools already have.
- **A header the model never sees can't be forged by prompt injection.** The Business's system scopes its answer to that reference, so a Customer who types another order number gets nothing.

## Consequences

- **The Business must build two things:** a page that issues the token and shows the link, and the identity endpoint. Each Simulated Business's Mock API has both.
- **A token's expiry and single use are the Business's job.** Tuntas only adds the single use on its side.
- **A stolen link links the thief's Channel account.** Short expiry on the Business's side limits this.
- **A Verified Customer stays verified** until they link again. Nothing expires or unlinks yet.
- **A Customer who links mid-Conversation must ask again.** Linking doesn't wake an Agent run.

## Alternatives considered

- **Tuntas issues the token** through an inbound API that the Business calls with an API key. That is a new authenticated surface for every Business.
- **A token signed by the Business** (a JWT, or an HMAC of the Customer reference and an expiry) that Tuntas verifies offline. It doesn't fit in a Telegram deep link.
- **The Customer reference in the Tool's input.** The model would see it and could be talked into changing it.
- **A one-time code by email or SMS.** It needs a sending provider and the contact on file. It comes later, as `product.md` lists it.

## Not decided here

Signed identity from a logged-in web chat, one-time codes, unlinking, expiry of a link, and the console screen where a Business sets its identity endpoint.
