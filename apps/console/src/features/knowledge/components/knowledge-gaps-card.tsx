import type { KnowledgeGaps, KnowledgeGapSuggestion } from "@tuntas/contracts";
import type { ReactNode } from "react";

import { RelativeTime } from "@/shared/components/relative-time";
import { TicketLink } from "@/shared/components/ticket-link";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Spinner } from "@/shared/components/ui/spinner";

const RunStatus = ({
  run,
  isFinding,
}: {
  run: KnowledgeGaps["run"];
  isFinding: boolean;
}) => {
  if (isFinding) {
    return (
      <span className="inline-flex items-center gap-2">
        <Spinner />
        Reading escalated Tickets…
      </span>
    );
  }

  if (run === null) {
    return (
      <>
        Questions from Tickets escalated in the last 30 days because the AI
        didn't know the answer.
      </>
    );
  }

  if (run.status === "failed") {
    return <>The last search failed. Try again.</>;
  }

  return run.finishedAt === null ? null : (
    <>
      Searched <RelativeTime value={run.finishedAt} />, from Tickets escalated
      in the last 30 days because the AI didn't know the answer.
    </>
  );
};

const OperatorReplies = ({
  replies,
}: {
  replies: KnowledgeGapSuggestion["operatorReplies"];
}) =>
  replies.length === 0 ? null : (
    <div className="flex flex-col gap-1.5">
      <p className="text-small text-muted-foreground">How Operators answered</p>
      <ul className="flex flex-col gap-1.5">
        {replies.map((reply) => (
          <li
            className="border-border flex flex-col gap-0.5 border-l-2 pl-3"
            key={`${reply.ticketNumber}-${reply.sentAt}`}
          >
            <span className="text-small text-muted-foreground font-mono">
              {reply.ticketNumber}
            </span>
            <p className="whitespace-pre-line">{reply.body}</p>
          </li>
        ))}
      </ul>
    </div>
  );

export const KnowledgeGapsCard = ({
  gaps,
  isFinding,
  onFind,
  dismissingId,
  onDismiss,
  turnIntoQaEntry,
}: {
  gaps: KnowledgeGaps;
  isFinding: boolean;
  onFind: () => void;
  dismissingId: string | null;
  onDismiss: (suggestion: KnowledgeGapSuggestion) => void;
  turnIntoQaEntry: (suggestion: KnowledgeGapSuggestion) => ReactNode;
}) => (
  <Card>
    <CardHeader>
      <CardTitle className="flex items-center gap-2">
        Suggested Q&A entries
        {gaps.suggestions.length === 0 ? null : (
          <Badge variant="attention">{gaps.suggestions.length} open</Badge>
        )}
      </CardTitle>
      <CardDescription>
        <RunStatus isFinding={isFinding} run={gaps.run} />
      </CardDescription>
      <CardAction>
        <Button
          disabled={isFinding || gaps.run?.status === "running"}
          onClick={onFind}
          variant="outline"
        >
          Find suggestions
        </Button>
      </CardAction>
    </CardHeader>
    <CardContent>
      {gaps.suggestions.length === 0 ? (
        <p className="text-muted-foreground">
          No suggestions. A question shows up here once two or more Tickets ask
          it.
        </p>
      ) : (
        <ul className="divide-border flex flex-col divide-y">
          {gaps.suggestions.map((suggestion) => (
            <li
              className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
              key={suggestion.knowledgeGapSuggestionId}
            >
              <div className="flex min-w-0 flex-col gap-2">
                <p className="font-medium">{suggestion.question}</p>
                <p className="text-muted-foreground">
                  {suggestion.customersWanted}
                </p>
                <div className="text-small flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="text-muted-foreground">
                    {suggestion.tickets.length} Tickets
                  </span>
                  {suggestion.tickets.map(({ ticketNumber }) => (
                    <TicketLink
                      key={ticketNumber}
                      ticketNumber={ticketNumber}
                    />
                  ))}
                </div>
                <OperatorReplies replies={suggestion.operatorReplies} />
              </div>
              <div className="flex shrink-0 gap-1">
                {turnIntoQaEntry(suggestion)}
                <Button
                  disabled={
                    dismissingId === suggestion.knowledgeGapSuggestionId
                  }
                  onClick={() => {
                    onDismiss(suggestion);
                  }}
                  size="sm"
                  variant="ghost"
                >
                  Dismiss
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </CardContent>
  </Card>
);
