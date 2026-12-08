import { createFileRoute } from "@tanstack/react-router";

import { TicketQueueContainer } from "@/features/tickets/containers/ticket-queue-container";

const TicketsPage = () => (
  <>
    <div className="flex flex-col gap-1">
      <h1 className="text-title">Tickets</h1>
      <p className="text-muted-foreground">
        The queue: tickets that need a person, most urgent and oldest first.
        Operators work on them in Discord.
      </p>
    </div>
    <TicketQueueContainer />
  </>
);

export const Route = createFileRoute("/_console/tickets/")({
  component: TicketsPage,
});
