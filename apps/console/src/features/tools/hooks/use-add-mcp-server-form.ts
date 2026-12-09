import { isDefinedError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import type { NewMcpServer } from "@tuntas/contracts";
import { useState } from "react";
import { z } from "zod";

import { toast } from "@/shared/components/ui/toast";
import { orpc } from "@/shared/lib/orpc";

import { syncSummary } from "../utils/mcp-tools";

const NAME_MAX_LENGTH = 100;
const SECRET_VALUE_MAX_LENGTH = 4096;

const RESERVED_HEADERS = new Set([
  "content-length",
  "content-type",
  "host",
  "idempotency-key",
  "tuntas-customer-ref",
]);

export interface McpServerFormValues {
  name: string;
  url: string;
  headerName: string;
  headerValue: string;
}

const mcpServerFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Name the server, like Loyalty program.")
      .max(
        NAME_MAX_LENGTH,
        `Keep it under ${String(NAME_MAX_LENGTH)} characters.`
      ),
    url: z.url({
      protocol: /^https?$/u,
      error: "Enter a full address, like https://api.example.com/mcp.",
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

export const toNewMcpServer = ({
  name,
  url,
  headerName,
  headerValue,
}: McpServerFormValues): NewMcpServer => ({
  name: name.trim(),
  url: url.trim(),
  secretHeaders:
    headerValue === "" ? [] : [{ name: headerName.trim(), value: headerValue }],
});

const SUBMIT_FAILED = "We couldn't add the MCP server. Try again.";

const definedErrorMessage = (code: string, message: string, name: string) => {
  switch (code) {
    case "MCP_SERVER_NAME_TAKEN": {
      return `This Business already has an MCP server named ${name}. Pick another name.`;
    }

    case "MCP_SERVER_UNREACHABLE": {
      return `${message}. Check that the server is running, speaks MCP over Streamable HTTP, and accepts the secret header.`;
    }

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

export const useAddMcpServerForm = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const add = useMutation(
    orpc.console.mcpServers.add.mutationOptions({
      onSuccess: async ({ server, sync }) => {
        await queryClient.invalidateQueries({
          queryKey: orpc.console.mcpServers.list.key(),
        });
        toast.add({
          type: "success",
          title: `${server.name} added`,
          description: syncSummary(sync),
        });
        await navigate({ to: "/tools" });
      },
    })
  );

  const defaultValues: McpServerFormValues = {
    name: "",
    url: "https://",
    headerName: "Authorization",
    headerValue: "",
  };

  const form = useForm({
    defaultValues,
    validators: { onChange: mcpServerFormSchema },
    onSubmit: ({ value }) => {
      setSubmitError(null);
      add.mutate(toNewMcpServer(value), {
        onError: (failure) => {
          setSubmitError(
            isDefinedError(failure)
              ? definedErrorMessage(
                  failure.code,
                  failure.message,
                  value.name.trim()
                )
              : SUBMIT_FAILED
          );
        },
      });
    },
  });

  return { form, isSaving: add.isPending, submitError };
};

export type AddMcpServerFormApi = ReturnType<
  typeof useAddMcpServerForm
>["form"];
