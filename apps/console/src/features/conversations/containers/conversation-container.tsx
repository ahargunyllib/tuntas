import { isDefinedError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { QaEntryInput } from "@tuntas/contracts";
import type { ReactNode } from "react";

import { CaseLayout } from "@/shared/components/case-layout";
import {
  LoadError,
  LoadingState,
  NotFoundState,
} from "@/shared/components/query-state";
import { Button } from "@/shared/components/ui/button";
import { orpc } from "@/shared/lib/orpc";

import { ConversationHeader } from "../components/conversation-header";
import { ConversationTranscript } from "../components/conversation-transcript";
import { HandoffMarker } from "../components/handoff-marker";
import { lastEscalationId } from "../utils/last-escalation";
import { questionBefore } from "../utils/question-before";
import { AiReplyRatingContainer } from "./ai-reply-rating-container";
import { HandoffMarkerContainer } from "./handoff-marker-container";

export const ConversationContainer = ({
  conversationId,
  fromTicketNumber,
  qaEntryActionFor,
  ticketPanelFor,
}: {
  conversationId: string;
  fromTicketNumber: string | null;
  qaEntryActionFor: (prefill: QaEntryInput) => ReactNode;
  ticketPanelFor: (ticketNumber: string) => ReactNode;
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

  const { ticketNumber, messages } = conversation.data;
  const ticketEscalationId = lastEscalationId(messages);

  const panelTicketNumber = fromTicketNumber ?? ticketNumber;

  return (
    <CaseLayout
      conversation={
        <ConversationTranscript
          aiReplyActionsFor={(message) => (
            <AiReplyRatingContainer
              conversationId={conversationId}
              message={message}
              qaEntryActionFor={qaEntryActionFor}
              question={questionBefore(messages, message.messageId)}
            />
          )}
          customerName={conversation.data.customerName}
          handoffMarkerFor={(message) =>
            ticketNumber !== null &&
            message.messageId === ticketEscalationId ? (
              <HandoffMarkerContainer ticketNumber={ticketNumber} />
            ) : (
              <HandoffMarker category={null} ticketNumber={null} />
            )
          }
          messages={messages}
        />
      }
      firstTab={fromTicketNumber === null ? "conversation" : "ticket"}
      header={
        <ConversationHeader
          conversation={conversation.data}
          fromTicketNumber={fromTicketNumber}
        />
      }
      ticket={
        panelTicketNumber === null ? null : ticketPanelFor(panelTicketNumber)
      }
    />
  );
};
