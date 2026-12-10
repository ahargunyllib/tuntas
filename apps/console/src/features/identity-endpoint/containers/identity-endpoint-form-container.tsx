import { useQuery } from "@tanstack/react-query";
import type { IdentityEndpoint } from "@tuntas/contracts";

import { LoadError, LoadingState } from "@/shared/components/query-state";
import { orpc } from "@/shared/lib/orpc";

import { IdentityEndpointForm } from "../components/identity-endpoint-form";
import { useIdentityEndpointForm } from "../hooks/use-identity-endpoint-form";

const EditIdentityEndpoint = ({
  current,
}: {
  current: IdentityEndpoint | null;
}) => {
  const { form, isSaving, submitError } = useIdentityEndpointForm(current);

  return (
    <IdentityEndpointForm
      form={form}
      hasStoredHeader={(current?.credentialHeaderNames.length ?? 0) > 0}
      isSaving={isSaving}
      submitError={submitError}
    />
  );
};

export const IdentityEndpointFormContainer = () => {
  const identityEndpoint = useQuery(
    orpc.console.identityEndpoint.get.queryOptions()
  );

  if (identityEndpoint.isPending) {
    return <LoadingState label="Loading the identity endpoint…" />;
  }

  if (identityEndpoint.isError) {
    return <LoadError title="We couldn't load the identity endpoint" />;
  }

  return <EditIdentityEndpoint current={identityEndpoint.data} />;
};
