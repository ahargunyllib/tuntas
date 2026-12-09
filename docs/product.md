# Product Overview

> **Status:** Early discovery · **Last updated:** 2026-12-09\
> **Type:** Learning-oriented AI engineering side project (not a startup)

## 1. Summary

A generic AI customer support platform that helps businesses in any industry resolve customer issues, while giving human operators the context and control to oversee the AI.

- **Customers** talk to the business through whatever channel the business already uses.
- **The AI** answers and investigates using the business's knowledge and systems, and escalates when it can't safely proceed.
- **Operators** handle escalations and approvals from a shared queue.

Both the customer side and the operator side are **channel-agnostic**: each channel plugs in through an adapter, so the core platform doesn't depend on Telegram, Discord, or any specific tool. Everything that differs between businesses (policies, urgency rules, actions, timeouts) is configurable.

The goal is a working end-to-end experience for learning AI engineering, not a feature-complete product.

## 2. Problem (hypothesis)

Across industries, the same few kinds of requests keep coming back:

| Request pattern | E-commerce | SaaS | Travel / booking | Clinic / services |
| --- | --- | --- | --- | --- |
| Status lookup | Where is my order? | Is the outage fixed? | Is my booking confirmed? | When are my results ready? |
| Account and access | Can't log in | Login, password reset, permissions | Can't find my booking | Patient portal access |
| Changes and cancellations | Cancel or change an order | Change or cancel a plan | Change or cancel a booking | Schedule or reschedule an appointment |
| Money | Refund status | Billing errors, wrong charges | Refunds after cancellation | Billing questions |
| How-to and policy | Return policy | How do I use feature X? | Baggage or fare rules | Preparation instructions |

Two observations hold across all of them:

- Many requests need one lookup in a business system plus the right policy, which is a good fit for AI.
- When AI hands off to a human, customers often have to repeat themselves. A good handoff carries the context with it.

See [Research notes](#9-research-notes).

## 3. Interfaces

| Who | Where | Notes |
| --- | --- | --- |
| Customers | The business's existing channels, through customer channel adapters | Telegram is the first adapter |
| Operators: conversations, approvals, queue | Operator channel adapter | Discord is the first adapter |
| Business admins: knowledge, configuration, metrics | Our web app | Needed regardless of channel |

**Why this split:** Knowledge management needs a real UI (upload documents, see warnings, edit Q&A), so a web app is unavoidable. For live operator conversations, Discord is faster to build on, because it already provides real-time messaging, notifications, a mobile app, threads (one per ticket), and buttons (claim, approve, reject). A web inbox can be added later as another operator adapter.

## 4. Scope

**In:**

- Customer channel adapters (Telegram) and operator channel adapters (Discord), plus the web app for admins.
- AI answers routine questions, uses business tools, and escalates what it can't resolve.
- Human approval for consequential actions.
- Shared support queue for tickets that need a human.
- Lightweight onboarding: guided questions, website URLs, document uploads, custom Q&A.
- A generic way to connect business systems (Section 7).
- **Simulated businesses:** three fictional businesses from different industries: an online store, a SaaS product, and a clinic. Each has its own knowledge documents, a mock system API, and test customer conversations. Since there are no real clients, this is how we test that the platform is generic: all of them run on the same platform with only configuration changes, no code changes.

**Later, if time allows:**

- Knowledge-gap suggestions, based on questions that keep getting escalated.
- A second customer channel (for example a web chat widget) to prove the adapter design.

**Out:** automatic assignment or routing, pre-built integrations with specific products (Shopify, Stripe, ...), automatically executed consequential actions, commercial SaaS features (signup, billing).

## 5. AI behavior and boundaries

AI-first, with human oversight. The AI must not invent facts, policies, prices, or promises. When it lacks information, it asks the customer if that helps, otherwise it explains the limitation and escalates.

What the AI may do depends on risk:

| Category | Example | AI may... |
| --- | --- | --- |
| Read the customer's own data, identity verified | Order or booking status | Do it alone |
| Read data for an unverified requester | Details from a bare order number | Not do it; ask for verification or escalate |
| Low-risk, reversible write on the customer's own data, allowed by policy | Resend invoice or confirmation to the email on file | Do it alone |
| Consequential or hard-to-reverse write | Refund, cancel, change plan | Prepare a recommendation; operator approves |

Each business tool declares its risk level, so these rules apply automatically (Section 7).

### Customer identity verification

Each customer channel adapter reports what it knows about the customer's identity. The business configures which verification method to use:

- **Signed identity from the business:** used when the chat runs inside the business's own logged-in website or app. The business tells the platform who the customer is.
- **Account linking:** the customer opens the bot from a one-time link on the business's site (for example a Telegram deep link with a token). This links their channel account to their customer account once.
- **One-time code:** the platform sends a code to the email or phone number that the business system already has on file.

Tools that read or change personal data require a verified identity.

## 6. Tickets and the support queue

### Conversations vs. tickets

Every customer conversation is recorded, together with its outcome (resolved by AI, escalated, abandoned). A **ticket** is created only when a conversation needs a human, for an escalation or an approval.

This keeps the queue limited to work that needs a person, while the conversation records still let us measure how the AI performs on the conversations it handles alone.

- A conversation ends after 24 hours without a message (configurable per business). The customer's next message starts a new one.
- A conversation without a ticket that ends this way is resolved by AI if the AI's last answer came after the customer's last message, and abandoned otherwise.
- A conversation that produced a ticket ends as escalated. It stays open while the ticket is in any state but Closed, even past the 24 hours, and ends when the ticket is Closed.
- **After an escalation, the AI steps back for the rest of the conversation.** It tells the customer once that a person will take over, then stays silent whatever the ticket's state, Waiting on customer and Resolved included. The customer's messages go to the ticket, so the operator sees them, including any sent while the AI was escalating.
- The AI answers the customer again only in a new conversation, after the ticket is Closed.

### States

```mermaid
stateDiagram-v2
    state "Open" as Open
    state "In progress" as InProgress
    state "Waiting on customer" as Waiting
    state "Resolved" as Resolved
    state "Closed" as Closed

    [*] --> Open: AI escalates or needs approval
    Open --> InProgress: operator claims or is assigned
    InProgress --> Open: operator releases
    InProgress --> Waiting: operator asks the customer
    Waiting --> InProgress: customer replies
    Waiting --> Resolved: no reply for N days
    InProgress --> Resolved: operator resolves
    Resolved --> InProgress: customer replies
    Resolved --> Closed: N days with no reply
    Closed --> [*]
```

| State | Meaning | In the queue? |
| --- | --- | --- |
| Open | Needs a human; nobody owns it yet. Approval requests carry a "needs approval" flag | Yes |
| In progress | One operator owns it | Yes, shows the owner |
| Waiting on customer | Operators can't act until the customer replies | No |
| Resolved | Done; a customer reply reopens it with the same owner | No |
| Closed | Locked; set by the system only | No |

- Only operators resolve tickets. The AI can suggest that a ticket looks resolved but does not resolve it.
- N defaults to 3 days and is configurable per business.
- If a customer comes back about a Closed ticket, they are in a new conversation. If it needs a human, a new ticket is created and linked to the old one.

### Prioritization

- The queue is ordered by urgency, then oldest first.
- The AI suggests urgency, business rules can set it for request types the business defines, and operators can override it.

### Operator workflow

- **Pull model:** Operators take tickets from the shared queue themselves, or one operator assigns a ticket to another manually. The system never assigns tickets automatically.
- **Anyone who can see the queue can claim.** There is no separate operator signup: claiming a ticket for the first time registers the operator.
- **Unclaimed reminder:** A pull model risks tickets that nobody picks up. If a ticket stays Open longer than a configured time, the platform pings the operators.
- **One owner per ticket:** The owner is the only one who replies to the customer, so the customer never gets two different answers. In the ticket's thread, the owner's messages go to the customer, and other operators' messages stay as internal notes.
- **Handing off:** An operator who can't handle a ticket hands it to another operator or releases it back to the queue.
- **Handoff summary:** Before taking over, the operator sees a summary instead of the full transcript:
  - what the customer wants
  - what the AI already checked, and which sources it used
  - why it escalated
  - a suggested action plan

An escalation is useful when the AI lacks the capability or authority, or the issue is complex, and the summary means neither the operator nor the customer has to start over.

## 7. Business knowledge and systems

- **Business knowledge** (policies, procedures) comes from guided onboarding, website URLs, document uploads, and custom Q&A, managed in the web app.
- The web app warns about knowledge that conflicts, looks outdated, or is unclear.
- **Live business information** (orders, bookings, subscriptions, appointments) comes from the business's own systems through **tools**. A business registers each tool with:
  - name and description (so the AI knows when to use it)
  - input schema
  - the endpoint and credentials to call it
  - risk level: read, safe write, or needs approval
  - whether a verified customer identity is required

  Tools can come from plain HTTP endpoints or from the business's own MCP server. The risk level and identity requirement are set by the business in both cases.

  The platform knows nothing industry-specific. A "get order status" tool and a "get appointment" tool look the same to the platform. Each simulated business exposes its mock API through the same contract.

## 8. Trust and evaluation

- Operators can see which sources and tools the AI used, why it answered, asked, or escalated, and what it proposed and who approved it.
- Business admins rate AI replies in the web app, where every conversation shows, including the ones the AI handled alone. A rating with a correction can become a custom Q&A entry.
- Customers rate how helpful the support was when a conversation or ticket ends.
- Every lifecycle event is logged (AI-resolved, escalated, approved, rejected, reopened, auto-resolved). Metrics come from these events, for example the share of conversations resolved without escalation and the reopen rate.
- Each simulated business has a set of test scenarios with expected outcomes, which are run to check AI behavior after changes.

## 9. Research notes

- E-commerce: post-sales support, order status, returns, and cancellations make up about 63% of tickets. [eDesk 2026](https://www.edesk.com/blog/state-of-ecommerce-customer-support-2026/)
- SaaS: recurring requests are login issues, billing questions, plan changes, and how-to questions. [Dialpad](https://www.dialpad.com/jp/blog/saas-customer-support/)
- Travel: booking changes, cancellations, refunds, and disruptions drive most of the support load. [Voiso](https://voiso.com/articles/customer-service-challenges-in-the-travel-industry/)
- Outpatient clinics: about 30–40% of incoming calls are to schedule an appointment. [ECG](https://ecgmc.com/insights/blog/1846/how-to-measure-contact-center-effectiveness-start-with-calls-per-scheduled-activ)
- Human-assisted contacts cost far more than self-service (Gartner 2024 median: $13.50 vs. $1.84). [eesel](https://www.eesel.ai/blog/cost-per-ticket-benchmarks)
- 35% of consumers often or always repeat themselves after an AI-to-human handoff (Five9 survey). [CMSWire](https://www.cmswire.com/contact-center/contact-center-leaders-you-have-10-minutes/)
- Zendesk ticket model: solved tickets reopen when the customer replies; closed tickets are locked, and a reply creates a follow-up ticket. [Zendesk](https://support.zendesk.com/hc/en-us/articles/4408887712154)
