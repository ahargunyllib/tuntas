import { createFileRoute } from "@tanstack/react-router";

import { ConversationContainer } from "@/features/conversations/containers/conversation-container";
import { TurnIntoQaEntryContainer } from "@/features/knowledge/containers/turn-into-qa-entry-container";
import { TicketPanelContainer } from "@/features/tickets/containers/ticket-panel-container";

const ConversationPage = () => {
  const { id } = Route.useParams();

  return (
    <ConversationContainer
      conversationId={id}
      fromTicketNumber={null}
      qaEntryActionFor={(prefill) => (
        <TurnIntoQaEntryContainer prefill={prefill} />
      )}
      ticketPanelFor={(ticketNumber) => (
        <TicketPanelContainer ticketNumber={ticketNumber} />
      )}
    />
  );
};

export const Route = createFileRoute("/_console/conversations/$id")({
  component: ConversationPage,
});
