import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { KnowledgeDocument } from "@tuntas/contracts";
import { useState } from "react";

import { toast } from "@/shared/components/ui/toast";
import { orpc } from "@/shared/lib/orpc";

import { knowledgeSaveErrorMessage } from "../utils/knowledge-errors";

export const useImportKnowledge = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [importError, setImportError] = useState<string | null>(null);

  const imported = async (document: KnowledgeDocument) => {
    queryClient.setQueryData(
      orpc.console.knowledge.get.queryKey({
        input: { knowledgeDocumentId: document.knowledgeDocumentId },
      }),
      document
    );
    await queryClient.invalidateQueries({
      queryKey: orpc.console.knowledge.list.key(),
    });
    toast.add({
      type: "success",
      title: `${document.title} imported`,
      description:
        "Check the text and fix anything the import got wrong. The AI already answers from it.",
    });
    await navigate({
      to: "/knowledge/$id",
      params: { id: document.knowledgeDocumentId },
    });
  };

  const onError = (failure: Error) => {
    setImportError(knowledgeSaveErrorMessage(failure));
  };

  const importUrl = useMutation(
    orpc.console.knowledge.importUrl.mutationOptions({
      onSuccess: imported,
      onError,
    })
  );

  const upload = useMutation(
    orpc.console.knowledge.upload.mutationOptions({
      onSuccess: imported,
      onError,
    })
  );

  return {
    importError,
    clearImportError: () => {
      setImportError(null);
    },
    isImporting: importUrl.isPending || upload.isPending,
    importFromUrl: (url: string) => {
      setImportError(null);
      importUrl.mutate({ url });
    },
    uploadFile: (file: File) => {
      setImportError(null);
      upload.mutate({ file });
    },
  };
};
