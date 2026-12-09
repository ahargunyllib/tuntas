import type {
  ApprovalDecision,
  OperatorMove,
  OutboxCommand,
  TicketUrgency,
} from "@tuntas/contracts";
import { ButtonStyle, ComponentType, escapeMarkdown } from "discord.js";
import type {
  APIActionRowComponent,
  APIButtonComponent,
  APIEmbed,
  APIStringSelectComponent,
  APIUserSelectComponent,
} from "discord.js";
import { z } from "zod";

type OpenTicket = Extract<OutboxCommand, { kind: "open_ticket" }>;

type PostToTicket = Extract<OutboxCommand, { kind: "post_to_ticket" }>;

type UpdateTicket = Extract<OutboxCommand, { kind: "update_ticket" }>;

type RemindUnclaimedTicket = Extract<
  OutboxCommand,
  { kind: "remind_unclaimed_ticket" }
>;

type ChangeTicketUrgency = Extract<
  OutboxCommand,
  { kind: "change_ticket_urgency" }
>;

type TicketStatus = UpdateTicket["status"];

type ToolCall = OpenTicket["summary"]["toolCalls"][number];

type ProposedAction = NonNullable<OpenTicket["proposedAction"]>;

type CardRow = APIActionRowComponent<
  APIButtonComponent | APIStringSelectComponent | APIUserSelectComponent
>;

export interface CardContent {
  content: string;
  components: CardRow[];
}

export interface TicketCard {
  threadName: string;
  message: CardContent & { embeds: APIEmbed[] };
}

export interface ThreadPost {
  embeds: APIEmbed[];
}

export interface QueuePost {
  content: string;
}

export const CLAIM_BUTTON_ID = "ticket:claim";

const OPERATOR_MOVES = {
  release: "release",
  wait_on_customer: "wait_on_customer",
  resolve: "resolve",
} as const satisfies { [Move in OperatorMove]: Move };

const MOVE_BUTTON_PREFIX = "ticket:move:";

export const moveButtonId = (move: OperatorMove) =>
  `${MOVE_BUTTON_PREFIX}${move}`;

export const moveOfButton = z
  .string()
  .startsWith(MOVE_BUTTON_PREFIX)
  .transform((customId) => customId.slice(MOVE_BUTTON_PREFIX.length))
  .pipe(z.enum(OPERATOR_MOVES));

const APPROVAL_DECISIONS = {
  approve: "approve",
  reject: "reject",
} as const satisfies { [Decision in ApprovalDecision]: Decision };

const APPROVAL_BUTTON_PREFIX = "ticket:approval:";

export const approvalButtonId = (decision: ApprovalDecision) =>
  `${APPROVAL_BUTTON_PREFIX}${decision}`;

export const decisionOfButton = z
  .string()
  .startsWith(APPROVAL_BUTTON_PREFIX)
  .transform((customId) => customId.slice(APPROVAL_BUTTON_PREFIX.length))
  .pipe(z.enum(APPROVAL_DECISIONS));

export const URGENCY_SELECT_ID = "ticket:urgency";

export const ASSIGN_SELECT_ID = "ticket:assign";

const TICKET_URGENCIES = {
  low: "low",
  normal: "normal",
  high: "high",
} as const satisfies { [Urgency in TicketUrgency]: Urgency };

export const urgencyOfSelect = z
  .tuple([z.enum(TICKET_URGENCIES)])
  .transform(([urgency]) => urgency);

const MESSAGE_CONTENT_LIMIT = 2000;
const THREAD_NAME_LIMIT = 100;
const EMBED_TITLE_LIMIT = 256;
const SUMMARY_DESCRIPTION_LIMIT = 1500;
const TOOL_CALLS_FIELD_LIMIT = 800;
const URGENCY_REASON_LIMIT = 200;
const TOOL_CALL_RESULT_LIMIT = 150;
const EMBED_FIELD_LIMIT = 1024;
const EMBED_AUTHOR_LIMIT = 256;
const EMBED_DESCRIPTION_LIMIT = 4096;
const EMPTY_FIELD = "—";
const URGENCY_FIELD = "Urgency";
const URGENCY_REASON_FIELD = "Why this urgency";

export const STATUS_LABELS: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  waiting_on_customer: "Waiting on customer",
  resolved: "Resolved",
  closed: "Closed",
};

export const URGENCY_LABELS: Record<TicketUrgency, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
};

const URGENCY_COLORS: Record<TicketUrgency, number> = {
  low: 0x57_f2_87,
  normal: 0xfe_e7_5c,
  high: 0xed_42_45,
};

const AUTHOR_COLORS: Record<PostToTicket["author"], number> = {
  customer: 0x58_65_f2,
  system: 0x99_aa_b5,
};

const AUTHOR_LABELS: Record<PostToTicket["author"], string> = {
  customer: "Customer",
  system: "System",
};

const truncate = (text: string, limit: number) =>
  text.length <= limit ? text : `${text.slice(0, limit - 1)}…`;

const TOOL_CALL_OUTCOME_LABELS: Record<ToolCall["outcome"], string> = {
  succeeded: "Succeeded",
  failed: "Failed",
};

const inputText = (input: ToolCall["input"]) =>
  Object.entries(input)
    .map(([name, value]) => `${name}: ${JSON.stringify(value)}`)
    .join(", ");

const renderProposedAction = ({ tool, input }: ProposedAction) =>
  `\`${tool}\` (${escapeMarkdown(inputText(input))})\nNot called yet. The owner approves or rejects it.`;

const renderToolCall = ({ tool, input, outcome, result }: ToolCall) => {
  const resultText = truncate(
    result.replaceAll(/\s+/gu, " "),
    TOOL_CALL_RESULT_LIMIT
  );

  return `• \`${tool}\` (${escapeMarkdown(inputText(input))}) · ${TOOL_CALL_OUTCOME_LABELS[outcome]}\n  ${escapeMarkdown(resultText)}`;
};

const fieldValue = (text: string) =>
  text.trim() === "" ? EMPTY_FIELD : truncate(text, EMBED_FIELD_LIMIT);

const claimRow: APIActionRowComponent<APIButtonComponent> = {
  type: ComponentType.ActionRow,
  components: [
    {
      type: ComponentType.Button,
      custom_id: CLAIM_BUTTON_ID,
      style: ButtonStyle.Success,
      label: "Claim",
    },
  ],
};

const MOVE_BUTTONS: {
  move: OperatorMove;
  label: string;
  style: ButtonStyle.Primary | ButtonStyle.Secondary | ButtonStyle.Success;
}[] = [
  { move: "release", label: "Release", style: ButtonStyle.Secondary },
  {
    move: "wait_on_customer",
    label: "Wait on customer",
    style: ButtonStyle.Primary,
  },
  { move: "resolve", label: "Resolve", style: ButtonStyle.Success },
];

const moveRow: APIActionRowComponent<APIButtonComponent> = {
  type: ComponentType.ActionRow,
  components: MOVE_BUTTONS.map(({ move, label, style }) => ({
    type: ComponentType.Button,
    custom_id: moveButtonId(move),
    style,
    label,
  })),
};

const approvalRow: APIActionRowComponent<APIButtonComponent> = {
  type: ComponentType.ActionRow,
  components: [
    {
      type: ComponentType.Button,
      custom_id: approvalButtonId("approve"),
      style: ButtonStyle.Success,
      label: "Approve",
    },
    {
      type: ComponentType.Button,
      custom_id: approvalButtonId("reject"),
      style: ButtonStyle.Danger,
      label: "Reject",
    },
  ],
};

const urgencyRow: CardRow = {
  type: ComponentType.ActionRow,
  components: [
    {
      type: ComponentType.StringSelect,
      custom_id: URGENCY_SELECT_ID,
      placeholder: "Change urgency",
      options: Object.values(TICKET_URGENCIES).map((urgency) => ({
        label: URGENCY_LABELS[urgency],
        value: urgency,
      })),
    },
  ],
};

const assignRow: CardRow = {
  type: ComponentType.ActionRow,
  components: [
    {
      type: ComponentType.UserSelect,
      custom_id: ASSIGN_SELECT_ID,
      placeholder: "Assign to…",
    },
  ],
};

interface CardState {
  ticketNumber: string;
  status: TicketStatus;
  ownerName: string | null;
  approvalPending: boolean;
}

const cardComponents = ({
  status,
  ownerName,
  approvalPending,
}: CardState): CardRow[] => {
  if (status === "open" && ownerName === null) {
    return [claimRow, urgencyRow, assignRow];
  }

  if (status !== "in_progress") {
    return [];
  }

  return approvalPending
    ? [approvalRow, moveRow, urgencyRow, assignRow]
    : [moveRow, urgencyRow, assignRow];
};

const renderCardContent = (card: CardState): CardContent => {
  const owner =
    card.ownerName === null ? "Unclaimed" : `Owner: ${card.ownerName}`;

  const approval = card.approvalPending ? " · Needs approval" : "";

  return {
    content: truncate(
      `**${card.ticketNumber}** · ${STATUS_LABELS[card.status]} · ${owner}${approval}`,
      MESSAGE_CONTENT_LIMIT
    ),
    components: cardComponents(card),
  };
};

export const renderTicketCard = (command: OpenTicket): TicketCard => {
  const { summary } = command;

  const checked = summary.aiChecked
    .map(({ finding, source }) => `• ${finding} (${source})`)
    .join("\n");

  const toolCalls = summary.toolCalls.map(renderToolCall).join("\n");

  const nextSteps = summary.suggestedNextSteps
    .map((step, index) => `${index + 1}. ${step}`)
    .join("\n");

  return {
    threadName: truncate(
      `${command.ticketNumber} · ${command.customerName}`,
      THREAD_NAME_LIMIT
    ),
    message: {
      ...renderCardContent({
        ticketNumber: command.ticketNumber,
        status: "open",
        ownerName: null,
        approvalPending: command.proposedAction !== null,
      }),
      embeds: [
        {
          title: truncate(
            `${command.ticketNumber} · ${command.customerName}`,
            EMBED_TITLE_LIMIT
          ),
          description: truncate(
            summary.customerWants.trim() === ""
              ? EMPTY_FIELD
              : summary.customerWants,
            SUMMARY_DESCRIPTION_LIMIT
          ),
          color: URGENCY_COLORS[command.urgency],
          fields: [
            {
              name: URGENCY_FIELD,
              value: URGENCY_LABELS[command.urgency],
              inline: true,
            },
            ...(command.previousTicketNumber === null
              ? []
              : [
                  {
                    name: "Previous ticket",
                    value: command.previousTicketNumber,
                    inline: true,
                  },
                ]),
            ...(summary.urgencyReason.trim() === ""
              ? []
              : [
                  {
                    name: URGENCY_REASON_FIELD,
                    value: truncate(
                      summary.urgencyReason,
                      URGENCY_REASON_LIMIT
                    ),
                  },
                ]),
            ...(command.proposedAction === null
              ? []
              : [
                  {
                    name: "Proposed action",
                    value: fieldValue(
                      renderProposedAction(command.proposedAction)
                    ),
                  },
                ]),
            { name: "What the AI checked", value: fieldValue(checked) },
            ...(toolCalls === ""
              ? []
              : [
                  {
                    name: "Tools the AI called",
                    value: truncate(toolCalls, TOOL_CALLS_FIELD_LIMIT),
                  },
                ]),
            {
              name: "Why it escalated",
              value: fieldValue(summary.escalationReason),
            },
            { name: "Suggested next steps", value: fieldValue(nextSteps) },
          ],
        },
      ],
    },
  };
};

export const renderCardUpdate = (command: UpdateTicket): CardContent =>
  renderCardContent(command);

export type UrgencyChange = Pick<ChangeTicketUrgency, "urgency" | "changedBy">;

export const restyleTicketSummary = (
  embed: APIEmbed,
  { urgency, changedBy }: UrgencyChange
): APIEmbed => {
  const fields = (embed.fields ?? [])
    .filter(({ name }) => name !== URGENCY_REASON_FIELD)
    .map((field) =>
      field.name === URGENCY_FIELD
        ? { ...field, value: URGENCY_LABELS[urgency] }
        : field
    );

  const afterInlineFields =
    fields.findLastIndex(({ inline }) => inline === true) + 1;

  return {
    ...embed,
    color: URGENCY_COLORS[urgency],
    fields: fields.toSpliced(afterInlineFields, 0, {
      name: URGENCY_REASON_FIELD,
      value: truncate(`Set by ${changedBy}`, EMBED_FIELD_LIMIT),
    }),
  };
};

export const renderThreadPost = (command: PostToTicket): ThreadPost => ({
  embeds: [
    {
      author: {
        name: truncate(
          `${command.authorName} · ${AUTHOR_LABELS[command.author]}`,
          EMBED_AUTHOR_LIMIT
        ),
      },
      description: truncate(command.text, EMBED_DESCRIPTION_LIMIT),
      color: AUTHOR_COLORS[command.author],
    },
  ],
});

const MINUTES_PER_HOUR = 60;

const waitedText = (minutes: number) => {
  if (minutes % MINUTES_PER_HOUR !== 0) {
    return minutes === 1 ? "1 minute" : `${minutes} minutes`;
  }

  const hours = minutes / MINUTES_PER_HOUR;

  return hours === 1 ? "1 hour" : `${hours} hours`;
};

export const renderUnclaimedReminder = (
  command: RemindUnclaimedTicket
): QueuePost => ({
  content: `**${command.ticketNumber}** has waited ${waitedText(command.waitedMinutes)} without an owner: <#${command.threadId}>`,
});
