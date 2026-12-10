import { useForm } from "@tanstack/react-form";
import { TOOL_RISK_LEVELS } from "@tuntas/contracts";
import { z } from "zod";

import { TOOL_FIELD_TYPES } from "../utils/to-new-tool";
import type { ToolFormValues } from "../utils/to-new-tool";

const DESCRIPTION_MAX_LENGTH = 1000;
const FIELD_DESCRIPTION_MAX_LENGTH = 500;
const SECRET_VALUE_MAX_LENGTH = 4096;
const MAX_SECRET_HEADERS = 10;

const RESERVED_HEADERS = new Set([
  "content-length",
  "content-type",
  "host",
  "idempotency-key",
  "tuntas-customer-ref",
]);

const hasUniqueNames = (items: { name: string }[]) => {
  const names = items.map(({ name }) => name.trim().toLowerCase());

  return new Set(names).size === names.length;
};

const inputFieldSchema = z.object({
  key: z.string(),
  name: z
    .string()
    .trim()
    .regex(
      /^[A-Za-z_][A-Za-z0-9_]{0,63}$/u,
      "Use letters, digits, and underscores, like orderNumber."
    ),
  type: z.enum(TOOL_FIELD_TYPES),
  description: z
    .string()
    .trim()
    .max(
      FIELD_DESCRIPTION_MAX_LENGTH,
      `Keep it under ${String(FIELD_DESCRIPTION_MAX_LENGTH)} characters.`
    ),
  required: z.boolean(),
  allowedValues: z.string(),
});

const secretHeaderSchema = z.object({
  key: z.string(),
  name: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{1,64}$/u, "Use a header name, like Authorization.")
    .refine(
      (name) => !RESERVED_HEADERS.has(name.toLowerCase()),
      "Tuntas sets this header itself."
    ),
  value: z
    .string()
    .min(1, "Enter the header's value.")
    .max(
      SECRET_VALUE_MAX_LENGTH,
      `Keep it under ${String(SECRET_VALUE_MAX_LENGTH)} characters.`
    ),
});

const toolFormSchema = z.object({
  name: z
    .string()
    .trim()
    .regex(
      /^[a-z][a-z0-9_]{0,63}$/u,
      "Use lowercase letters, digits, and underscores, like get_order_status."
    ),
  description: z
    .string()
    .trim()
    .min(1, "Tell the AI what the tool does and when to use it.")
    .max(
      DESCRIPTION_MAX_LENGTH,
      `Keep it under ${String(DESCRIPTION_MAX_LENGTH)} characters.`
    ),
  endpoint: z.url({
    protocol: /^https?$/u,
    error: "Enter a full address, like https://api.example.com/orders.",
  }),
  riskLevel: z.enum(TOOL_RISK_LEVELS),
  requiresVerifiedIdentity: z.boolean(),
  keepSecretHeaders: z.boolean(),
  inputFields: z
    .array(inputFieldSchema)
    .refine(hasUniqueNames, "Give each input field its own name."),
  secretHeaders: z
    .array(secretHeaderSchema)
    .max(
      MAX_SECRET_HEADERS,
      `Add at most ${String(MAX_SECRET_HEADERS)} headers.`
    )
    .refine(hasUniqueNames, "Give each header its own name."),
});

export const toolErrorMessage = (
  code: string,
  message: string,
  name: string,
  fallback: string
): string => {
  switch (code) {
    case "TOOL_NOT_FOUND": {
      return "This tool no longer exists. It may have been deleted.";
    }

    case "TOOL_NAME_TAKEN": {
      return `This Business already has a tool named ${name}. Pick another name.`;
    }

    case "TOOL_ENDPOINT_NOT_ALLOWED": {
      return `${message}. Use a public https address.`;
    }

    case "TOOL_CREDENTIALS_UNAVAILABLE": {
      return "The server can't store secret headers because TOOL_CREDENTIALS_KEY isn't set. Remove the headers, or ask whoever runs Tuntas to set the key.";
    }

    default: {
      return fallback;
    }
  }
};

export const useToolForm = (
  defaultValues: ToolFormValues,
  submit: (values: ToolFormValues) => void
) =>
  useForm({
    defaultValues,
    validators: { onChange: toolFormSchema },
    onSubmit: ({ value }) => {
      submit(value);
    },
  });

export type ToolForm = ReturnType<typeof useToolForm>;
