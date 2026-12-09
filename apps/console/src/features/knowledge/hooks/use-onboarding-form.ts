import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { OnboardingAnswers } from "@tuntas/contracts";
import { useState } from "react";
import { z } from "zod";

import { toast } from "@/shared/components/ui/toast";
import { orpc } from "@/shared/lib/orpc";

import { knowledgeSaveErrorMessage } from "../utils/knowledge-errors";
import { ONBOARDING_ANSWER_MAX_LENGTH } from "../utils/onboarding-questions";

const answerSchema = z
  .string()
  .max(
    ONBOARDING_ANSWER_MAX_LENGTH,
    `Keep it under ${ONBOARDING_ANSWER_MAX_LENGTH.toLocaleString("en-US")} characters.`
  );

const onboardingFormSchema = z
  .object({
    openingHours: answerSchema,
    contact: answerSchema,
    returnsAndCancellations: answerSchema,
    delivery: answerSchema,
    payment: answerSchema,
  })
  .refine(
    (answers) =>
      Object.values(answers).some((answer) => answer.trim().length > 0),
    "Answer at least one question."
  );

type OnboardingFormValues = z.infer<typeof onboardingFormSchema>;

const formValuesOf = (answers: OnboardingAnswers): OnboardingFormValues => ({
  openingHours: answers.openingHours ?? "",
  contact: answers.contact ?? "",
  returnsAndCancellations: answers.returnsAndCancellations ?? "",
  delivery: answers.delivery ?? "",
  payment: answers.payment ?? "",
});

export const useOnboardingForm = (answers: OnboardingAnswers) => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const save = useMutation(
    orpc.console.onboarding.save.mutationOptions({
      onSuccess: async (document) => {
        queryClient.setQueryData(
          orpc.console.knowledge.get.queryKey({
            input: { knowledgeDocumentId: document.knowledgeDocumentId },
          }),
          document
        );
        await queryClient.invalidateQueries({
          queryKey: orpc.console.knowledge.list.key(),
        });
        await queryClient.invalidateQueries({
          queryKey: orpc.console.onboarding.get.key(),
        });
        toast.add({
          type: "success",
          title: "Business basics saved",
          description: "The AI answers from them from the next message.",
        });
        await navigate({ to: "/knowledge" });
      },
      onError: (failure) => {
        setSubmitError(knowledgeSaveErrorMessage(failure));
      },
    })
  );

  const form = useForm({
    defaultValues: formValuesOf(answers),
    validators: { onSubmit: onboardingFormSchema },
    onSubmit: ({ value }) => {
      setSubmitError(null);
      save.mutate(value);
    },
  });

  return { form, isSaving: save.isPending, submitError };
};

export type OnboardingForm = ReturnType<typeof useOnboardingForm>["form"];
