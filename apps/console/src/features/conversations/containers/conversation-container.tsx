import { isDefinedError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";

import {
  LoadError,
  LoadingState,
  NotFoundState,
} from "@/shared/components/query-state";
import { Button } from "@/shared/components/ui/button";
import { orpc } from "@/shared/lib/orpc";

import { ConversationHeader } from "../components/conversation-header";
import { ConversationTranscript } from "../components/conversation-transcript";

export const ConversationContainer = ({
  conversationId,
}: {
  conversationId: string;
}) => {
  const conversation = useQuery(
    orpc.console.conversations.get.queryOptions({ input: { conversationId } })
  );

  if (conversation.isPending) {
    return <LoadingState label="Loading the conversation…" />;
  }

  if (conversation.isError) {
    return isDefinedError(conversation.error) &&
      conversation.error.code === "CONVERSATION_NOT_FOUND" ? (
      <NotFoundState
        description="It may belong to another business, or the link is incomplete."
        title="We couldn't find this conversation"
      >
        <Button render={<Link to="/conversations" />} variant="outline">
          See all conversations
        </Button>
      </NotFoundState>
    ) : (
      <LoadError title="We couldn't load the conversation" />
    );
  }

  return (
    <>
      <ConversationHeader conversation={conversation.data} />
      <ConversationTranscript
        customerName={conversation.data.customerName}
        messages={conversation.data.messages}
      />
    </>
  );
};
