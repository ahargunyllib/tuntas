import { useMutation, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/shared/components/ui/toast";
import { orpc } from "@/shared/lib/orpc";

export const useDismissKnowledgeWarning = () => {
  const queryClient = useQueryClient();

  const dismiss = useMutation(
    orpc.console.knowledge.dismissWarning.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: orpc.console.knowledge.list.key(),
        });
      },
    })
  );

  return {
    dismissingId: dismiss.isPending
      ? dismiss.variables.knowledgeWarningId
      : null,
    dismissWarning: (warning: { knowledgeWarningId: string }) => {
      dismiss.mutate(
        { knowledgeWarningId: warning.knowledgeWarningId },
        {
          onSuccess: () => {
            toast.add({
              type: "success",
              title: "Warning dismissed",
              description: "It comes back if that knowledge changes.",
            });
          },
          onError: () => {
            toast.add({
              type: "error",
              title: "We couldn't dismiss the warning",
              description: "Try again.",
            });
          },
        }
      );
    },
  };
};
