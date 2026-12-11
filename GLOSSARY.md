# Tuntas

Customer support for a business: an AI answers its customers, and operators take over what the AI can't safely finish. How the product behaves is in [`docs/product.md`](docs/product.md).

## People

**Business**: A company that uses Tuntas to support its **Customers**. Every record belongs to one Business. _Avoid_: Tenant, merchant, workspace

**Customer**: A person who writes to a **Business** through a **Customer channel**. _Avoid_: User, end user, client

**Verified Customer**: A **Customer** whose Channel account is linked to the **Business**'s own customer record, so **Tools** that read or change their own data run for them. They carry the Business's **Customer reference**. _Avoid_: Authenticated user, logged-in customer

**Customer reference**: The **Business**'s own ID for a **Verified Customer**, such as a customer number. **Tools** receive it in a header, never from what the Customer typed. _Avoid_: Customer ID (that is Tuntas's own ID)

**Account linking**: Verifying a **Customer** by a one-time link from the **Business**'s site, such as a Telegram deep link. The Business issues the token, and Tuntas redeems it at the Business's identity endpoint. _Avoid_: Login, sign-in

**Operator**: A person on a **Business**'s support team who handles **Tickets** through an **Operator channel**. An Operator is registered the first time they **Claim** a Ticket, write an **Internal note**, change a Ticket's urgency, or is **Assigned** a Ticket. _Avoid_: Agent, support agent, staff

**Business admin**: A person who manages a **Business**'s knowledge, configuration, and metrics in the console. _Avoid_: Admin user

## Channels

**Channel**: A messaging platform Tuntas connects to, such as Telegram or Discord. A **Customer channel** is where **Customers** write; an **Operator channel** is where **Operators** work. _Avoid_: Platform, integration

**Channel adapter**: The bot process that connects one **Channel** to the server through the contract. _Avoid_: Connector, integration

**Channel connection**: One **Business** on one **Channel**, served by one **Channel adapter**.

**Outbox command**: An instruction for a **Channel adapter**, such as sending a **Message**, stored before it is sent. _Avoid_: Job, queue item

## Conversations and tickets

**Conversation**: One stretch of **Messages** between a **Customer** and a **Business** on one **Customer channel**. It closes after the Business's idle time, or, once it has a **Ticket**, when that Ticket is Closed. The Customer's next Message starts a new one. A Customer has at most one open Conversation per Channel. _Avoid_: Chat, session, thread

**Message**: One piece of text in a **Conversation**, written by the **Customer**, the AI, an **Operator**, or the system.

**Outcome**: How a **Conversation** ended: answered by the AI, escalated, or abandoned. A Conversation with a **Ticket** is escalated. One that closes after the idle time without a Ticket is answered by the AI when the AI answered the Customer's last Message, and abandoned otherwise. _Avoid_: Result, resolution

**Customer rating**: A **Customer**'s score from 1 to 5 for how helpful the support was in one closed **Conversation**. The **Customer channel** asks once when a Conversation closes, unless its **Outcome** is abandoned. Only the first answer counts, even one that arrives after a new Conversation started. It is stored as an **Event**. _Avoid_: CSAT, feedback, review

**Ticket**: The record of a **Conversation** that needs an **Operator**, for an **Escalation** or an **Approval**. People see it by its **Ticket number**. _Avoid_: Case, issue

**Ticket number**: A Ticket's number for people, counted per **Business** and shown as `TCK-1001`. It is not the Ticket's ID.

**Escalation**: The AI handing a **Conversation** to the **Operators** by opening a **Ticket** with a **Handoff summary**. _Avoid_: Transfer

**Escalation category**: Why the AI escalated: missing knowledge, an action only the team can take, a request for a person, a suspicious request, or AI unavailable. The AI chooses the first four; the platform sets AI unavailable when every attempt of an **Agent run** failed. It is stored on the **Ticket**. _Avoid_: Escalation reason (the free text in the **Handoff summary**), escalation type

**Approval**: A **Ticket** that asks its **Owner** to approve or reject one call to a needs-approval **Tool** that the AI proposed. Approving makes the call once; rejecting never makes it. _Avoid_: Approval request, sign-off

**Handoff summary**: What an **Operator** reads before taking over a **Ticket**: what the **Customer** wants, what the AI checked, the **Tool calls** it made, why it escalated, why it chose the Ticket's urgency, and suggested next steps. _Avoid_: Transcript

**Queue**: The **Tickets** that need a person: Open and In progress, ordered by urgency, then oldest first. The AI suggests the urgency, and any **Operator** can change it. _Avoid_: Inbox

**Unclaimed reminder**: A post in the **Operator channel** about a **Ticket** left Open without an **Owner** longer than its **Business** allows, 30 minutes by default. It is sent once each time the Ticket enters the **Queue**, so a **Released** Ticket gets another. _Avoid_: Alert, escalation

**Claim**: An **Operator** taking an Open **Ticket**, which makes them its **Owner**. _Avoid_: Assign (an Operator assigns a Ticket to someone else)

**Assign**: An **Operator** making another Operator the **Owner** of a **Ticket**. Any Operator assigns an Open Ticket; only the Owner assigns an In progress one. _Avoid_: Transfer, reassign

**Owner**: The one **Operator** who replies to the **Customer** on a **Ticket**. _Avoid_: Assignee

**Release**: The **Owner** giving an In progress **Ticket** back to the **Queue**. It becomes Open, with no Owner, for any **Operator** to **Claim**. _Avoid_: Unassign, drop

**Internal note**: A message an **Operator** other than the **Owner** writes in a **Ticket**'s thread. It is stored with the Ticket, never sent to the **Customer**, and kept out of every **Agent run**'s prompt. It is not a **Message**, because it isn't part of the **Conversation**. _Avoid_: Comment, private message

## AI

**Agent run**: One AI turn for one **Conversation**. It answers every new Customer **Message** at once and ends in a decision to reply or escalate. A Conversation that has a **Ticket** gets no more Agent runs. _Avoid_: Job, task, completion

**Customer texts**: The two texts an **Agent run** sends word for word instead of the AI's own reply: the delay notice, when a run fails and will try again, and the handover text, when the AI stays unavailable and a **Ticket** opens. Each **Business** sets its own.

**AI reply rating**: A **Business admin**'s verdict on one AI **Message**, good or bad, with an optional correction that can become a **Q&A entry**. Rating the Message again replaces it. _Avoid_: Feedback, review

**Knowledge document**: A document the AI answers from, such as a **Business**'s policies. A Business has many; together they count toward its **Knowledge limit**. _Avoid_: Article, FAQ

**Q&A entry**: A short question and the answer the AI should give to it, which a **Business admin** writes. The AI answers from it like a **Knowledge document**. _Avoid_: FAQ, snippet

**Knowledge limit**: The most text a **Business**'s knowledge may hold, 100,000 characters, so every **Agent run** can still read all of it.

**Knowledge check**: An AI review of all of a **Business**'s knowledge, run about a minute after it changes, that finds **Knowledge warnings**. _Avoid_: Audit, lint

**Knowledge warning**: A problem a **Knowledge check** found: knowledge that conflicts, looks outdated, or is unclear, with the **Knowledge documents** and **Q&A entries** it concerns. A **Business admin** can dismiss it until one of those changes. _Avoid_: Issue, alert

**Knowledge-gap suggestion**: A question that keeps coming back in **Tickets** escalated for missing knowledge, grouped by the AI when a **Business admin** asks. It shows the Tickets and how **Operators** answered them. The admin turns it into a **Q&A entry** or dismisses it until a new Ticket joins it. _Avoid_: FAQ suggestion, insight

**Source**: A **Knowledge document**, and the section in it, or a **Q&A entry** that an **Agent run** answered from. The model names it by the label the prompt gave it, and the server checks it. _Avoid_: Citation, reference

**Tool**: An HTTP endpoint a **Business** registers, or a tool from its **MCP server**, so the AI can read or change live data in the Business's own systems, such as an order's status. It has a name, a description, an input schema, credentials, and a **Risk level**. _Avoid_: Integration, action, function

**MCP server**: A **Business**'s own server that lists **Tools** over the Model Context Protocol. Tuntas stores a snapshot of its tools, refreshed by a Business admin; a tool from it isn't offered to the AI until it has a **Risk level**.

**Risk level**: What a **Tool** may do without a person: read, safe write (a low-risk, reversible write on the **Customer**'s own data), or needs approval. The AI calls read and safe-write Tools on its own; calling a needs-approval Tool only proposes the call, which opens an **Approval**.

**Tool call**: One request an **Agent run** makes to a **Tool**, with its input, outcome, and result. The **Handoff summary** lists the Tool calls of the run that escalated.

**Event**: An append-only record of something that happened, such as `ticket.opened` or `ticket.claimed`. Metrics, shown to a **Business admin** in the console for the last 7, 30, or 90 days (days in WIB), are computed from Events only. _Avoid_: Log, wide event

## Simulation

**Simulated Business**: A fictional **Business** that checks Tuntas works for any industry: Rumah Rapi (an online store), Tagihin (a SaaS product), and Klinik Sehat Sentosa (a clinic). They differ only in data, never in code. _Avoid_: Demo business, test tenant

**Mock API**: The fake system of a **Simulated Business**, with fixed data, that it registers as **Tools** through the same contract as a real Business. _Avoid_: Fake backend, stub

**Test scenario**: A **Customer**'s **Messages** to a **Simulated Business**, with the decision the AI should make: reply, stating given facts and not others, or escalate. _Avoid_: Test case, eval case
