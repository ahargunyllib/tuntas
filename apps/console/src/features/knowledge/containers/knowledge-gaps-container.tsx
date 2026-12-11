import { useQuery } from "@tanstack/react-query";

import { orpc } from "@/shared/lib/orpc";

import { KnowledgeGapsCard } from "../components/knowledge-gaps-card";
import { useDismissKnowledgeGapSuggestion } from "../hooks/use-dismiss-knowledge-gap-suggestion";
import { useFindKnowledgeGaps } from "../hooks/use-find-knowledge-gaps";
import {
  isFindingKnowledgeGaps,
  KNOWLEDGE_GAPS_POLL_MS,
} from "../utils/knowledge-gaps";
import { TurnIntoQaEntryContainer } from "./turn-into-qa-entry-container";

export const KnowledgeGapsContainer = () => {
  const gaps = useQuery(
    orpc.console.knowledgeGaps.list.queryOptions({
      refetchInterval: (query) =>
        isFindingKnowledgeGaps(query.state.data?.run ?? null)
          ? KNOWLEDGE_GAPS_POLL_MS
          : false,
    })
  );

  const { isFinding, findKnowledgeGaps } = useFindKnowledgeGaps();

  const { dismissingId, dismissSuggestion } =
    useDismissKnowledgeGapSuggestion();

  if (!gaps.isSuccess) {
    return null;
  }

  return (
    <KnowledgeGapsCard
      dismissingId={dismissingId}
      gaps={gaps.data}
      isFinding={isFinding}
      onDismiss={dismissSuggestion}
      onFind={findKnowledgeGaps}
      turnIntoQaEntry={(suggestion) => (
        <TurnIntoQaEntryContainer
          knowledgeGapSuggestionId={suggestion.knowledgeGapSuggestionId}
          prefill={{ question: suggestion.question, answer: "" }}
        />
      )}
    />
  );
};
