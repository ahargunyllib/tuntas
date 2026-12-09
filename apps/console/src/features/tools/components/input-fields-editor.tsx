import { PlusIcon, Trash2Icon } from "lucide-react";

import { FieldErrors, isFieldInvalid } from "@/shared/components/field-errors";
import { Button } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/shared/components/ui/field";
import { Input } from "@/shared/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";

import type { RegisterToolForm } from "../hooks/use-register-tool-form";
import { emptyInputField, TOOL_FIELD_TYPES } from "../utils/to-new-tool";

const fieldTypes = TOOL_FIELD_TYPES.map((type) => ({
  value: type,
  label: {
    string: "Text",
    number: "Number",
    integer: "Whole number",
    boolean: "Yes or no",
  }[type],
}));

const InputFieldRow = ({
  form,
  index,
  onRemove,
}: {
  form: RegisterToolForm;
  index: number;
  onRemove: () => void;
}) => (
  <div className="bg-surface-sunken/40 flex flex-col gap-3 rounded-md border p-3">
    <div className="flex flex-wrap items-start gap-3">
      <form.Field name={`inputFields[${index}].name`}>
        {(field) => (
          <Field
            className="min-w-40 flex-1"
            data-invalid={isFieldInvalid(field)}
          >
            <FieldLabel htmlFor={field.name}>Name</FieldLabel>
            <Input
              aria-invalid={isFieldInvalid(field)}
              className="font-mono"
              id={field.name}
              name={field.name}
              onBlur={field.handleBlur}
              onChange={(event) => {
                field.handleChange(event.target.value);
              }}
              placeholder="orderNumber"
              value={field.state.value}
            />
            <FieldErrors field={field} />
          </Field>
        )}
      </form.Field>
      <form.Field name={`inputFields[${index}].type`}>
        {(field) => (
          <Field className="w-40">
            <FieldLabel htmlFor={field.name}>Type</FieldLabel>
            <Select
              items={fieldTypes}
              name={field.name}
              onValueChange={(value) => {
                const type = fieldTypes.find(
                  (candidate) => candidate.value === value
                );

                if (type) {
                  field.handleChange(type.value);
                }
              }}
              value={field.state.value}
            >
              <SelectTrigger className="w-full" id={field.name}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {fieldTypes.map((type) => (
                  <SelectItem key={type.value} value={type.value}>
                    {type.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
      </form.Field>
      <form.Field name={`inputFields[${index}].required`}>
        {(field) => (
          <Field className="w-fit self-end pb-2" orientation="horizontal">
            <Checkbox
              checked={field.state.value}
              id={field.name}
              name={field.name}
              onCheckedChange={(checked) => {
                field.handleChange(checked);
              }}
            />
            <FieldLabel className="font-normal" htmlFor={field.name}>
              Required
            </FieldLabel>
          </Field>
        )}
      </form.Field>
      <Button
        aria-label={`Remove input field ${String(index + 1)}`}
        className="self-end"
        onClick={onRemove}
        size="icon"
        type="button"
        variant="ghost"
      >
        <Trash2Icon />
      </Button>
    </div>
    <form.Field name={`inputFields[${index}].description`}>
      {(field) => (
        <Field data-invalid={isFieldInvalid(field)}>
          <FieldLabel htmlFor={field.name}>Description</FieldLabel>
          <Input
            aria-invalid={isFieldInvalid(field)}
            id={field.name}
            name={field.name}
            onBlur={field.handleBlur}
            onChange={(event) => {
              field.handleChange(event.target.value);
            }}
            placeholder="Like KN-20431"
            value={field.state.value}
          />
          <FieldErrors field={field} />
        </Field>
      )}
    </form.Field>
    <form.Subscribe selector={(state) => state.values.inputFields[index]?.type}>
      {(type) =>
        type === "string" ? (
          <form.Field name={`inputFields[${index}].allowedValues`}>
            {(field) => (
              <Field>
                <FieldLabel htmlFor={field.name}>Allowed values</FieldLabel>
                <Input
                  className="font-mono"
                  id={field.name}
                  name={field.name}
                  onBlur={field.handleBlur}
                  onChange={(event) => {
                    field.handleChange(event.target.value);
                  }}
                  placeholder="damaged, wrong_item, late"
                  value={field.state.value}
                />
                <FieldDescription>
                  Optional. Separate them with commas. Leave it empty to accept
                  any text.
                </FieldDescription>
              </Field>
            )}
          </form.Field>
        ) : null
      }
    </form.Subscribe>
  </div>
);

export const InputFieldsEditor = ({ form }: { form: RegisterToolForm }) => (
  <form.Field mode="array" name="inputFields">
    {(fields) => (
      <FieldSet>
        <FieldLegend>Input</FieldLegend>
        <FieldDescription>
          What the AI fills in when it calls the tool. Tuntas checks the input
          against these fields before it sends anything.
        </FieldDescription>
        <FieldGroup className="gap-3">
          {fields.state.value.map(({ key }, index) => (
            <InputFieldRow
              form={form}
              key={key}
              index={index}
              onRemove={() => {
                fields.removeValue(index);
              }}
            />
          ))}
        </FieldGroup>
        <FieldErrors field={fields} />
        <Button
          className="w-fit"
          onClick={() => {
            fields.pushValue(emptyInputField());
          }}
          type="button"
          variant="outline"
        >
          <PlusIcon data-icon="inline-start" />
          Add input field
        </Button>
      </FieldSet>
    )}
  </form.Field>
);
