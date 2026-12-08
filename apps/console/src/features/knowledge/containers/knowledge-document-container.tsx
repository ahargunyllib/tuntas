import { useQuery } from "@tanstack/react-query";
import type { KnowledgeDocument } from "@tuntas/contracts";

import { LoadError, LoadingState } from "@/shared/components/query-state";
import { orpc } from "@/shared/lib/orpc";

import { KnowledgeDocumentEditor } from "../components/knowledge-document-editor";
import { useKnowledgeDocumentForm } from "../hooks/use-knowledge-document-form";

const KnowledgeDocumentFormContainer = ({
  document,
}: {
  document: KnowledgeDocument;
}) => {
  const { form, isSaving } = useKnowledgeDocumentForm(document);

  return (
    <KnowledgeDocumentEditor
      document={document}
      form={form}
      isSaving={isSaving}
    />
  );
};

export const KnowledgeDocumentContainer = () => {
  const knowledge = useQuery(orpc.console.knowledge.get.queryOptions());

  if (knowledge.isPending) {
    return <LoadingState label="Loading the knowledge document…" />;
  }

  if (knowledge.isError) {
    return <LoadError title="We couldn't load the knowledge document" />;
  }

  return <KnowledgeDocumentFormContainer document={knowledge.data} />;
};
