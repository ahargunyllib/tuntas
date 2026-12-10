import { useQuery } from "@tanstack/react-query";

import { orpc } from "@/shared/lib/orpc";

import { HandoffMarker } from "../components/handoff-marker";

export const HandoffMarkerContainer = ({
  ticketNumber,
}: {
  ticketNumber: string;
}) => {
  const ticket = useQuery(
    orpc.console.tickets.get.queryOptions({ input: { ticketNumber } })
  );

  return (
    <HandoffMarker
      category={ticket.data?.escalationCategory ?? null}
      ticketNumber={ticketNumber}
    />
  );
};
