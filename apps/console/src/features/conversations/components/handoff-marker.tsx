import { TicketLink } from "@/shared/components/ticket-link";
import { escalationCategoryLabels } from "@/shared/lib/escalation-categories";
import type { EscalationCategory } from "@/shared/lib/escalation-categories";

export const HandoffMarker = ({
  ticketNumber,
  category,
}: {
  ticketNumber: string | null;
  category: EscalationCategory | null;
}) => (
  <div className="text-small text-muted-foreground flex items-center gap-3">
    <span aria-hidden="true" className="bg-border h-px flex-1" />
    <p className="flex flex-wrap items-center justify-center gap-x-1.5 text-center">
      <span className="text-foreground font-semibold">AI escalated</span>
      {ticketNumber === null ? null : (
        <>
          <span aria-hidden="true">·</span>
          <TicketLink ticketNumber={ticketNumber} />
        </>
      )}
      {category === null ? null : (
        <>
          <span aria-hidden="true">·</span>
          <span>{escalationCategoryLabels[category]}</span>
        </>
      )}
    </p>
    <span aria-hidden="true" className="bg-border h-px flex-1" />
  </div>
);
