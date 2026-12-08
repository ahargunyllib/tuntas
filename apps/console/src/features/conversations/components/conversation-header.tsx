import { Link } from "@tanstack/react-router";
import type { ConversationSummary } from "@tuntas/contracts";

import { RelativeTime } from "@/shared/components/relative-time";
import { TicketLink } from "@/shared/components/ticket-link";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/shared/components/ui/breadcrumb";

import { OutcomeBadge } from "./outcome-badge";

const channelNames = { telegram: "Telegram" } as const;

export const ConversationHeader = ({
  conversation,
}: {
  conversation: ConversationSummary;
}) => (
  <div className="flex flex-col gap-3">
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink render={<Link to="/conversations" />}>
            Conversations
          </BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbSeparator />
        <BreadcrumbItem>
          <BreadcrumbPage>{conversation.customerName}</BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
    <h1 className="text-title">{conversation.customerName}</h1>
    <dl className="text-small text-muted-foreground flex flex-wrap items-center gap-x-6 gap-y-2">
      <div className="flex items-center gap-2">
        <dt className="sr-only">Outcome</dt>
        <dd>
          <OutcomeBadge outcome={conversation.outcome} />
        </dd>
      </div>
      <div className="flex gap-1">
        <dt>Channel</dt>
        <dd className="text-foreground">
          {channelNames[conversation.channel]}
        </dd>
      </div>
      <div className="flex gap-1">
        <dt>Started</dt>
        <dd className="text-foreground">
          <RelativeTime value={conversation.startedAt} />
        </dd>
      </div>
      {conversation.ticketNumber === null ? null : (
        <div className="flex gap-1">
          <dt>Ticket</dt>
          <dd>
            <TicketLink ticketNumber={conversation.ticketNumber} />
          </dd>
        </div>
      )}
    </dl>
  </div>
);
