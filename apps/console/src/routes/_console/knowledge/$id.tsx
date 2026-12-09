import { createFileRoute } from "@tanstack/react-router";

import { KnowledgeDocumentContainer } from "@/features/knowledge/containers/knowledge-document-container";

const KnowledgeDocumentPage = () => {
  const { id } = Route.useParams();

  return <KnowledgeDocumentContainer knowledgeDocumentId={id} />;
};

export const Route = createFileRoute("/_console/knowledge/$id")({
  component: KnowledgeDocumentPage,
});
