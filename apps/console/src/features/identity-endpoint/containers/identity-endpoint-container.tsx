import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { LoadError, LoadingState } from "@/shared/components/query-state";
import { toast } from "@/shared/components/ui/toast";
import { orpc } from "@/shared/lib/orpc";

import { IdentityEndpointCard } from "../components/identity-endpoint-card";

export const IdentityEndpointContainer = () => {
  const queryClient = useQueryClient();

  const identityEndpoint = useQuery(
    orpc.console.identityEndpoint.get.queryOptions()
  );

  const remove = useMutation(
    orpc.console.identityEndpoint.remove.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: orpc.console.identityEndpoint.get.key(),
        });
        toast.add({ type: "success", title: "Identity endpoint removed" });
      },
      onError: () => {
        toast.add({
          type: "error",
          title: "We couldn't remove the identity endpoint",
          description: "Try again.",
        });
      },
    })
  );

  if (identityEndpoint.isPending) {
    return <LoadingState label="Loading the identity endpoint…" />;
  }

  if (identityEndpoint.isError) {
    return <LoadError title="We couldn't load the identity endpoint" />;
  }

  return (
    <IdentityEndpointCard
      identityEndpoint={identityEndpoint.data}
      isRemoving={remove.isPending}
      onRemove={() => {
        remove.mutate({});
      }}
    />
  );
};
