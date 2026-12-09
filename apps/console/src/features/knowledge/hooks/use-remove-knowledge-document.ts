import { useMutation, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/shared/components/ui/toast";
import { orpc } from "@/shared/lib/orpc";

export const useRemoveKnowledgeDocument = (onRemoved?: () => Promise<void>) => {
  const queryClient = useQueryClient();

  const remove = useMutation(
    orpc.console.knowledge.remove.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: orpc.console.knowledge.list.key(),
        });
        await onRemoved?.();
      },
    })
  );

  return {
    removingId: remove.isPending ? remove.variables.knowledgeDocumentId : null,
    removeDocument: (document: {
      knowledgeDocumentId: string;
      title: string;
    }) => {
      remove.mutate(
        { knowledgeDocumentId: document.knowledgeDocumentId },
        {
          onSuccess: () => {
            toast.add({ type: "success", title: `${document.title} removed` });
          },
          onError: () => {
            toast.add({
              type: "error",
              title: `We couldn't remove ${document.title}`,
              description: "Try again.",
            });
          },
        }
      );
    },
  };
};
