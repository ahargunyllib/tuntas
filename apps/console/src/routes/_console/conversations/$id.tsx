import { createFileRoute } from "@tanstack/react-router";

import { ConversationContainer } from "@/features/conversations/containers/conversation-container";

const ConversationPage = () => {
  const { id } = Route.useParams();

  return <ConversationContainer conversationId={id} />;
};

export const Route = createFileRoute("/_console/conversations/$id")({
  component: ConversationPage,
});
