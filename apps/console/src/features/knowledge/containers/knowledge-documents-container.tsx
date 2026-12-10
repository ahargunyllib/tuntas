import { useQuery } from "@tanstack/react-query";

import { LoadError, LoadingState } from "@/shared/components/query-state";
import { orpc } from "@/shared/lib/orpc";

import { KnowledgeDocumentsSection } from "../components/knowledge-documents-section";
import { KnowledgeDocumentsTable } from "../components/knowledge-documents-table";
import { KnowledgeUsage } from "../components/knowledge-usage";
import { useRemoveKnowledgeDocument } from "../hooks/use-remove-knowledge-document";
import { warningCounts } from "../utils/knowledge-warnings";

export const KnowledgeDocumentsContainer = () => {
  const knowledge = useQuery(orpc.console.knowledge.list.queryOptions());
  const { removingId, removeDocument } = useRemoveKnowledgeDocument();

  if (knowledge.isPending) {
    return <LoadingState label="Loading the knowledge…" />;
  }

  if (knowledge.isError) {
    return <LoadError title="We couldn't load the knowledge" />;
  }

  return (
    <KnowledgeDocumentsSection
      usage={
        <KnowledgeUsage
          characters={knowledge.data.characters}
          limit={knowledge.data.limit}
        />
      }
    >
      <KnowledgeDocumentsTable
        documents={knowledge.data.documents}
        onRemove={removeDocument}
        removingId={removingId}
        warningCounts={warningCounts(knowledge.data.warnings)}
      />
    </KnowledgeDocumentsSection>
  );
};
