import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  KnowledgeGapSuggestion,
  QaEntry,
  QaEntryInput,
} from "@tuntas/contracts";
import { useState } from "react";
import { z } from "zod";

import { toast } from "@/shared/components/ui/toast";
import { orpc } from "@/shared/lib/orpc";

import { knowledgeSaveErrorMessage } from "../utils/knowledge-errors";

const QUESTION_MAX_LENGTH = 500;

const ANSWER_MAX_LENGTH = 2000;

const qaEntryFormSchema = z.object({
  question: z
    .string()
    .trim()
    .min(1, "Write the question the way a customer would ask it.")
    .max(
      QUESTION_MAX_LENGTH,
      `Keep it under ${String(QUESTION_MAX_LENGTH)} characters.`
    ),
  answer: z
    .string()
    .trim()
    .min(1, "Write the answer the AI should give.")
    .max(
      ANSWER_MAX_LENGTH,
      `Keep it under ${ANSWER_MAX_LENGTH.toLocaleString("en-US")} characters.`
    ),
});

const emptyEntry: QaEntryInput = { question: "", answer: "" };

export const useQaEntryForm = ({
  entry,
  onSaved,
  prefill = emptyEntry,
  knowledgeGapSuggestionId = null,
}: {
  entry: QaEntry | null;
  onSaved: () => void;
  prefill?: QaEntryInput | undefined;
  knowledgeGapSuggestionId?:
    | KnowledgeGapSuggestion["knowledgeGapSuggestionId"]
    | null;
}) => {
  const queryClient = useQueryClient();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: orpc.console.knowledge.list.key(),
      }),
      knowledgeGapSuggestionId === null
        ? null
        : queryClient.invalidateQueries({
            queryKey: orpc.console.knowledgeGaps.list.key(),
          }),
    ]);
  };

  const create = useMutation(
    orpc.console.qaEntries.create.mutationOptions({ onSuccess: refresh })
  );

  const update = useMutation(
    orpc.console.qaEntries.update.mutationOptions({ onSuccess: refresh })
  );

  const onError = (failure: Error) => {
    setSubmitError(knowledgeSaveErrorMessage(failure));
  };

  const form = useForm({
    defaultValues:
      entry === null
        ? prefill
        : { question: entry.question, answer: entry.answer },
    validators: { onChange: qaEntryFormSchema },
    onSubmit: ({ value, formApi }) => {
      setSubmitError(null);

      const onSuccess = () => {
        toast.add({
          type: "success",
          title: entry === null ? "Q&A entry added" : "Q&A entry saved",
          description: "The AI answers from it from the next message.",
        });

        if (entry === null) {
          formApi.reset(emptyEntry);
        }

        onSaved();
      };

      if (entry === null) {
        create.mutate(
          { ...value, knowledgeGapSuggestionId },
          { onError, onSuccess }
        );

        return;
      }

      update.mutate(
        { ...value, qaEntryId: entry.qaEntryId },
        {
          onError,
          onSuccess: (saved) => {
            formApi.reset({ question: saved.question, answer: saved.answer });
            onSuccess();
          },
        }
      );
    },
  });

  return {
    form,
    isSaving: create.isPending || update.isPending,
    submitError,
    clearSubmitError: () => {
      setSubmitError(null);
    },
  };
};

export type QaEntryForm = ReturnType<typeof useQaEntryForm>["form"];
