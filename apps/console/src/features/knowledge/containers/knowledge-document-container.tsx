import { isDefinedError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import type { KnowledgeDocument } from "@tuntas/contracts";

import {
  LoadError,
  LoadingState,
  NotFoundState,
} from "@/shared/components/query-state";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { orpc } from "@/shared/lib/orpc";

import { KnowledgeDocumentEditor } from "../components/knowledge-document-editor";
import { RemoveKnowledgeButton } from "../components/remove-knowledge-button";
import { useKnowledgeDocumentForm } from "../hooks/use-knowledge-document-form";
import { useRemoveKnowledgeDocument } from "../hooks/use-remove-knowledge-document";
import { KNOWLEDGE_ORIGIN_TITLES } from "../utils/knowledge-origins";
import { KnowledgeWarningsContainer } from "./knowledge-warnings-container";

const KnowledgeDocumentFormContainer = ({
  document,
}: {
  document: KnowledgeDocument;
}) => {
  const navigate = useNavigate();
  const { form, isSaving, submitError } = useKnowledgeDocumentForm(document);

  const { removingId, removeDocument } = useRemoveKnowledgeDocument(
    async () => {
      await navigate({ to: "/knowledge" });
    }
  );

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-title">{document.title}</h1>
          <div className="text-small text-muted-foreground flex flex-wrap items-center gap-2">
            <Badge variant="muted">
              {KNOWLEDGE_ORIGIN_TITLES[document.origin]}
            </Badge>
            {document.sourceUrl === null ? null : (
              <a
                className="break-all underline-offset-4 hover:underline"
                href={document.sourceUrl}
                rel="noreferrer"
                target="_blank"
              >
                {document.sourceUrl}
              </a>
            )}
            {document.fileName === null ? null : (
              <span className="font-mono">{document.fileName}</span>
            )}
          </div>
        </div>
        <RemoveKnowledgeButton
          kind="document"
          isRemoving={removingId === document.knowledgeDocumentId}
          onRemove={() => {
            removeDocument(document);
          }}
          title={document.title}
        />
      </div>
      <KnowledgeWarningsContainer
        knowledgeDocumentId={document.knowledgeDocumentId}
      />
      <KnowledgeDocumentEditor
        document={document}
        form={form}
        isSaving={isSaving}
        submitError={submitError}
      />
    </>
  );
};

export const KnowledgeDocumentContainer = ({
  knowledgeDocumentId,
}: {
  knowledgeDocumentId: string;
}) => {
  const document = useQuery(
    orpc.console.knowledge.get.queryOptions({
      input: { knowledgeDocumentId },
    })
  );

  if (document.isPending) {
    return <LoadingState label="Loading the document…" />;
  }

  if (document.isError) {
    return isDefinedError(document.error) &&
      document.error.code === "KNOWLEDGE_DOCUMENT_NOT_FOUND" ? (
      <NotFoundState
        description="It may have been removed, or the link is incomplete."
        title="We couldn't find this document"
      >
        <Button render={<Link to="/knowledge" />} variant="outline">
          See all knowledge
        </Button>
      </NotFoundState>
    ) : (
      <LoadError title="We couldn't load the document" />
    );
  }

  return (
    <KnowledgeDocumentFormContainer
      document={document.data}
      key={document.data.knowledgeDocumentId}
    />
  );
};
