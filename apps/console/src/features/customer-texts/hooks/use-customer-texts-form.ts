import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CustomerTexts } from "@tuntas/contracts";
import { z } from "zod";

import { toast } from "@/shared/components/ui/toast";
import { orpc } from "@/shared/lib/orpc";

const CUSTOMER_TEXT_MAX_LENGTH = 1000;

const customerText = z
  .string()
  .trim()
  .min(1, "Write the text the Customer reads.")
  .max(
    CUSTOMER_TEXT_MAX_LENGTH,
    `Keep it under ${String(CUSTOMER_TEXT_MAX_LENGTH)} characters.`
  );

const customerTextsFormSchema = z.object({
  delayNotice: customerText,
  aiUnavailableHandover: customerText,
});

export const useCustomerTextsForm = (texts: CustomerTexts) => {
  const queryClient = useQueryClient();

  const replace = useMutation(
    orpc.console.customerTexts.replace.mutationOptions({
      onSuccess: (saved) => {
        queryClient.setQueryData(
          orpc.console.customerTexts.get.queryKey(),
          saved
        );
        toast.add({
          type: "success",
          title: "Customer texts saved",
          description: "Customers get the new texts from the next message.",
        });
      },
      onError: () => {
        toast.add({
          type: "error",
          title: "We couldn't save the texts",
          description: "Your changes are still here. Try saving again.",
        });
      },
    })
  );

  const form = useForm({
    defaultValues: texts,
    validators: { onChange: customerTextsFormSchema },
    onSubmit: ({ value, formApi }) => {
      replace.mutate(value, {
        onSuccess: (saved) => {
          formApi.reset(saved);
        },
      });
    },
  });

  return { form, isSaving: replace.isPending };
};

export type CustomerTextsForm = ReturnType<typeof useCustomerTextsForm>["form"];
