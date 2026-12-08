import { createFileRoute } from "@tanstack/react-router";

import { ConversationsTableContainer } from "@/features/conversations/containers/conversations-table-container";

const ConversationsPage = () => (
  <>
    <div className="flex flex-col gap-1">
      <h1 className="text-title">Conversations</h1>
      <p className="text-muted-foreground">
        Every conversation with your customers, and how it ended.
      </p>
    </div>
    <ConversationsTableContainer />
  </>
);

export const Route = createFileRoute("/_console/conversations/")({
  component: ConversationsPage,
});
