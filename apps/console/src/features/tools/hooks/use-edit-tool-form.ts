import { isDefinedError } from "@orpc/client";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { Tool } from "@tuntas/contracts";
import { useState } from "react";

import { toast } from "@/shared/components/ui/toast";
import { orpc } from "@/shared/lib/orpc";

import { toToolEdit, toToolFormValues } from "../utils/to-new-tool";
import { toolErrorMessage, useToolForm } from "./use-tool-form";

const SUBMIT_FAILED = "We couldn't save the tool. Try again.";

export const useEditToolForm = (tool: Tool) => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const update = useMutation(
    orpc.console.tools.update.mutationOptions({
      onSuccess: async (saved) => {
        await queryClient.invalidateQueries({
          queryKey: orpc.console.tools.list.key(),
        });
        toast.add({ type: "success", title: `${saved.name} saved` });
        await navigate({ to: "/tools" });
      },
    })
  );

  const form = useToolForm(toToolFormValues(tool), (values) => {
    setSubmitError(null);
    update.mutate(toToolEdit(tool.toolId, values), {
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

  return { form, isSaving: update.isPending, submitError };
};
