import { useQuery } from "@tanstack/react-query";

import { LoadError, LoadingState } from "@/shared/components/query-state";
import { orpc } from "@/shared/lib/orpc";

import { TicketPanel } from "../components/ticket-panel";

export const TicketPanelContainer = ({
  ticketNumber,
}: {
  ticketNumber: string;
}) => {
  const ticket = useQuery(
    orpc.console.tickets.get.queryOptions({ input: { ticketNumber } })
  );

  if (ticket.isPending) {
    return <LoadingState label={`Loading ${ticketNumber}…`} />;
  }

  if (ticket.isError) {
    return <LoadError title={`We couldn't load ${ticketNumber}`} />;
  }

  return <TicketPanel ticket={ticket.data} />;
};
