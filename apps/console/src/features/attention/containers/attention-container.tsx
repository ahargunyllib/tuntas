import { useQuery } from "@tanstack/react-query";

import { useNow } from "@/shared/hooks/use-now";
import { orpc } from "@/shared/lib/orpc";

import { AttentionList } from "../components/attention-list";
import {
  knowledgeWarningsItem,
  mcpToolsWithoutRiskItem,
  unclaimedTicketsItem,
} from "../utils/attention-items";

export const AttentionContainer = () => {
  const queue = useQuery(orpc.console.tickets.queue.queryOptions());
  const knowledge = useQuery(orpc.console.knowledge.list.queryOptions());
  const mcpServers = useQuery(orpc.console.mcpServers.list.queryOptions());
  const now = useNow();

  const items = [
    ...(queue.isSuccess ? [unclaimedTicketsItem(queue.data, now)] : []),
    ...(knowledge.isSuccess
      ? [knowledgeWarningsItem(knowledge.data.warnings)]
      : []),
    ...(mcpServers.isSuccess ? [mcpToolsWithoutRiskItem(mcpServers.data)] : []),
  ].filter((item) => item.count > 0);

  if (items.length === 0) {
    return null;
  }

  return <AttentionList items={items} />;
};
