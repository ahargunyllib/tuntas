import { isDefinedError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { toast } from "@/shared/components/ui/toast";
import { orpc } from "@/shared/lib/orpc";

import { aiUseOf } from "../utils/risk-levels";
import { emptyToolForm, toNewTool } from "../utils/to-new-tool";
import { toolErrorMessage, useToolForm } from "./use-tool-form";

const SUBMIT_FAILED = "We couldn't register the tool. Try again.";

export const useRegisterToolForm = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const create = useMutation(
    orpc.console.tools.create.mutationOptions({
      onSuccess: async (tool) => {
        await queryClient.invalidateQueries({
          queryKey: orpc.console.tools.list.key(),
        });
        toast.add({
          type: "success",
          title: `${tool.name} registered`,
          description: aiUseOf(tool).registered,
        });
        await navigate({ to: "/tools" });
      },
    })
  );

  const form = useToolForm(emptyToolForm(), (values) => {
    setSubmitError(null);
    create.mutate(toNewTool(values), {
      onError: (failure) => {
        setSubmitError(
          isDefinedError(failure)
            ? toolErrorMessage(
                failure.code,
                failure.message,
                values.name.trim(),
                SUBMIT_FAILED
              )
            : SUBMIT_FAILED
        );
      },
    });
  });

  return { form, isSaving: create.isPending, submitError };
};
