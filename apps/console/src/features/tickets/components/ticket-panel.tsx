import { Link } from "@tanstack/react-router";
import type { Ticket } from "@tuntas/contracts";
import { InfoIcon } from "lucide-react";
import type { ReactNode } from "react";

import { RelativeTime } from "@/shared/components/relative-time";
import { Badge } from "@/shared/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";

import { EscalationCategoryBadge } from "./escalation-category-badge";
import { InternalNotes } from "./internal-notes";
import { TicketStatusBadge } from "./ticket-status-badge";
import { ToolCalls } from "./tool-calls";
import { UrgencyLabel } from "./urgency-label";

const SummarySection = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <section className="flex flex-col gap-1.5">
    <h3 className="font-semibold">{title}</h3>
    {children}
  </section>
);

export const TicketPanel = ({ ticket }: { ticket: Ticket }) => (
  <>
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-mono text-muted-foreground font-mono">
          {ticket.ticketNumber}
        </span>
        <TicketStatusBadge
          ownerName={ticket.ownerName}
          status={ticket.status}
        />
      </div>
      <h2 className="text-heading text-balance">
        {ticket.handoffSummary.customerWants}
      </h2>
      <dl className="text-small text-muted-foreground flex flex-wrap gap-x-6 gap-y-2">
        <div className="flex gap-1">
          <dt>Owner</dt>
          <dd className="text-foreground">
            {ticket.ownerName ?? "Nobody yet"}
          </dd>
        </div>
        <div className="flex gap-1">
          <dt>Urgency</dt>
          <dd className="text-foreground">
            <UrgencyLabel urgency={ticket.urgency} />
          </dd>
        </div>
        <div className="flex gap-1">
          <dt>Opened</dt>
          <dd className="text-foreground">
            <RelativeTime value={ticket.openedAt} />
          </dd>
        </div>
        {ticket.previousTicketNumber === null ? null : (
          <div className="flex gap-1">
            <dt>Previous ticket</dt>
            <dd>
              <Link
                className="text-primary font-mono underline-offset-4 hover:underline"
                params={{ number: ticket.previousTicketNumber }}
                to="/tickets/$number"
              >
                {ticket.previousTicketNumber}
              </Link>
            </dd>
          </div>
        )}
      </dl>
      <p className="text-small text-muted-foreground flex items-center gap-2">
        <InfoIcon aria-hidden="true" className="size-4 shrink-0" />
        Read-only. Operators claim and answer tickets in Discord.
      </p>
    </div>
    <Card>
      <CardHeader>
        <CardTitle>Handoff summary</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <SummarySection title="Why the AI escalated">
          {ticket.escalationCategory === null ? null : (
            <EscalationCategoryBadge category={ticket.escalationCategory} />
          )}
          <p>{ticket.handoffSummary.escalationReason}</p>
        </SummarySection>
        <SummarySection title="Suggested next steps">
          <ol className="flex list-decimal flex-col gap-1 pl-5">
            {ticket.handoffSummary.suggestedNextSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </SummarySection>
        {ticket.handoffSummary.urgencyReason.trim() === "" ? null : (
          <SummarySection title="Why this urgency">
            <p>{ticket.handoffSummary.urgencyReason}</p>
          </SummarySection>
        )}
        <SummarySection title="What the AI checked">
          <ul className="flex flex-col gap-2">
            {ticket.handoffSummary.aiChecked.map((check) => (
              <li
                className="flex flex-col items-start gap-1"
                key={`${check.source}-${check.finding}`}
              >
                <span>{check.finding}</span>
                <Badge className="font-mono" variant="outline">
                  {check.source}
                </Badge>
              </li>
            ))}
          </ul>
        </SummarySection>
        {ticket.handoffSummary.toolCalls.length > 0 && (
          <SummarySection title="Tools the AI called">
            <ToolCalls toolCalls={ticket.handoffSummary.toolCalls} />
          </SummarySection>
        )}
      </CardContent>
    </Card>
    <InternalNotes notes={ticket.internalNotes} />
  </>
);
