import { useInfiniteQuery } from "@tanstack/react-query";
import type { ConversationPage } from "@tuntas/contracts";

import { LoadError, LoadingState } from "@/shared/components/query-state";
import { orpc } from "@/shared/lib/orpc";

import { ConversationsTable } from "../components/conversations-table";

const newestPage = (): ConversationPage["nextCursor"] => null;

export const ConversationsTableContainer = () => {
  const conversations = useInfiniteQuery(
    orpc.console.conversations.list.infiniteOptions({
      input: (cursor) => ({ cursor }),
      initialPageParam: newestPage(),
      getNextPageParam: (page) => page.nextCursor,
    })
  );

  if (conversations.isPending) {
    return <LoadingState label="Loading conversations…" />;
  }

  if (conversations.isError) {
    return <LoadError title="We couldn't load the conversations" />;
  }

  return (
    <ConversationsTable
      conversations={conversations.data.pages.flatMap(
        (page) => page.conversations
      )}
      loadMore={
        conversations.hasNextPage
          ? {
              loading: conversations.isFetchingNextPage,
              onLoadMore: () => {
                void conversations.fetchNextPage();
              },
            }
          : null
      }
    />
  );
};
