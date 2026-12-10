import { createFileRoute } from "@tanstack/react-router";
import { conversationOutcomeSchema } from "@tuntas/contracts";
import { z } from "zod";

import { ConversationsTableContainer } from "@/features/conversations/containers/conversations-table-container";

const ConversationsPage = () => {
  const { outcome, customer } = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-title">Conversations</h1>
        <p className="text-muted-foreground">
          Every conversation with your customers, and how it ended.
        </p>
      </div>
      <ConversationsTableContainer
        filter={{ outcome: outcome ?? null, customerName: customer ?? null }}
        onFilterChange={(filter) => {
          void navigate({
            search: {
              outcome: filter.outcome ?? undefined,
              customer: filter.customerName ?? undefined,
            },
            replace: filter.outcome === (outcome ?? null),
          });
        }}
      />
    </>
  );
};

export const Route = createFileRoute("/_console/conversations/")({
  validateSearch: z.object({
    outcome: conversationOutcomeSchema.optional(),
    customer: z.string().trim().min(1).max(100).optional(),
  }),
  component: ConversationsPage,
});
