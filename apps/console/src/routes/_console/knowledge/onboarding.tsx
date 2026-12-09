import { createFileRoute } from "@tanstack/react-router";

import { OnboardingContainer } from "@/features/knowledge/containers/onboarding-container";

const OnboardingPage = () => (
  <>
    <div className="flex flex-col gap-1">
      <h1 className="text-title">Business basics</h1>
      <p className="text-muted-foreground max-w-2xl">
        A few questions customers ask every business. Answer them once, and the
        AI can answer them for you.
      </p>
    </div>
    <OnboardingContainer />
  </>
);

export const Route = createFileRoute("/_console/knowledge/onboarding")({
  component: OnboardingPage,
});
