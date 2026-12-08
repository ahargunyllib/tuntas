import { createFileRoute } from "@tanstack/react-router";

import { CustomerTextsContainer } from "@/features/customer-texts/containers/customer-texts-container";
import { KnowledgeDocumentContainer } from "@/features/knowledge/containers/knowledge-document-container";

const KnowledgePage = () => (
  <>
    <div className="flex flex-col gap-1">
      <h1 className="text-title">Knowledge</h1>
      <p className="text-muted-foreground">
        The AI answers customers only from this document.
      </p>
    </div>
    <KnowledgeDocumentContainer />
    <CustomerTextsContainer />
  </>
);

export const Route = createFileRoute("/_console/knowledge")({
  component: KnowledgePage,
});
