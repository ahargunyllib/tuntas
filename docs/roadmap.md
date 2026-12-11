# Roadmap

> **Last updated:** 2026-12-11

The order in which the scope of [`docs/product.md`](product.md) gets built, and why. Each item is a GitHub issue; the issue's state is the item's status, and its blockers are GitHub issue dependencies.

## Done: the first slice

A Customer on Telegram talks to the AI. The AI answers from one Knowledge document or escalates. The Ticket opens in a Discord thread, an Operator claims it and replies, and Business admins sign in to the console with Google to see Conversations, Tickets, and knowledge. It runs on one VPS with CI deploys and traces.

## 1. Finish the Ticket lifecycle

Without these, the Ticket states after In progress never happen in production.

- #87 Let Operators release, wait on the Customer, and resolve a Ticket
- #82 Resolve and close Tickets after N days without a reply
- #114 Link a new Ticket to the Customer's last Closed Ticket
- #70 Page the Conversation list in the console

## 2. Measure the AI

Every later AI change needs a way to show it helped. This comes before tools and knowledge on purpose.

- #97 Add the three simulated Businesses with knowledge and test scenarios
- #98 Run the test scenarios against the Agent run and report the outcomes

## 3. Tools, Approvals, and identity

The AI starts looking things up and proposing actions, within the risk rules of `product.md` Section 5.

- #99 Let a Business register HTTP tools the Agent run can call
- #100 Give each simulated Business a mock system API as tools
- #101 Ask an Operator to approve consequential actions
- #102 Verify a Customer's identity before tools that need it
- #103 Load tools from a Business's MCP server

## 4. Richer knowledge

One Knowledge document in the prompt is enough until the scenario report shows otherwise.

- #104 Import knowledge from website URLs, documents, and guided onboarding
- #105 Let a Business admin add custom Q&A entries
- #106 Warn about conflicting, outdated, or unclear knowledge
- #107 Retrieve the relevant knowledge instead of sending all of it

## 5. Queue and trust

- #108 Order the Queue by urgency
- #109 Remind Operators about Tickets left Open
- #110 Let an Operator assign a Ticket to another Operator
- #111 Let Business admins rate AI replies
- #112 Ask Customers to rate the support when a Conversation ends
- #113 Show metrics from Events in the console

## 6. Reliability and cost

Fixes the scenario runs and production pointed to, before more features build on them.

- #152 Discord outbox tests sometimes time out
- #133 Record what every Agent run attempt costs, in the run record and the wide event
- #126 Tell the AI when to answer and when to escalate a request it can answer
- #160 The AI replies "I'll check" without calling the tool
- #163 The Tagihin mock API returns invoices of another account
- #169 Cache the stable part of the Agent run prompt
- #107 stays deferred: knowledge is about a tenth of a run's cost. Its comment names when to open it again.

## 7. Knowledge gaps

The first "Later" item of `product.md` Section 4.

- #155 Record why the AI escalated, as an Escalation category
- #156 Suggest Q&A entries for questions that keep getting escalated

## Later, if time allows

A second Customer channel, as `product.md` Section 4 lists it. Skipped for now.
