import { useMutation, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/shared/components/ui/toast";
import { orpc } from "@/shared/lib/orpc";

import { findKnowledgeGapsErrorMessage } from "../utils/knowledge-gaps";

export const useFindKnowledgeGaps = () => {
  const queryClient = useQueryClient();

  const find = useMutation(
    orpc.console.knowledgeGaps.find.mutationOptions({
      onSettled: async () => {
        await queryClient.invalidateQueries({
          queryKey: orpc.console.knowledgeGaps.list.key(),
        });
      },
    })
  );

  return {
    isFinding: find.isPending,
    findKnowledgeGaps: () => {
      find.mutate(undefined, {
        onSuccess: ({ outcome }) => {
          if (outcome === "nothing_new") {
            toast.add({
              type: "info",
              title: "No new escalated Tickets",
              description:
                "Nothing was escalated for missing knowledge since the last search.",
            });
          }
        },
        onError: (failure) => {
          toast.add({
            type: "error",
            title: "We couldn't find suggestions",
            description: findKnowledgeGapsErrorMessage(failure),
          });
        },
      });
    },
  };
};
