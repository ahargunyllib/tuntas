import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { KnowledgeGapSuggestion } from "@tuntas/contracts";

import { toast } from "@/shared/components/ui/toast";
import { orpc } from "@/shared/lib/orpc";

export const useDismissKnowledgeGapSuggestion = () => {
  const queryClient = useQueryClient();

  const dismiss = useMutation(
    orpc.console.knowledgeGaps.dismiss.mutationOptions({
      onSettled: async () => {
        await queryClient.invalidateQueries({
          queryKey: orpc.console.knowledgeGaps.list.key(),
        });
      },
    })
  );

  return {
    dismissingId: dismiss.isPending
      ? dismiss.variables.knowledgeGapSuggestionId
      : null,
    dismissSuggestion: ({
      knowledgeGapSuggestionId,
    }: Pick<KnowledgeGapSuggestion, "knowledgeGapSuggestionId">) => {
      dismiss.mutate(
        { knowledgeGapSuggestionId },
        {
          onSuccess: () => {
            toast.add({
              type: "success",
              title: "Suggestion dismissed",
              description: "It comes back if new Tickets ask the same thing.",
            });
          },
          onError: () => {
            toast.add({
              type: "error",
              title: "We couldn't dismiss the suggestion",
              description: "Try again.",
            });
          },
        }
      );
    },
  };
};
