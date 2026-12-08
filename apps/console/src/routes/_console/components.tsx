import { createFileRoute } from "@tanstack/react-router";

import { DataShowcase } from "@/features/design-system/components/data-showcase";
import { FormShowcase } from "@/features/design-system/components/form-showcase";
import { OverlayShowcase } from "@/features/design-system/components/overlay-showcase";
import { StatusShowcase } from "@/features/design-system/components/status-showcase";

const ComponentsPage = () => (
  <>
    <div className="flex flex-col gap-1">
      <h1 className="text-title">Components</h1>
      <p className="text-muted-foreground">
        The console's UI kit in src/shared/components/ui, styled with the Tuntas
        brand tokens.
      </p>
    </div>
    <StatusShowcase />
    <OverlayShowcase />
    <FormShowcase />
    <DataShowcase />
  </>
);

export const Route = createFileRoute("/_console/components")({
  component: ComponentsPage,
});
