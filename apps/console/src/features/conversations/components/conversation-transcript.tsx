import type { ConversationMessage } from "@tuntas/contracts";
import { BookOpenIcon } from "lucide-react";
import { Fragment } from "react";
import type { ReactNode } from "react";

import { RelativeTime } from "@/shared/components/relative-time";
import { Badge } from "@/shared/components/ui/badge";
import { cn } from "@/shared/lib/utils";

type AiMessage = Extract<ConversationMessage, { author: "ai" }>;

const authorName = (message: ConversationMessage, customerName: string) => {
  switch (message.author) {
    case "customer": {
      return customerName;
    }

    case "ai": {
      return "AI";
    }

    case "operator": {
      return `${message.operatorName}, operator`;
    }

    case "system": {
      return "System";
    }

    default: {
      return message satisfies never;
    }
  }
};

type Source = AiMessage["agentRun"]["sources"][number];

const sourceKey = (source: Source) =>
  source.kind === "qa_entry"
    ? source.qaEntryId
    : `${source.knowledgeDocumentId}-${source.section ?? ""}`;

const sourceLabel = (source: Source) => {
  if (source.kind === "qa_entry") {
    return `Q&A › ${source.question}`;
  }

  return source.section === null
    ? source.title
    : `${source.title} › ${source.section}`;
};

const AgentRunSources = ({ agentRun }: { agentRun: AiMessage["agentRun"] }) => (
  <div className="text-small text-muted-foreground flex flex-wrap items-center justify-end gap-1.5">
    <BookOpenIcon aria-hidden="true" className="size-4" />
    <span>Sources:</span>
    {agentRun.sources.length === 0 ? (
      <span>none</span>
    ) : (
      agentRun.sources.map((source) => (
        <Badge key={sourceKey(source)} variant="outline">
          {sourceLabel(source)}
        </Badge>
      ))
    )}
  </div>
);

const TranscriptMessage = ({
  message,
  customerName,
  aiReplyActionsFor,
}: {
  message: ConversationMessage;
  customerName: string;
  aiReplyActionsFor: (message: AiMessage) => ReactNode;
}) => {
  if (message.author === "system") {
    return (
      <li className="text-small text-muted-foreground self-center text-center">
        {message.body} <RelativeTime value={message.sentAt} />
      </li>
    );
  }

  const fromCustomer = message.author === "customer";

  return (
    <li
      className={cn(
        "flex max-w-2xl flex-col gap-1",
        fromCustomer ? "items-start self-start" : "items-end self-end"
      )}
    >
      <div className="text-small text-muted-foreground flex gap-2">
        <span className="text-foreground font-semibold">
          {authorName(message, customerName)}
        </span>
        <RelativeTime value={message.sentAt} />
      </div>
      <p
        className={cn(
          "rounded-md border px-3 py-2",
          fromCustomer ? "bg-surface-sunken border-transparent" : "bg-card"
        )}
      >
        {message.body}
      </p>
      {message.author === "ai" ? (
        <>
          <AgentRunSources agentRun={message.agentRun} />
          {aiReplyActionsFor(message)}
        </>
      ) : null}
    </li>
  );
};

export const ConversationTranscript = ({
  messages,
  customerName,
  aiReplyActionsFor,
  handoffMarkerFor,
}: {
  messages: ConversationMessage[];
  customerName: string;
  aiReplyActionsFor: (message: AiMessage) => ReactNode;
  handoffMarkerFor: (message: AiMessage) => ReactNode;
}) => (
  <ol aria-label="Messages" className="flex max-w-4xl flex-col gap-5">
    {messages.map((message) => (
      <Fragment key={message.messageId}>
        <TranscriptMessage
          aiReplyActionsFor={aiReplyActionsFor}
          customerName={customerName}
          message={message}
        />
        {message.author === "ai" && message.agentRun.decision === "escalate" ? (
          <li>{handoffMarkerFor(message)}</li>
        ) : null}
      </Fragment>
    ))}
  </ol>
);
