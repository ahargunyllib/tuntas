import { createFileRoute } from "@tanstack/react-router";

import { NewKnowledgeDocumentContainer } from "@/features/knowledge/containers/new-knowledge-document-container";

const NewKnowledgeDocumentPage = () => (
  <>
    <div className="flex flex-col gap-1">
      <h1 className="text-title">New knowledge document</h1>
      <p className="text-muted-foreground max-w-2xl">
        Write a policy or procedure the AI can answer from, one section per
        topic.
      </p>
    </div>
    <NewKnowledgeDocumentContainer />
  </>
);

export const Route = createFileRoute("/_console/knowledge/new")({
  component: NewKnowledgeDocumentPage,
});
