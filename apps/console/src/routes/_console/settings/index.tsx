import { createFileRoute } from "@tanstack/react-router";

import { CustomerTextsContainer } from "@/features/customer-texts/containers/customer-texts-container";
import { IdentityEndpointContainer } from "@/features/identity-endpoint/containers/identity-endpoint-container";

const SettingsPage = () => (
  <>
    <div className="flex flex-col gap-1">
      <h1 className="text-title">Settings</h1>
      <p className="text-muted-foreground max-w-2xl">
        How Customers link their accounts, and the texts sent word for word when
        the AI can't answer.
      </p>
    </div>
    <IdentityEndpointContainer />
    <CustomerTextsContainer />
  </>
);

export const Route = createFileRoute("/_console/settings/")({
  component: SettingsPage,
});
