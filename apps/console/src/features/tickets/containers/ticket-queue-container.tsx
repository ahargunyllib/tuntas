import { useQuery } from "@tanstack/react-query";

import { LoadError, LoadingState } from "@/shared/components/query-state";
import { useNow } from "@/shared/hooks/use-now";
import { orpc } from "@/shared/lib/orpc";

import { TicketQueueTable } from "../components/ticket-queue-table";

export const TicketQueueContainer = () => {
  const queue = useQuery(orpc.console.tickets.queue.queryOptions());
  const now = useNow();

  if (queue.isPending) {
    return <LoadingState label="Loading the queue…" />;
  }

  if (queue.isError) {
    return <LoadError title="We couldn't load the queue" />;
  }

  return (
    <TicketQueueTable
      now={now}
      tickets={queue.data.tickets}
      unclaimedMinutes={queue.data.unclaimedMinutes}
    />
  );
};
