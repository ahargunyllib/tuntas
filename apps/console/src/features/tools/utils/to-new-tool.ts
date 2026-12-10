import type {
  NewTool,
  Tool,
  ToolEdit,
  ToolInputSchema,
} from "@tuntas/contracts";

export const TOOL_FIELD_TYPES = [
  "string",
  "number",
  "integer",
  "boolean",
] as const;

export interface ToolFormValues {
  name: string;
  description: string;
  endpoint: string;
  riskLevel: NewTool["riskLevel"];
  requiresVerifiedIdentity: boolean;
  inputFields: {
    key: string;
    name: string;
    type: (typeof TOOL_FIELD_TYPES)[number];
    description: string;
    required: boolean;
    allowedValues: string;
  }[];
  keepSecretHeaders: boolean;
  secretHeaders: { key: string; name: string; value: string }[];
}

export const emptyInputField = (): ToolFormValues["inputFields"][number] => ({
  key: crypto.randomUUID(),
  name: "",
  type: "string",
  description: "",
  required: true,
  allowedValues: "",
});

export const emptySecretHeader =
  (): ToolFormValues["secretHeaders"][number] => ({
    key: crypto.randomUUID(),
    name: "",
    value: "",
  });

export const emptyToolForm = (): ToolFormValues => ({
  name: "",
  description: "",
  endpoint: "https://",
  riskLevel: "read",
  requiresVerifiedIdentity: false,
  inputFields: [emptyInputField()],
  keepSecretHeaders: false,
  secretHeaders: [],
});

export const splitAllowedValues = (allowedValues: string) =>
  allowedValues
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value !== "");

type ToolField = ToolInputSchema["properties"][string];

const toToolField = ({
  type,
  description,
  allowedValues,
}: ToolFormValues["inputFields"][number]): ToolField => {
  const field: ToolField = { type };
  const trimmedDescription = description.trim();
  const allowed = splitAllowedValues(allowedValues);

  if (trimmedDescription !== "") {
    field.description = trimmedDescription;
  }

  if (type === "string" && allowed.length > 0) {
    field.enum = allowed;
  }

  return field;
};

const toInputSchema = (
  fields: ToolFormValues["inputFields"]
): ToolInputSchema => ({
  type: "object",
  properties: Object.fromEntries(
    fields.map((field) => [field.name.trim(), toToolField(field)])
  ),
  required: fields
    .filter(({ required }) => required)
    .map(({ name }) => name.trim()),
});

const toSecretHeaders = (headers: ToolFormValues["secretHeaders"]) =>
  headers.map(({ name, value }) => ({ name: name.trim(), value }));

const toToolFields = (values: ToolFormValues) => ({
  name: values.name.trim(),
  description: values.description.trim(),
  endpoint: values.endpoint.trim(),
  riskLevel: values.riskLevel,
  requiresVerifiedIdentity: values.requiresVerifiedIdentity,
  inputSchema: toInputSchema(values.inputFields),
});

export const toNewTool = (values: ToolFormValues): NewTool => ({
  ...toToolFields(values),
  secretHeaders: toSecretHeaders(values.secretHeaders),
});

export const toToolEdit = (
  toolId: Tool["toolId"],
  values: ToolFormValues
): ToolEdit => ({
  ...toToolFields(values),
  toolId,
  secretHeaders: values.keepSecretHeaders
    ? { action: "keep" }
    : {
        action: "replace",
        secretHeaders: toSecretHeaders(values.secretHeaders),
      },
});

const toInputField = (
  name: string,
  field: ToolField,
  required: string[]
): ToolFormValues["inputFields"][number] => ({
  key: crypto.randomUUID(),
  name,
  type: field.type,
  description: field.description ?? "",
  required: required.includes(name),
  allowedValues: field.enum?.join(", ") ?? "",
});

export const toToolFormValues = (tool: Tool): ToolFormValues => ({
  name: tool.name,
  description: tool.description,
  endpoint: tool.endpoint,
  riskLevel: tool.riskLevel,
  requiresVerifiedIdentity: tool.requiresVerifiedIdentity,
  inputFields: Object.entries(tool.inputSchema.properties).map(
    ([name, field]) => toInputField(name, field, tool.inputSchema.required)
  ),
  keepSecretHeaders: true,
  secretHeaders: [],
});
