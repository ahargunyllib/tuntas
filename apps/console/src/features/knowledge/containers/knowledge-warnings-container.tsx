import { useQuery } from "@tanstack/react-query";

import { orpc } from "@/shared/lib/orpc";

import { KnowledgeWarningsCard } from "../components/knowledge-warnings-card";
import { useDismissKnowledgeWarning } from "../hooks/use-dismiss-knowledge-warning";
import {
  CHECK_POLL_MS,
  isChecking,
  warningsAbout,
} from "../utils/knowledge-warnings";

export const KnowledgeWarningsContainer = ({
  knowledgeDocumentId,
}: {
  knowledgeDocumentId?: string;
}) => {
  const knowledge = useQuery(
    orpc.console.knowledge.list.queryOptions({
      refetchInterval: (query) =>
        isChecking(query.state.data?.check ?? null) ? CHECK_POLL_MS : false,
    })
  );

  const { dismissingId, dismissWarning } = useDismissKnowledgeWarning();

  if (!knowledge.isSuccess) {
    return null;
  }

  const warnings =
    knowledgeDocumentId === undefined
      ? knowledge.data.warnings
      : warningsAbout(knowledge.data.warnings, knowledgeDocumentId);

  if (knowledgeDocumentId !== undefined && warnings.length === 0) {
    return null;
  }

  return (
    <KnowledgeWarningsCard
      check={knowledge.data.check}
      dismissingId={dismissingId}
      onDismiss={dismissWarning}
      warnings={warnings}
    />
  );
};
