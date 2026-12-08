import { useQuery } from "@tanstack/react-query";

import { LoadError, LoadingState } from "@/shared/components/query-state";
import { orpc } from "@/shared/lib/orpc";

import { TicketQueueTable } from "../components/ticket-queue-table";

export const TicketQueueContainer = () => {
  const queue = useQuery(orpc.console.tickets.queue.queryOptions());

  if (queue.isPending) {
    return <LoadingState label="Loading the queue…" />;
  }

  if (queue.isError) {
    return <LoadError title="We couldn't load the queue" />;
  }

  return <TicketQueueTable tickets={queue.data} />;
};
