import { FieldErrors, isFieldInvalid } from "@/shared/components/field-errors";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/shared/components/ui/field";
import { Spinner } from "@/shared/components/ui/spinner";
import { Textarea } from "@/shared/components/ui/textarea";

import type { CustomerTextsForm } from "../hooks/use-customer-texts-form";

const formId = "customer-texts-form";

const fields = [
  {
    name: "delayNotice",
    label: "Delay notice",
    description:
      "Sent once when the AI's answer fails and it tries again in a moment.",
  },
  {
    name: "aiUnavailableHandover",
    label: "Handover when the AI is unavailable",
    description:
      "Sent when the AI keeps failing and an Operator takes over the Conversation.",
  },
] as const;

export const CustomerTextsEditor = ({
  form,
  isSaving,
}: {
  form: CustomerTextsForm;
  isSaving: boolean;
}) => (
  <Card>
    <CardHeader>
      <CardTitle>Customer texts</CardTitle>
      <CardDescription>
        The AI writes its own replies in the Customer's language. These two
        texts are sent word for word.
      </CardDescription>
    </CardHeader>
    <CardContent>
      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <FieldGroup>
          {fields.map(({ name, label, description }) => (
            <form.Field key={name} name={name}>
              {(field) => (
                <Field data-invalid={isFieldInvalid(field)}>
                  <FieldLabel htmlFor={field.name}>{label}</FieldLabel>
                  <Textarea
                    aria-invalid={isFieldInvalid(field)}
                    className="min-h-20"
                    id={field.name}
                    name={field.name}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      field.handleChange(event.target.value);
                    }}
                    value={field.state.value}
                  />
                  <FieldDescription>{description}</FieldDescription>
                  <FieldErrors field={field} />
                </Field>
              )}
            </form.Field>
          ))}
        </FieldGroup>
      </form>
    </CardContent>
    <CardFooter className="justify-end gap-2">
      <form.Subscribe selector={(state) => state.isDirty}>
        {(isDirty) => (
          <>
            <Button
              disabled={!isDirty || isSaving}
              onClick={() => {
                form.reset();
              }}
              variant="ghost"
            >
              Discard changes
            </Button>
            <Button disabled={!isDirty || isSaving} form={formId} type="submit">
              {isSaving ? <Spinner data-icon="inline-start" /> : null}
              Save texts
            </Button>
          </>
        )}
      </form.Subscribe>
    </CardFooter>
  </Card>
);
