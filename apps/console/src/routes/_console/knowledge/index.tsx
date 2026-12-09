import { createFileRoute, Link } from "@tanstack/react-router";
import { ListChecksIcon, PlusIcon } from "lucide-react";

import { CustomerTextsContainer } from "@/features/customer-texts/containers/customer-texts-container";
import { ImportKnowledgeContainer } from "@/features/knowledge/containers/import-knowledge-container";
import { KnowledgeDocumentsContainer } from "@/features/knowledge/containers/knowledge-documents-container";
import { KnowledgeWarningsContainer } from "@/features/knowledge/containers/knowledge-warnings-container";
import { QaEntriesContainer } from "@/features/knowledge/containers/qa-entries-container";
import { Button } from "@/shared/components/ui/button";

const KnowledgePage = () => (
  <>
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-title">Knowledge</h1>
        <p className="text-muted-foreground max-w-2xl">
          The AI answers customers only from these documents and Q&A entries,
          and names the one it used.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button render={<Link to="/knowledge/onboarding" />} variant="outline">
          <ListChecksIcon data-icon="inline-start" />
          Business basics
        </Button>
        <ImportKnowledgeContainer />
        <Button render={<Link to="/knowledge/new" />}>
          <PlusIcon data-icon="inline-start" />
          New document
        </Button>
      </div>
    </div>
    <KnowledgeWarningsContainer />
    <KnowledgeDocumentsContainer />
    <QaEntriesContainer />
    <CustomerTextsContainer />
  </>
);

export const Route = createFileRoute("/_console/knowledge/")({
  component: KnowledgePage,
});
