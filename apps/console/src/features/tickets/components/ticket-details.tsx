import { Link } from "@tanstack/react-router";
import type { Ticket } from "@tuntas/contracts";
import { InfoIcon } from "lucide-react";
import type { ReactNode } from "react";

import { RelativeTime } from "@/shared/components/relative-time";
import { Alert, AlertDescription } from "@/shared/components/ui/alert";
import { Badge } from "@/shared/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/shared/components/ui/breadcrumb";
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
    <h2 className="font-semibold">{title}</h2>
    {children}
  </section>
);

export const TicketDetails = ({ ticket }: { ticket: Ticket }) => (
  <>
    <div className="flex flex-col gap-3">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link to="/tickets" />}>
              Tickets
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage className="font-mono">
              {ticket.ticketNumber}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-title font-mono">{ticket.ticketNumber}</h1>
        <TicketStatusBadge
          ownerName={ticket.ownerName}
          status={ticket.status}
        />
      </div>
      <dl className="text-small text-muted-foreground flex flex-wrap gap-x-6 gap-y-2">
        <div className="flex gap-1">
          <dt>Customer</dt>
          <dd className="text-foreground">{ticket.customerName}</dd>
        </div>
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
      <Link
        className="text-primary w-fit underline-offset-4 hover:underline"
        params={{ id: ticket.conversationId }}
        to="/conversations/$id"
      >
        View the conversation
      </Link>
    </div>
    <Alert className="max-w-3xl">
      <InfoIcon />
      <AlertDescription>
        Operators claim and answer tickets in Discord. This page is read-only.
      </AlertDescription>
    </Alert>
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>Handoff summary</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <SummarySection title="What the customer wants">
          <p>{ticket.handoffSummary.customerWants}</p>
        </SummarySection>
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
        <SummarySection title="Why the AI escalated">
          {ticket.escalationCategory === null ? null : (
            <EscalationCategoryBadge category={ticket.escalationCategory} />
          )}
          <p>{ticket.handoffSummary.escalationReason}</p>
        </SummarySection>
        {ticket.handoffSummary.urgencyReason.trim() === "" ? null : (
          <SummarySection title="Why this urgency">
            <p>{ticket.handoffSummary.urgencyReason}</p>
          </SummarySection>
        )}
        <SummarySection title="Suggested next steps">
          <ol className="flex list-decimal flex-col gap-1 pl-5">
            {ticket.handoffSummary.suggestedNextSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </SummarySection>
      </CardContent>
    </Card>
    <InternalNotes notes={ticket.internalNotes} />
  </>
);
