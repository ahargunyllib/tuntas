import { useQuery } from "@tanstack/react-query";

import { LoadError, LoadingState } from "@/shared/components/query-state";
import { orpc } from "@/shared/lib/orpc";

import { ConversationsTable } from "../components/conversations-table";

export const ConversationsTableContainer = () => {
  const conversations = useQuery(
    orpc.console.conversations.list.queryOptions()
  );

  if (conversations.isPending) {
    return <LoadingState label="Loading conversations…" />;
  }

  if (conversations.isError) {
    return <LoadError title="We couldn't load the conversations" />;
  }

  return <ConversationsTable conversations={conversations.data} />;
};
