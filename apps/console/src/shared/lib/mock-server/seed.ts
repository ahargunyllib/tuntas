import {
  conversationIdSchema,
  knowledgeDocumentIdSchema,
  knowledgeGapSuggestionIdSchema,
  knowledgeWarningIdSchema,
  mcpServerIdSchema,
  messageIdSchema,
  qaEntryIdSchema,
  toolIdSchema,
} from "@tuntas/contracts";
import type {
  AgentRunSource,
  Conversation,
  ConversationMessage,
  CustomerTexts,
  IdentityEndpoint,
  InternalNote,
  KnowledgeCheck,
  KnowledgeDocument,
  KnowledgeGaps,
  KnowledgeWarning,
  McpServer,
  McpTool,
  QaEntry,
  Ticket,
  Tool,
  Metrics,
  MetricsPeriodDays,
} from "@tuntas/contracts";

import { listSections } from "../list-sections.ts";

const seededAt = Date.now();

const GUIDE_ID = knowledgeDocumentIdSchema.parse(
  "kdoc_seedGuide00000000000000"
);

const GUIDE_TITLE = "Kopi Nusantara support guide";

const guideSections = (sections: string[]): AgentRunSource[] =>
  sections.map((section) => ({
    kind: "knowledge_document",
    knowledgeDocumentId: GUIDE_ID,
    title: GUIDE_TITLE,
    section,
  }));

const minutesAgo = (minutes: number) =>
  new Date(seededAt - minutes * 60_000).toISOString();

let lastMessageNumber = 0;

const nextMessageId = () => {
  lastMessageNumber += 1;

  return messageIdSchema.parse(
    `msg_seed${String(lastMessageNumber).padStart(17, "0")}`
  );
};

const fromCustomer = (minutes: number, body: string): ConversationMessage => ({
  messageId: nextMessageId(),
  author: "customer",
  body,
  sentAt: minutesAgo(minutes),
});

const fromAi = (
  minutes: number,
  body: string,
  sources: string[]
): ConversationMessage => ({
  messageId: nextMessageId(),
  author: "ai",
  body,
  sentAt: minutesAgo(minutes),
  agentRun: { decision: "reply", sources: guideSections(sources) },
  rating: null,
});

const escalationFromAi = (
  minutes: number,
  sources: string[]
): ConversationMessage => ({
  messageId: nextMessageId(),
  author: "ai",
  body: "I've passed this to our support team with everything you told me. Someone will reply here soon.",
  sentAt: minutesAgo(minutes),
  agentRun: { decision: "escalate", sources: guideSections(sources) },
  rating: null,
});

const fromOperator = (
  minutes: number,
  operatorName: string,
  body: string
): ConversationMessage => ({
  messageId: nextMessageId(),
  author: "operator",
  operatorName,
  body,
  sentAt: minutesAgo(minutes),
});

let lastInternalNoteNumber = 0;

const internalNote = (
  minutes: number,
  operatorName: string,
  body: string
): InternalNote => {
  lastInternalNoteNumber += 1;

  return {
    internalNoteId: `note_seed${String(lastInternalNoteNumber).padStart(16, "0")}`,
    operatorName,
    body,
    writtenAt: minutesAgo(minutes),
  };
};

const fromSystem = (minutes: number, body: string): ConversationMessage => ({
  messageId: nextMessageId(),
  author: "system",
  body,
  sentAt: minutesAgo(minutes),
});

const conversation = (
  summary: Pick<
    Conversation,
    "conversationId" | "customerName" | "outcome" | "ticketNumber"
  >,
  messages: ConversationMessage[]
): Conversation => ({
  ...summary,
  channel: "telegram",
  messageCount: messages.length,
  startedAt: messages.at(0)?.sentAt ?? minutesAgo(0),
  lastMessageAt: messages.at(-1)?.sentAt ?? minutesAgo(0),
  messages,
});

export const seedCustomerTexts = (): CustomerTexts => ({
  delayNotice:
    "Maaf, jawabannya butuh sedikit waktu lagi. Kami akan segera membalas di sini.",
  aiUnavailableHandover:
    "Pertanyaan Anda kami teruskan ke tim kami. Seseorang akan membalas di sini secepatnya.",
});

const ORDER_NUMBER_INPUT: Tool["inputSchema"] = {
  type: "object",
  properties: {
    orderNumber: { type: "string", description: "Like KN-20431" },
  },
  required: ["orderNumber"],
};

export const seedIdentityEndpoint = (): IdentityEndpoint | null => ({
  endpoint: "https://api.kopinusantara.example/tuntas/identity/redeem",
  credentialHeaderNames: ["Authorization"],
});

export const seedTools = (): Tool[] => [
  {
    toolId: toolIdSchema.parse("tool_seed00000000000000001"),
    name: "get_order_status",
    description:
      "Looks up an order's payment, shipping status, courier, and tracking number.",
    inputSchema: ORDER_NUMBER_INPUT,
    endpoint: "https://api.kopinusantara.example/tuntas/order-status",
    riskLevel: "read",
    requiresVerifiedIdentity: true,
    credentialHeaderNames: ["Authorization"],
    offeredTo: "verified_customers",
    createdAt: minutesAgo(60 * 24 * 3),
  },
  {
    toolId: toolIdSchema.parse("tool_seed00000000000000002"),
    name: "resend_invoice",
    description: "Sends the order's invoice again to the email on file.",
    inputSchema: ORDER_NUMBER_INPUT,
    endpoint: "https://api.kopinusantara.example/tuntas/resend-invoice",
    riskLevel: "safe_write",
    requiresVerifiedIdentity: true,
    credentialHeaderNames: ["Authorization"],
    offeredTo: "verified_customers",
    createdAt: minutesAgo(60 * 24 * 2),
  },
  {
    toolId: toolIdSchema.parse("tool_seed00000000000000003"),
    name: "refund_order",
    description:
      "Refunds a paid order to the Customer's original payment method.",
    inputSchema: {
      type: "object",
      properties: {
        orderNumber: { type: "string", description: "Like KN-20431" },
        reason: { type: "string", enum: ["damaged", "wrong_item", "late"] },
      },
      required: ["orderNumber", "reason"],
    },
    endpoint: "https://api.kopinusantara.example/tuntas/refund",
    riskLevel: "needs_approval",
    requiresVerifiedIdentity: true,
    credentialHeaderNames: ["Authorization", "X-Shop-Id"],
    offeredTo: "verified_customers",
    createdAt: minutesAgo(60 * 24),
  },
];

export const seedMcpTools = (): McpTool[] => [
  {
    toolId: toolIdSchema.parse("tool_seedmcp000000000000001"),
    name: "get_loyalty_points",
    description: "Returns the Customer's loyalty points and their expiry date.",
    inputSchema: {
      type: "object",
      properties: {
        memberNumber: { type: "string", description: "Like KN-M-1042" },
      },
      required: ["memberNumber"],
    },
    riskLevel: "read",
    requiresVerifiedIdentity: true,
    offeredTo: "verified_customers",
  },
  {
    toolId: toolIdSchema.parse("tool_seedmcp000000000000002"),
    name: "redeem_voucher",
    description: "Turns loyalty points into a voucher for the next order.",
    inputSchema: {
      type: "object",
      properties: {
        memberNumber: { type: "string" },
        points: { type: "integer" },
      },
      required: ["memberNumber", "points"],
    },
    riskLevel: null,
    requiresVerifiedIdentity: false,
    offeredTo: null,
  },
  {
    toolId: toolIdSchema.parse("tool_seedmcp000000000000003"),
    name: "update_member_profile",
    description: "Changes a member's name, phone, and delivery address.",
    inputSchema: null,
    riskLevel: null,
    requiresVerifiedIdentity: false,
    offeredTo: null,
  },
];

export const seedMcpServers = (): McpServer[] => [
  {
    mcpServerId: mcpServerIdSchema.parse("mcp_seed000000000000000001"),
    name: "Loyalty program",
    url: "https://loyalty.kopinusantara.example/mcp",
    credentialHeaderNames: ["Authorization"],
    syncedAt: minutesAgo(60 * 5),
    tools: seedMcpTools(),
  },
];

const GUIDE_BODY = `## Ordering

We sell whole beans and ground coffee in 250 g and 1 kg bags. Orders paid before 14:00 WIB ship the same working day.

Customers can change the grind or the delivery address until the order ships. After that, the order can't be changed.

## Shipping

We ship across Indonesia with JNE and SiCepat. Delivery takes 1 to 3 working days in Java and 3 to 7 working days elsewhere.

Shipping is free for orders over Rp300.000. Every order gets a tracking number by email once it ships.

## Returns and refunds

Unopened bags can be returned within 14 days of delivery for a full refund.

Opened bags can't be returned, unless the coffee arrived damaged or past its roast-by date.

Refunds go back to the original payment method within 5 working days. Refunds over Rp500.000 need approval from the support team.

## Payment

We accept bank transfer, QRIS, GoPay, OVO, and credit cards. An order is cancelled if it isn't paid within 24 hours.

## Subscriptions

Subscribers get a bag every 2 or 4 weeks with 10% off. They can pause, skip, or cancel before the next roast date shown in their account.`;

export const toMockKnowledgeDocument = (
  fields: Pick<
    KnowledgeDocument,
    "knowledgeDocumentId" | "title" | "body" | "origin" | "updatedAt"
  > &
    Partial<Pick<KnowledgeDocument, "sourceUrl" | "fileName">>
): KnowledgeDocument => ({
  sourceUrl: null,
  fileName: null,
  ...fields,
  characters: fields.body.length,
  sections: listSections(fields.body),
});

const WHOLESALE_ID = knowledgeDocumentIdSchema.parse(
  "kdoc_seedWholesale0000000000"
);

export const seedKnowledgeDocuments = (): KnowledgeDocument[] => [
  toMockKnowledgeDocument({
    knowledgeDocumentId: GUIDE_ID,
    title: GUIDE_TITLE,
    origin: "manual",
    updatedAt: minutesAgo(60 * 24 * 6),
    body: GUIDE_BODY,
  }),
  toMockKnowledgeDocument({
    knowledgeDocumentId: WHOLESALE_ID,
    title: "Wholesale and cafés",
    origin: "manual",
    updatedAt: minutesAgo(60 * 24 * 2),
    body: `## Wholesale orders

Cafés and offices can order 5 kg or more per month at wholesale prices. Wholesale orders are invoiced monthly and paid by bank transfer within 14 days.

## Samples

New wholesale customers get two free 250 g sample bags before their first order.`,
  }),
];

export const seedQaEntries = (): QaEntry[] => [
  {
    qaEntryId: qaEntryIdSchema.parse("qa_seedDecaf0000000000000000"),
    question: "Do you sell decaf coffee?",
    answer:
      "Yes. Our Aceh Gayo decaf comes in 250 g bags, whole beans or ground.",
    updatedAt: minutesAgo(60 * 30),
  },
];

export const seedKnowledgeCheck = (): KnowledgeCheck => ({
  status: "succeeded",
  finishedAt: minutesAgo(60 * 24 * 2 - 2),
});

export const seedKnowledgeWarnings = (): KnowledgeWarning[] => [
  {
    knowledgeWarningId: knowledgeWarningIdSchema.parse(
      "kwarn_seedPayment000000000000"
    ),
    kind: "conflict",
    sources: [
      {
        kind: "knowledge_document",
        knowledgeDocumentId: GUIDE_ID,
        title: GUIDE_TITLE,
      },
      {
        kind: "knowledge_document",
        knowledgeDocumentId: WHOLESALE_ID,
        title: "Wholesale and cafés",
      },
    ],
    passage:
      "An order is cancelled if it isn't paid within 24 hours. / Wholesale orders are invoiced monthly and paid by bank transfer within 14 days.",
    reason:
      "The guide cancels unpaid orders after 24 hours, but wholesale orders have 14 days to pay. Say whether the 24-hour rule applies to wholesale orders.",
    createdAt: minutesAgo(60 * 24 * 2 - 2),
  },
];

export const seedKnowledgeGaps = (): KnowledgeGaps => ({
  run: {
    status: "succeeded",
    startedAt: minutesAgo(60 * 3),
    finishedAt: minutesAgo(60 * 3 - 1),
  },
  suggestions: [
    {
      knowledgeGapSuggestionId: knowledgeGapSuggestionIdSchema.parse(
        "kgsug_seedGiftCard0000000000"
      ),
      question: "Can you add a handwritten card to a gift order?",
      customersWanted:
        "Customers sending coffee as a gift wanted a handwritten card with their message in the box.",
      suggestedAt: minutesAgo(60 * 3 - 1),
      tickets: [
        { ticketNumber: "TCK-0987", openedAt: minutesAgo(60 * 24 * 9) },
        { ticketNumber: "TCK-0995", openedAt: minutesAgo(60 * 24 * 4) },
        { ticketNumber: "TCK-1006", openedAt: minutesAgo(29) },
      ],
      operatorReplies: [
        {
          ticketNumber: "TCK-0987",
          body: "Yes, write the message in the order note and we'll handwrite the card for free.",
          sentAt: minutesAgo(60 * 24 * 9 - 30),
        },
        {
          ticketNumber: "TCK-0995",
          body: "We can. Put the card message in the order note at checkout.",
          sentAt: minutesAgo(60 * 24 * 4 - 30),
        },
      ],
    },
    {
      knowledgeGapSuggestionId: knowledgeGapSuggestionIdSchema.parse(
        "kgsug_seedAbroad000000000000"
      ),
      question: "Do you ship outside Indonesia?",
      customersWanted:
        "Customers in Malaysia and Singapore wanted to order and asked about the shipping cost.",
      suggestedAt: minutesAgo(60 * 3 - 1),
      tickets: [
        { ticketNumber: "TCK-0979", openedAt: minutesAgo(60 * 24 * 14) },
        { ticketNumber: "TCK-0991", openedAt: minutesAgo(60 * 24 * 6) },
      ],
      operatorReplies: [
        {
          ticketNumber: "TCK-0979",
          body: "Sorry, we only ship within Indonesia for now.",
          sentAt: minutesAgo(60 * 24 * 14 - 45),
        },
      ],
    },
  ],
});

export const seedConversations = (): Conversation[] => [
  conversation(
    {
      conversationId: conversationIdSchema.parse("cnv_Hq2mR9xKp4LtV1nZ3aBcD"),
      customerName: "Hendra Gunawan",
      outcome: null,
      ticketNumber: null,
    },
    [
      fromCustomer(9, "Hi, can I pay with QRIS?"),
      fromAi(
        8,
        "Yes, QRIS works. You can also pay by bank transfer, GoPay, OVO, or credit card. Please pay within 24 hours, or the order is cancelled.",
        ["Payment"]
      ),
      fromCustomer(2, "Great. And is shipping free to Bandung?"),
    ]
  ),
  conversation(
    {
      conversationId: conversationIdSchema.parse("cnv_Ws8eT3uYb6NcQ0jLm5fGh"),
      customerName: "Dimas Pratama",
      outcome: "escalated",
      ticketNumber: "TCK-1004",
    },
    [
      fromCustomer(
        48,
        "My Toraja beans arrived yesterday and taste stale. The bag says roasted 4 months ago."
      ),
      fromCustomer(47, "I already opened it. Can I get a refund?"),
      escalationFromAi(46, ["Returns and refunds"]),
    ]
  ),
  conversation(
    {
      conversationId: conversationIdSchema.parse("cnv_Ap4sD7fGh2JkL9zXc1VbN"),
      customerName: "Rina Wijaya",
      outcome: "ai_answered",
      ticketNumber: null,
    },
    [
      fromCustomer(
        95,
        "I ordered on Monday and I'm in Makassar. When will it arrive?"
      ),
      fromAi(
        94,
        "Orders outside Java take 3 to 7 working days. You'll get a tracking number by email once your order ships.",
        ["Shipping"]
      ),
      fromCustomer(80, "Got the email, thanks."),
      fromAi(79, "Glad it arrived. Enjoy your coffee.", []),
    ]
  ),
  conversation(
    {
      conversationId: conversationIdSchema.parse("cnv_Ty6uI1oPq3RsE8wAz0XcV"),
      customerName: "Ayu Kartika",
      outcome: "escalated",
      ticketNumber: "TCK-1003",
    },
    [
      fromCustomer(
        190,
        "The 1 kg bag arrived torn and half the beans spilled in the box."
      ),
      escalationFromAi(188, ["Returns and refunds", "Shipping"]),
      fromOperator(
        150,
        "Fajar",
        "Hi Ayu, I'm sorry about that. Could you send a photo of the bag and the box?"
      ),
      fromCustomer(140, "Sent the photos just now."),
    ]
  ),
  conversation(
    {
      conversationId: conversationIdSchema.parse("cnv_Lm0nB5vCx7ZaS2dFg4HjK"),
      customerName: "Putri Maharani",
      outcome: "escalated",
      ticketNumber: "TCK-1005",
    },
    [
      fromCustomer(
        125,
        "Our café ordered 12 bags of Gayo by mistake instead of Kintamani. They're unopened. Can we return all of them?"
      ),
      fromSystem(
        124,
        "Our reply is taking a little longer than usual. We'll answer here shortly."
      ),
      escalationFromAi(118, ["Returns and refunds"]),
    ]
  ),
  conversation(
    {
      conversationId: conversationIdSchema.parse("cnv_Qe9rT2yUi5OpA7sDf1GhJ"),
      customerName: "Bayu Nugroho",
      outcome: "escalated",
      ticketNumber: "TCK-1006",
    },
    [
      fromCustomer(
        30,
        "I want to send coffee as a gift to my parents. Can you add a handwritten card?"
      ),
      escalationFromAi(29, ["Ordering"]),
    ]
  ),
  conversation(
    {
      conversationId: conversationIdSchema.parse("cnv_Zx3cV6bNm8QwE1rTy4UiO"),
      customerName: "Sari Lestari",
      outcome: "ai_answered",
      ticketNumber: null,
    },
    [
      fromCustomer(
        60 * 5,
        "I'm traveling next month. Can I pause my subscription?"
      ),
      fromAi(
        60 * 5 - 1,
        "Yes. You can pause or skip a delivery in your account before the next roast date shown there. Your 10% discount stays when you resume.",
        ["Subscriptions"]
      ),
    ]
  ),
  conversation(
    {
      conversationId: conversationIdSchema.parse("cnv_Gh5jK8lZx1CvB4nMq7WeR"),
      customerName: "Budi Santoso",
      outcome: "ai_answered",
      ticketNumber: null,
    },
    [
      fromCustomer(
        60 * 22,
        "I just ordered whole beans but I need them ground for a French press."
      ),
      fromAi(
        60 * 22 - 1,
        "You can change the grind until the order ships. Orders paid before 14:00 WIB ship the same working day, so tell us the order number and we'll note it.",
        ["Ordering"]
      ),
      fromCustomer(60 * 22 - 3, "Order KN-20431. Coarse grind please."),
      fromAi(
        60 * 22 - 4,
        "Noted: coarse grind for KN-20431. It will be ground before it ships.",
        ["Ordering"]
      ),
    ]
  ),
  conversation(
    {
      conversationId: conversationIdSchema.parse("cnv_Uy7tR4eWq1PoI9uLk2JhG"),
      customerName: "Andi Saputra",
      outcome: "abandoned",
      ticketNumber: null,
    },
    [
      fromCustomer(60 * 30, "Do you have decaf?"),
      fromAi(
        60 * 30 - 1,
        "Our guide doesn't list a decaf coffee. Would you like me to ask the team whether one is coming?",
        []
      ),
    ]
  ),
  conversation(
    {
      conversationId: conversationIdSchema.parse("cnv_Nb2vC5xZl8KjH1gFd4SaP"),
      customerName: "Maya Sari",
      outcome: "escalated",
      ticketNumber: "TCK-1001",
    },
    [
      fromCustomer(
        60 * 52,
        "I was charged twice for order KN-20377. Please refund one."
      ),
      escalationFromAi(60 * 52 - 1, ["Payment", "Returns and refunds"]),
      fromOperator(
        60 * 50,
        "Fajar",
        "Hi Maya, I found the second charge and refunded it. It reaches your card within 5 working days."
      ),
      fromCustomer(60 * 49, "Thank you!"),
    ]
  ),
  conversation(
    {
      conversationId: conversationIdSchema.parse("cnv_Mk6jH9gFd2SaP5oIu8YtR"),
      customerName: "Joko Susilo",
      outcome: "escalated",
      ticketNumber: "TCK-1002",
    },
    [
      fromCustomer(
        60 * 28,
        "Tracking says delivered but I never got my package."
      ),
      escalationFromAi(60 * 28 - 1, ["Shipping"]),
      fromOperator(
        60 * 26,
        "Nadia",
        "Hi Joko, I've opened a claim with JNE. Could you check with your neighbors or building security in the meantime?"
      ),
    ]
  ),
];

export const seedTickets = (): Ticket[] => [
  {
    ticketNumber: "TCK-1001",
    status: "resolved",
    urgency: "normal",
    ownerName: "Fajar",
    customerName: "Maya Sari",
    openedAt: minutesAgo(60 * 52 - 1),
    queuedAt: minutesAgo(60 * 52 - 1),
    conversationId: conversationIdSchema.parse("cnv_Nb2vC5xZl8KjH1gFd4SaP"),
    previousTicketNumber: null,
    escalationCategory: "needs_action",
    approvalPending: false,
    internalNotes: [],
    handoffSummary: {
      urgencyReason:
        "The customer was charged twice, but the order itself is fine.",
      customerWants: "A refund for a duplicate charge on order KN-20377.",
      aiChecked: [
        {
          finding:
            "Card payments are accepted, and refunds go back to the original payment method.",
          source: "Payment",
        },
      ],
      escalationReason:
        "The AI can't see payments, so it can't confirm the duplicate charge.",
      suggestedNextSteps: [
        "Confirm the second charge in the payment dashboard.",
        "Refund it and tell the customer when it arrives.",
      ],
      toolCalls: [],
    },
  },
  {
    ticketNumber: "TCK-1002",
    status: "waiting_on_customer",
    urgency: "high",
    ownerName: "Nadia",
    customerName: "Joko Susilo",
    openedAt: minutesAgo(60 * 28 - 1),
    queuedAt: minutesAgo(60 * 28 - 1),
    conversationId: conversationIdSchema.parse("cnv_Mk6jH9gFd2SaP5oIu8YtR"),
    previousTicketNumber: null,
    escalationCategory: "needs_action",
    approvalPending: false,
    internalNotes: [
      internalNote(
        60 * 27,
        "Fajar",
        "JNE claims usually take 3 working days. Offer a replacement if the claim stalls."
      ),
    ],
    handoffSummary: {
      urgencyReason: "The customer paid for a package that never arrived.",
      customerWants:
        "Their package, which tracking shows as delivered but never arrived.",
      aiChecked: [
        {
          finding:
            "Orders ship with JNE or SiCepat and have a tracking number.",
          source: "Shipping",
        },
      ],
      escalationReason:
        "A lost package needs a claim with the courier, which only the team can open.",
      suggestedNextSteps: [
        "Open a claim with the courier.",
        "Ask the customer to check with neighbors or building security.",
      ],
      toolCalls: [],
    },
  },
  {
    ticketNumber: "TCK-1003",
    status: "in_progress",
    urgency: "normal",
    ownerName: "Fajar",
    customerName: "Ayu Kartika",
    openedAt: minutesAgo(188),
    queuedAt: minutesAgo(188),
    conversationId: conversationIdSchema.parse("cnv_Ty6uI1oPq3RsE8wAz0XcV"),
    previousTicketNumber: null,
    escalationCategory: "needs_action",
    approvalPending: false,
    internalNotes: [
      internalNote(
        170,
        "Nadia",
        "This is the second torn 1 kg bag this week. Worth checking the packing tape."
      ),
      internalNote(150, "Fajar", "Noted. I'll offer a replacement first."),
    ],
    handoffSummary: {
      urgencyReason:
        "The customer wants a fix, but nothing about it is time-sensitive.",
      customerWants:
        "A replacement or refund for a 1 kg bag that arrived torn, with beans spilled.",
      aiChecked: [
        {
          finding:
            "Opened bags can be returned when the coffee arrived damaged.",
          source: "Returns and refunds",
        },
        {
          finding: "Damage in transit is a courier matter for JNE or SiCepat.",
          source: "Shipping",
        },
      ],
      escalationReason:
        "Damaged deliveries need photos and a decision between a replacement and a refund.",
      suggestedNextSteps: [
        "Ask for photos of the bag and the box.",
        "Offer a replacement bag or a full refund.",
      ],
      toolCalls: [],
    },
  },
  {
    ticketNumber: "TCK-1004",
    status: "open",
    urgency: "high",
    ownerName: null,
    customerName: "Dimas Pratama",
    openedAt: minutesAgo(46),
    queuedAt: minutesAgo(46),
    conversationId: conversationIdSchema.parse("cnv_Ws8eT3uYb6NcQ0jLm5fGh"),
    previousTicketNumber: null,
    escalationCategory: "needs_action",
    approvalPending: false,
    internalNotes: [],
    handoffSummary: {
      urgencyReason:
        "The customer says the café opens tomorrow and they have no beans left.",
      customerWants:
        "A refund for an opened bag of Toraja beans that tastes stale.",
      aiChecked: [
        {
          finding:
            "Opened bags can't be returned, unless the coffee arrived past its roast-by date.",
          source: "Returns and refunds",
        },
      ],
      escalationReason:
        "The customer says the bag was roasted 4 months ago. Only the team can check the roast date for this batch.",
      suggestedNextSteps: [
        "Check the roast date of the batch shipped with this order.",
        "If it was past its roast-by date, offer a refund or a fresh bag.",
      ],
      toolCalls: [
        {
          tool: "get_order_status",
          input: { orderNumber: "KN-20412" },
          outcome: "succeeded",
          result:
            '{"status":"delivered","deliveredAt":"2026-12-07","items":[{"name":"Toraja Sapan 250 g","batch":"TRJ-0826"}]}',
        },
        {
          tool: "get_batch_roast_date",
          input: { batch: "TRJ-0826" },
          outcome: "failed",
          result: "HTTP 503: the roastery system didn't answer",
        },
      ],
    },
  },
  {
    ticketNumber: "TCK-1005",
    status: "open",
    urgency: "normal",
    ownerName: null,
    customerName: "Putri Maharani",
    openedAt: minutesAgo(118),
    queuedAt: minutesAgo(118),
    conversationId: conversationIdSchema.parse("cnv_Lm0nB5vCx7ZaS2dFg4HjK"),
    previousTicketNumber: null,
    escalationCategory: "needs_action",
    approvalPending: true,
    internalNotes: [],
    handoffSummary: {
      urgencyReason: "A return of unopened bags can wait a few days.",
      customerWants:
        "To return 12 unopened bags of Gayo ordered by mistake for their café.",
      aiChecked: [
        {
          finding: "Unopened bags can be returned within 14 days of delivery.",
          source: "Returns and refunds",
        },
        {
          finding:
            "Refunds over Rp500.000 need approval from the support team.",
          source: "Returns and refunds",
        },
      ],
      escalationReason:
        "The refund is over Rp500.000, so the team has to approve it.",
      suggestedNextSteps: [
        "Confirm the delivery date is within 14 days.",
        "Approve the refund, or offer to exchange the bags for Kintamani.",
      ],
      toolCalls: [],
    },
  },
  {
    ticketNumber: "TCK-1006",
    status: "open",
    urgency: "low",
    ownerName: null,
    customerName: "Bayu Nugroho",
    openedAt: minutesAgo(29),
    queuedAt: minutesAgo(29),
    conversationId: conversationIdSchema.parse("cnv_Qe9rT2yUi5OpA7sDf1GhJ"),
    previousTicketNumber: null,
    escalationCategory: "missing_knowledge",
    approvalPending: false,
    internalNotes: [],
    handoffSummary: {
      urgencyReason: "A note on a gift order that has not shipped yet.",
      customerWants: "A handwritten card added to a gift order.",
      aiChecked: [
        {
          finding: "The guide covers bag sizes and grinds, but not gift cards.",
          source: "Ordering",
        },
      ],
      escalationReason:
        "The guide doesn't say whether we add handwritten cards.",
      suggestedNextSteps: [
        "Tell the customer whether a card is possible.",
        "If it is, ask for the message and the order number.",
      ],
      toolCalls: [],
    },
  },
];

const DAY_MS = 24 * 60 * 60 * 1000;

export const seedMetrics = (days: MetricsPeriodDays, now: Date): Metrics => {
  const scaled = (perWeek: number) => Math.round((perWeek * days) / 7);
  const aiAnswered = scaled(84);
  const escalated = scaled(16);
  const answered = scaled(41);

  return {
    period: {
      from: new Date(now.getTime() - days * DAY_MS).toISOString(),
      to: now.toISOString(),
    },
    conversations: {
      aiAnswered,
      escalated,
      abandoned: scaled(9),
      aiAnsweredShare: aiAnswered / (aiAnswered + escalated),
    },
    tickets: {
      opened: escalated,
      reopened: scaled(2),
      medianMinutesToClaim: 12.5,
    },
    approvals: { approved: scaled(5), rejected: scaled(1) },
    customerRatings: {
      asked: aiAnswered + escalated,
      answered,
      responseRate: answered / (aiAnswered + escalated),
      averageScore: 4.3,
    },
    aiReplyRatings: { good: scaled(6), bad: scaled(2) },
  };
};
