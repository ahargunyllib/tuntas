import type { OutboxCommand } from "@tuntas/contracts";
import { ButtonStyle, ComponentType } from "discord.js";
import type {
  APIActionRowComponent,
  APIButtonComponent,
  APIEmbed,
} from "discord.js";

type OpenTicket = Extract<OutboxCommand, { kind: "open_ticket" }>;

type PostToTicket = Extract<OutboxCommand, { kind: "post_to_ticket" }>;

type UpdateTicket = Extract<OutboxCommand, { kind: "update_ticket" }>;

type TicketStatus = UpdateTicket["status"];

type TicketUrgency = OpenTicket["urgency"];

export interface CardContent {
  content: string;
  components: APIActionRowComponent<APIButtonComponent>[];
}

export interface TicketCard {
  threadName: string;
  message: CardContent & { embeds: APIEmbed[] };
}

export interface ThreadPost {
  embeds: APIEmbed[];
}

export const CLAIM_BUTTON_ID = "ticket:claim";

const MESSAGE_CONTENT_LIMIT = 2000;
const THREAD_NAME_LIMIT = 100;
const EMBED_TITLE_LIMIT = 256;
const SUMMARY_DESCRIPTION_LIMIT = 2000;
const EMBED_FIELD_LIMIT = 1024;
const EMBED_AUTHOR_LIMIT = 256;
const EMBED_DESCRIPTION_LIMIT = 4096;
const EMPTY_FIELD = "—";

export const STATUS_LABELS: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  waiting_on_customer: "Waiting on customer",
  resolved: "Resolved",
  closed: "Closed",
};

const URGENCY_LABELS: Record<TicketUrgency, string> = {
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

const renderCardContent = (
  ticketNumber: string,
  status: TicketStatus,
  ownerName: string | null
): CardContent => {
  const owner = ownerName === null ? "Unclaimed" : `Owner: ${ownerName}`;
  const claimable = status === "open" && ownerName === null;

  return {
    content: truncate(
      `**${ticketNumber}** · ${STATUS_LABELS[status]} · ${owner}`,
      MESSAGE_CONTENT_LIMIT
    ),
    components: claimable ? [claimRow] : [],
  };
};

export const renderTicketCard = (command: OpenTicket): TicketCard => {
  const { summary } = command;

  const checked = summary.aiChecked
    .map(({ finding, source }) => `• ${finding} (${source})`)
    .join("\n");

  const nextSteps = summary.suggestedNextSteps
    .map((step, index) => `${index + 1}. ${step}`)
    .join("\n");

  return {
    threadName: truncate(
      `${command.ticketNumber} · ${command.customerName}`,
      THREAD_NAME_LIMIT
    ),
    message: {
      ...renderCardContent(command.ticketNumber, "open", null),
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
              name: "Urgency",
              value: URGENCY_LABELS[command.urgency],
              inline: true,
            },
            { name: "What the AI checked", value: fieldValue(checked) },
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
  renderCardContent(command.ticketNumber, command.status, command.ownerName);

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
