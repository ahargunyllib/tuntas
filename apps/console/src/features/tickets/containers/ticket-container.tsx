import { isDefinedError, ORPCError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { Ticket } from "@tuntas/contracts";
import type { ReactElement } from "react";

import {
  LoadError,
  LoadingState,
  NotFoundState,
} from "@/shared/components/query-state";
import { Button } from "@/shared/components/ui/button";
import { orpc } from "@/shared/lib/orpc";

export const TicketContainer = ({
  ticketNumber,
  caseFor,
}: {
  ticketNumber: string;
  caseFor: (ticket: Ticket) => ReactElement;
}) => {
  const ticket = useQuery(
    orpc.console.tickets.get.queryOptions({ input: { ticketNumber } })
  );

  if (ticket.isPending) {
    return <LoadingState label="Loading the ticket…" />;
  }

  if (ticket.isError) {
    const notFound =
      (isDefinedError(ticket.error) &&
        ticket.error.code === "TICKET_NOT_FOUND") ||
      (ticket.error instanceof ORPCError &&
        ticket.error.code === "BAD_REQUEST");

    return notFound ? (
      <NotFoundState
        description="Ticket numbers look like TCK-1042. Check the link, or find the ticket in the queue."
        title={`We couldn't find ${ticketNumber}`}
      >
        <Button render={<Link to="/tickets" />} variant="outline">
          Go to the queue
        </Button>
      </NotFoundState>
    ) : (
      <LoadError title="We couldn't load the ticket" />
    );
  }

  return caseFor(ticket.data);
};
