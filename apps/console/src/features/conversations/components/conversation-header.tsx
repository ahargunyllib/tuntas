import { Link } from "@tanstack/react-router";
import type { ConversationSummary } from "@tuntas/contracts";

import { RelativeTime } from "@/shared/components/relative-time";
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
  fromTicketNumber,
}: {
  conversation: ConversationSummary;
  fromTicketNumber: string | null;
}) => (
  <div className="flex flex-col gap-3">
    <Breadcrumb>
      {fromTicketNumber === null ? (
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
      ) : (
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link to="/tickets" />}>
              Tickets
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage className="font-mono">
              {fromTicketNumber}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      )}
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
    </dl>
  </div>
);
