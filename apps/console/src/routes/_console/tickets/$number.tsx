import { createFileRoute } from "@tanstack/react-router";

import { ConversationContainer } from "@/features/conversations/containers/conversation-container";
import { TurnIntoQaEntryContainer } from "@/features/knowledge/containers/turn-into-qa-entry-container";
import { TicketPanel } from "@/features/tickets/components/ticket-panel";
import { TicketContainer } from "@/features/tickets/containers/ticket-container";

const TicketPage = () => {
  const { number } = Route.useParams();

  return (
    <TicketContainer
      caseFor={(ticket) => (
        <ConversationContainer
          conversationId={ticket.conversationId}
          fromTicketNumber={ticket.ticketNumber}
          qaEntryActionFor={(prefill) => (
            <TurnIntoQaEntryContainer prefill={prefill} />
          )}
          ticketPanelFor={() => <TicketPanel ticket={ticket} />}
        />
      )}
      ticketNumber={number}
    />
  );
};

export const Route = createFileRoute("/_console/tickets/$number")({
  component: TicketPage,
});
