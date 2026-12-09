import { useMutation, useQueryClient } from "@tanstack/react-query";

import { toast } from "@/shared/components/ui/toast";
import { orpc } from "@/shared/lib/orpc";

export const useRateReply = (conversationId: string) => {
  const queryClient = useQueryClient();

  return useMutation(
    orpc.console.conversations.rateReply.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: orpc.console.conversations.get.key({
            input: { conversationId },
          }),
        });
      },
      onError: () => {
        toast.add({
          type: "error",
          title: "The rating wasn't saved",
          description: "Check your connection and try again.",
        });
      },
    })
  );
};
