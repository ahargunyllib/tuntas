import { isDefinedError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { IdentityEndpoint, NewIdentityEndpoint } from "@tuntas/contracts";
import { useState } from "react";
import { z } from "zod";

import { toast } from "@/shared/components/ui/toast";
import { orpc } from "@/shared/lib/orpc";

const SECRET_VALUE_MAX_LENGTH = 4096;

const RESERVED_HEADERS = new Set([
  "content-length",
  "content-type",
  "host",
  "idempotency-key",
  "tuntas-customer-ref",
]);

export interface IdentityEndpointFormValues {
  endpoint: string;
  headerName: string;
  headerValue: string;
}

const identityEndpointFormSchema = z
  .object({
    endpoint: z.url({
      protocol: /^https?$/u,
      error:
        "Enter a full address, like https://api.example.com/tuntas/identity.",
    }),
    headerName: z.string().trim(),
    headerValue: z
      .string()
      .max(
        SECRET_VALUE_MAX_LENGTH,
        `Keep it under ${String(SECRET_VALUE_MAX_LENGTH)} characters.`
      ),
  })
  .superRefine(({ headerName, headerValue }, context) => {
    if (headerValue === "") {
      return;
    }

    if (!/^[A-Za-z0-9-]{1,64}$/u.test(headerName)) {
      context.addIssue({
        code: "custom",
        path: ["headerName"],
        message: "Use a header name, like Authorization.",
      });
    } else if (RESERVED_HEADERS.has(headerName.toLowerCase())) {
      context.addIssue({
        code: "custom",
        path: ["headerName"],
        message: "Tuntas sets this header itself.",
      });
    }
  });

export const toNewIdentityEndpoint = ({
  endpoint,
  headerName,
  headerValue,
}: IdentityEndpointFormValues): NewIdentityEndpoint => ({
  endpoint: endpoint.trim(),
  secretHeaders:
    headerValue === "" ? [] : [{ name: headerName.trim(), value: headerValue }],
});

const SUBMIT_FAILED = "We couldn't save the identity endpoint. Try again.";

const definedErrorMessage = (code: string) => {
  switch (code) {
    case "ENDPOINT_NOT_ALLOWED": {
      return "Tuntas only calls public https addresses, not http, localhost, or a private network.";
    }

    case "CREDENTIALS_UNAVAILABLE": {
      return "The server can't store secret headers because TOOL_CREDENTIALS_KEY isn't set. Leave the header empty, or ask whoever runs Tuntas to set the key.";
    }

    default: {
      return SUBMIT_FAILED;
    }
  }
};

export const useIdentityEndpointForm = (current: IdentityEndpoint | null) => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const replace = useMutation(
    orpc.console.identityEndpoint.replace.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: orpc.console.identityEndpoint.get.key(),
        });
        toast.add({
          type: "success",
          title: "Identity endpoint saved",
          description: "Customers can link their accounts from your site now.",
        });
        await navigate({ to: "/settings" });
      },
    })
  );

  const defaultValues: IdentityEndpointFormValues = {
    endpoint: current?.endpoint ?? "https://",
    headerName: current?.credentialHeaderNames[0] ?? "Authorization",
    headerValue: "",
  };

  const form = useForm({
    defaultValues,
    validators: { onChange: identityEndpointFormSchema },
    onSubmit: ({ value }) => {
      setSubmitError(null);
      replace.mutate(toNewIdentityEndpoint(value), {
        onError: (failure) => {
          setSubmitError(
            isDefinedError(failure)
              ? definedErrorMessage(failure.code)
              : SUBMIT_FAILED
          );
        },
      });
    },
  });

  return { form, isSaving: replace.isPending, submitError };
};

export type IdentityEndpointFormApi = ReturnType<
  typeof useIdentityEndpointForm
>["form"];
