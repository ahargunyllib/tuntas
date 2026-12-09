import { useQuery } from "@tanstack/react-query";
import type { OnboardingAnswers } from "@tuntas/contracts";

import { LoadError, LoadingState } from "@/shared/components/query-state";
import { orpc } from "@/shared/lib/orpc";

import { OnboardingForm } from "../components/onboarding-form";
import { useOnboardingForm } from "../hooks/use-onboarding-form";

const OnboardingFormContainer = ({
  answers,
  hasDocument,
}: {
  answers: OnboardingAnswers;
  hasDocument: boolean;
}) => {
  const { form, isSaving, submitError } = useOnboardingForm(answers);

  return (
    <OnboardingForm
      form={form}
      hasDocument={hasDocument}
      isSaving={isSaving}
      submitError={submitError}
    />
  );
};

export const OnboardingContainer = () => {
  const onboarding = useQuery(orpc.console.onboarding.get.queryOptions());

  if (onboarding.isPending) {
    return <LoadingState label="Loading your answers…" />;
  }

  if (onboarding.isError) {
    return <LoadError title="We couldn't load your answers" />;
  }

  return (
    <OnboardingFormContainer
      answers={onboarding.data.answers}
      hasDocument={onboarding.data.knowledgeDocumentId !== null}
    />
  );
};
