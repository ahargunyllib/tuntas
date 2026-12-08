import { createFileRoute } from "@tanstack/react-router";

import { TicketContainer } from "@/features/tickets/containers/ticket-container";

const TicketPage = () => {
  const { number } = Route.useParams();

  return <TicketContainer ticketNumber={number} />;
};

export const Route = createFileRoute("/tickets/$number")({
  component: TicketPage,
});
