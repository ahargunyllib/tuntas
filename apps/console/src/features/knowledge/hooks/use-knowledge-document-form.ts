import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type {
  KnowledgeDocument,
  KnowledgeDocumentInput,
} from "@tuntas/contracts";
import { useState } from "react";
import { z } from "zod";

import { toast } from "@/shared/components/ui/toast";
import { orpc } from "@/shared/lib/orpc";

import { knowledgeSaveErrorMessage } from "../utils/knowledge-errors";

const TITLE_MAX_LENGTH = 200;

const BODY_MAX_LENGTH = 100_000;

const knowledgeDocumentFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Give the document a title, like “Returns and refunds”.")
    .max(
      TITLE_MAX_LENGTH,
      `Keep it under ${String(TITLE_MAX_LENGTH)} characters.`
    ),
  body: z
    .string()
    .trim()
    .min(1, "Write at least one section. The AI answers only from this text.")
    .max(
      BODY_MAX_LENGTH,
      `Keep one document under ${BODY_MAX_LENGTH.toLocaleString("en-US")} characters.`
    ),
});

const emptyDocument: KnowledgeDocumentInput = { title: "", body: "" };

export const useKnowledgeDocumentForm = (
  document: KnowledgeDocument | null
) => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const saved = async (next: KnowledgeDocument) => {
    queryClient.setQueryData(
      orpc.console.knowledge.get.queryKey({
        input: { knowledgeDocumentId: next.knowledgeDocumentId },
      }),
      next
    );
    await queryClient.invalidateQueries({
      queryKey: orpc.console.knowledge.list.key(),
    });
  };

  const create = useMutation(
    orpc.console.knowledge.create.mutationOptions({
      onSuccess: async (created) => {
        await saved(created);
        toast.add({
          type: "success",
          title: `${created.title} added`,
          description: "The AI answers from it from the next message.",
        });
        await navigate({ to: "/knowledge" });
      },
    })
  );

  const update = useMutation(
    orpc.console.knowledge.update.mutationOptions({
      onSuccess: async (updated) => {
        await saved(updated);
        toast.add({
          type: "success",
          title: `${updated.title} saved`,
          description:
            "The AI answers from the new text from the next message.",
        });
      },
    })
  );

  const onError = (failure: Error) => {
    setSubmitError(knowledgeSaveErrorMessage(failure));
  };

  const form = useForm({
    defaultValues:
      document === null
        ? emptyDocument
        : { title: document.title, body: document.body },
    validators: { onChange: knowledgeDocumentFormSchema },
    onSubmit: ({ value, formApi }) => {
      setSubmitError(null);

      if (document === null) {
        create.mutate(value, { onError });

        return;
      }

      update.mutate(
        { ...value, knowledgeDocumentId: document.knowledgeDocumentId },
        {
          onError,
          onSuccess: (next) => {
            formApi.reset({ title: next.title, body: next.body });
          },
        }
      );
    },
  });

  return {
    form,
    isSaving: create.isPending || update.isPending,
    submitError,
  };
};

export type KnowledgeDocumentForm = ReturnType<
  typeof useKnowledgeDocumentForm
>["form"];
