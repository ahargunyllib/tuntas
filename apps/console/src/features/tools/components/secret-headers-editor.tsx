import { PlusIcon, Trash2Icon } from "lucide-react";

import { FieldErrors, isFieldInvalid } from "@/shared/components/field-errors";
import { Button } from "@/shared/components/ui/button";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/shared/components/ui/field";
import { Input } from "@/shared/components/ui/input";
import { Switch } from "@/shared/components/ui/switch";

import type { ToolForm } from "../hooks/use-tool-form";
import { emptySecretHeader } from "../utils/to-new-tool";

const SecretHeaderRow = ({
  form,
  index,
  onRemove,
}: {
  form: ToolForm;
  index: number;
  onRemove: () => void;
}) => (
  <div className="flex flex-wrap items-start gap-3">
    <form.Field name={`secretHeaders[${index}].name`}>
      {(field) => (
        <Field className="min-w-40 flex-1" data-invalid={isFieldInvalid(field)}>
          <FieldLabel htmlFor={field.name}>Header</FieldLabel>
          <Input
            aria-invalid={isFieldInvalid(field)}
            autoComplete="off"
            className="font-mono"
            id={field.name}
            name={field.name}
            onBlur={field.handleBlur}
            onChange={(event) => {
              field.handleChange(event.target.value);
            }}
            placeholder="Authorization"
            value={field.state.value}
          />
          <FieldErrors field={field} />
        </Field>
      )}
    </form.Field>
    <form.Field name={`secretHeaders[${index}].value`}>
      {(field) => (
        <Field className="min-w-40 flex-2" data-invalid={isFieldInvalid(field)}>
          <FieldLabel htmlFor={field.name}>Value</FieldLabel>
          <Input
            aria-invalid={isFieldInvalid(field)}
            autoComplete="new-password"
            className="font-mono"
            id={field.name}
            name={field.name}
            onBlur={field.handleBlur}
            onChange={(event) => {
              field.handleChange(event.target.value);
            }}
            placeholder="Bearer …"
            type="password"
            value={field.state.value}
          />
          <FieldErrors field={field} />
        </Field>
      )}
    </form.Field>
    <Button
      aria-label={`Remove header ${String(index + 1)}`}
      className="mt-6"
      onClick={onRemove}
      size="icon"
      type="button"
      variant="ghost"
    >
      <Trash2Icon />
    </Button>
  </div>
);

const HeaderRows = ({ form }: { form: ToolForm }) => (
  <form.Field mode="array" name="secretHeaders">
    {(headers) => (
      <>
        {headers.state.value.length > 0 ? (
          <FieldGroup className="gap-3">
            {headers.state.value.map(({ key }, index) => (
              <SecretHeaderRow
                form={form}
                index={index}
                key={key}
                onRemove={() => {
                  headers.removeValue(index);
                }}
              />
            ))}
          </FieldGroup>
        ) : null}
        <FieldErrors field={headers} />
        <Button
          className="w-fit"
          onClick={() => {
            headers.pushValue(emptySecretHeader());
          }}
          type="button"
          variant="outline"
        >
          <PlusIcon data-icon="inline-start" />
          Add header
        </Button>
      </>
    )}
  </form.Field>
);

const storedHeadersDescription = (storedHeaderNames: string[]) =>
  storedHeaderNames.length === 0
    ? "This tool has no secret headers. Turn this on to add some."
    : `Stored: ${storedHeaderNames.join(", ")}. Turn this on to enter them again. Leave no headers to remove them.`;

const ReplaceStoredHeaders = ({
  form,
  storedHeaderNames,
}: {
  form: ToolForm;
  storedHeaderNames: string[];
}) => (
  <form.Field name="keepSecretHeaders">
    {(keep) => (
      <>
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor={keep.name}>
              Replace the secret headers
            </FieldLabel>
            <FieldDescription>
              {storedHeadersDescription(storedHeaderNames)}
            </FieldDescription>
          </FieldContent>
          <Switch
            checked={!keep.state.value}
            id={keep.name}
            name={keep.name}
            onCheckedChange={(replace) => {
              keep.handleChange(!replace);
            }}
          />
        </Field>
        {keep.state.value ? null : <HeaderRows form={form} />}
      </>
    )}
  </form.Field>
);

export const SecretHeadersEditor = ({
  form,
  storedHeaderNames,
}: {
  form: ToolForm;
  storedHeaderNames: string[] | null;
}) => (
  <FieldSet>
    <FieldLegend>Secret headers</FieldLegend>
    <FieldDescription>
      Sent with every call, such as an API key. Tuntas stores them encrypted and
      never shows the values again.
    </FieldDescription>
    {storedHeaderNames === null ? (
      <HeaderRows form={form} />
    ) : (
      <ReplaceStoredHeaders form={form} storedHeaderNames={storedHeaderNames} />
    )}
  </FieldSet>
);
