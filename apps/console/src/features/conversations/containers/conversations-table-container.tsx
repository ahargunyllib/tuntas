import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import type { ConversationOutcome, ConversationPage } from "@tuntas/contracts";

import { LoadError, LoadingState } from "@/shared/components/query-state";
import { Button } from "@/shared/components/ui/button";
import { orpc } from "@/shared/lib/orpc";

import { ConversationsFilters } from "../components/conversations-filters";
import { ConversationsTable } from "../components/conversations-table";
import type { ConversationFilter } from "../types/conversation-filter";
import { noMatches } from "../utils/no-matches";

const newestPage = (): ConversationPage["nextCursor"] => null;

const isFiltered = ({ outcome, customerName }: ConversationFilter) =>
  outcome !== null || customerName !== null;

export const ConversationsTableContainer = ({
  filter,
  onFilterChange,
}: {
  filter: ConversationFilter;
  onFilterChange: (filter: ConversationFilter) => void;
}) => {
  const conversations = useInfiniteQuery({
    ...orpc.console.conversations.list.infiniteOptions({
      input: (cursor) => ({ cursor, ...filter }),
      initialPageParam: newestPage(),
      getNextPageParam: (page) => page.nextCursor,
    }),
    placeholderData: keepPreviousData,
  });

  const content = () => {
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
        empty={
          <div className="flex flex-col items-center gap-3">
            <span>{noMatches(filter)}</span>
            {isFiltered(filter) ? (
              <Button
                onClick={() => {
                  onFilterChange({ outcome: null, customerName: null });
                }}
                size="sm"
                variant="outline"
              >
                Show all conversations
              </Button>
            ) : null}
          </div>
        }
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

  return (
    <div className="flex flex-col gap-4">
      <ConversationsFilters
        filter={filter}
        onCustomerNameChange={(customerName: string | null) => {
          onFilterChange({ ...filter, customerName });
        }}
        onOutcomeChange={(outcome: ConversationOutcome | null) => {
          onFilterChange({ ...filter, outcome });
        }}
      />
      <div
        aria-busy={conversations.isPlaceholderData}
        className={
          conversations.isPlaceholderData ? "opacity-60 transition-opacity" : ""
        }
      >
        {content()}
      </div>
    </div>
  );
};
