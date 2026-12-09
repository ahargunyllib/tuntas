import { createFileRoute } from "@tanstack/react-router";

import { ConversationContainer } from "@/features/conversations/containers/conversation-container";
import { QaEntryDialogContainer } from "@/features/knowledge/containers/qa-entry-dialog-container";
import { Button } from "@/shared/components/ui/button";

const ConversationPage = () => {
  const { id } = Route.useParams();

  return (
    <ConversationContainer
      conversationId={id}
      qaEntryActionFor={(prefill) => (
        <QaEntryDialogContainer
          entry={null}
          prefill={prefill}
          trigger={
            <Button size="sm" variant="outline">
              Turn into Q&A entry
            </Button>
          }
        />
      )}
    />
  );
};

export const Route = createFileRoute("/_console/conversations/$id")({
  component: ConversationPage,
});
