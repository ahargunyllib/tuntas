import { createFileRoute } from "@tanstack/react-router";

import { IdentityEndpointFormContainer } from "@/features/identity-endpoint/containers/identity-endpoint-form-container";

const IdentityEndpointPage = () => (
  <>
    <div className="flex flex-col gap-1">
      <h1 className="text-title">Identity endpoint</h1>
      <p className="text-muted-foreground max-w-2xl">
        Where Tuntas checks the one-time link a Customer opens to link their
        Telegram account to their account on your site.
      </p>
    </div>
    <IdentityEndpointFormContainer />
  </>
);

export const Route = createFileRoute("/_console/settings/identity")({
  component: IdentityEndpointPage,
});
