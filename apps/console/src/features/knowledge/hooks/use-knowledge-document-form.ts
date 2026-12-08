import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { KnowledgeDocument } from "@tuntas/contracts";
import { z } from "zod";

import { toast } from "@/shared/components/ui/toast";
import { orpc } from "@/shared/lib/orpc";

const knowledgeDocumentFormSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Write at least one section. The AI answers only from this text."),
});

export const useKnowledgeDocumentForm = (document: KnowledgeDocument) => {
  const queryClient = useQueryClient();

  const replace = useMutation(
    orpc.console.knowledge.replace.mutationOptions({
      onSuccess: (saved) => {
        queryClient.setQueryData(orpc.console.knowledge.get.queryKey(), saved);
        toast.add({
          type: "success",
          title: "Knowledge document saved",
          description:
            "The AI answers from the new text from the next message.",
        });
      },
      onError: () => {
        toast.add({
          type: "error",
          title: "We couldn't save the document",
          description: "Your changes are still here. Try saving again.",
        });
      },
    })
  );

  const form = useForm({
    defaultValues: { body: document.body },
    validators: { onChange: knowledgeDocumentFormSchema },
    onSubmit: ({ value, formApi }) => {
      replace.mutate(
        { body: value.body },
        {
          onSuccess: (saved) => {
            formApi.reset({ body: saved.body });
          },
        }
      );
    },
  });

  return { form, isSaving: replace.isPending };
};

export type KnowledgeDocumentForm = ReturnType<
  typeof useKnowledgeDocumentForm
>["form"];
