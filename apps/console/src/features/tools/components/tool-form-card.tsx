import { Link } from "@tanstack/react-router";
import { CircleAlertIcon } from "lucide-react";

import { FieldErrors, isFieldInvalid } from "@/shared/components/field-errors";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/shared/components/ui/alert";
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
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
  FieldTitle,
} from "@/shared/components/ui/field";
import { Input } from "@/shared/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/shared/components/ui/radio-group";
import { Spinner } from "@/shared/components/ui/spinner";
import { Switch } from "@/shared/components/ui/switch";
import { Textarea } from "@/shared/components/ui/textarea";

import type { ToolForm } from "../hooks/use-tool-form";
import { riskLevels } from "../utils/risk-levels";
import { InputFieldsEditor } from "./input-fields-editor";
import { SecretHeadersEditor } from "./secret-headers-editor";

const formId = "tool-form";

export type ToolFormMode =
  | { kind: "register" }
  | { kind: "edit"; storedHeaderNames: string[] };

const COPY = {
  register: {
    title: "New tool",
    description:
      "A tool is an endpoint in your own system that the AI can call during a Conversation.",
    submit: "Register tool",
    failed: "The tool wasn't registered",
  },
  edit: {
    title: "Edit tool",
    description: "The AI uses your changes from its next call.",
    submit: "Save changes",
    failed: "The changes weren't saved",
  },
} as const;

const ToolBasics = ({ form }: { form: ToolForm }) => (
  <FieldGroup>
    <form.Field name="name">
      {(field) => (
        <Field data-invalid={isFieldInvalid(field)}>
          <FieldLabel htmlFor={field.name}>Name</FieldLabel>
          <Input
            aria-invalid={isFieldInvalid(field)}
            autoComplete="off"
            className="max-w-sm font-mono"
            id={field.name}
            name={field.name}
            onBlur={field.handleBlur}
            onChange={(event) => {
              field.handleChange(event.target.value);
            }}
            placeholder="get_order_status"
            value={field.state.value}
          />
          <FieldDescription>
            Lowercase letters, digits, and underscores. The AI sees this name.
          </FieldDescription>
          <FieldErrors field={field} />
        </Field>
      )}
    </form.Field>
    <form.Field name="description">
      {(field) => (
        <Field data-invalid={isFieldInvalid(field)}>
          <FieldLabel htmlFor={field.name}>Description</FieldLabel>
          <Textarea
            aria-invalid={isFieldInvalid(field)}
            className="min-h-20"
            id={field.name}
            name={field.name}
            onBlur={field.handleBlur}
            onChange={(event) => {
              field.handleChange(event.target.value);
            }}
            placeholder="Looks up an order's payment, shipping status, and tracking number."
            value={field.state.value}
          />
          <FieldDescription>
            What the tool does and when to use it. The AI reads this to decide
            whether to call it.
          </FieldDescription>
          <FieldErrors field={field} />
        </Field>
      )}
    </form.Field>
    <form.Field name="endpoint">
      {(field) => (
        <Field data-invalid={isFieldInvalid(field)}>
          <FieldLabel htmlFor={field.name}>Endpoint</FieldLabel>
          <Input
            aria-invalid={isFieldInvalid(field)}
            className="font-mono"
            id={field.name}
            inputMode="url"
            name={field.name}
            onBlur={field.handleBlur}
            onChange={(event) => {
              field.handleChange(event.target.value);
            }}
            placeholder="https://api.example.com/orders/status"
            value={field.state.value}
          />
          <FieldDescription>
            A public https address. Tuntas sends the input as JSON in a POST
            request and gives the response to the AI.
          </FieldDescription>
          <FieldErrors field={field} />
        </Field>
      )}
    </form.Field>
  </FieldGroup>
);

const ToolRisk = ({ form }: { form: ToolForm }) => (
  <FieldGroup>
    <form.Field name="riskLevel">
      {(field) => (
        <FieldSet>
          <FieldLegend variant="label">Risk level</FieldLegend>
          <RadioGroup
            name={field.name}
            onValueChange={(value) => {
              const level = riskLevels.find(
                (candidate) => candidate.value === value
              );

              if (level) {
                field.handleChange(level.value);
              }
            }}
            value={field.state.value}
          >
            {riskLevels.map((level) => (
              <FieldLabel htmlFor={`risk-${level.value}`} key={level.value}>
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldTitle>{level.title}</FieldTitle>
                    <FieldDescription>{level.description}</FieldDescription>
                  </FieldContent>
                  <RadioGroupItem
                    id={`risk-${level.value}`}
                    value={level.value}
                  />
                </Field>
              </FieldLabel>
            ))}
          </RadioGroup>
        </FieldSet>
      )}
    </form.Field>
    <form.Field name="requiresVerifiedIdentity">
      {(field) => (
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor={field.name}>
              Needs a verified Customer identity
            </FieldLabel>
            <FieldDescription>
              Turn this on for tools that read or change personal data. The AI
              calls them only for a Customer who linked their account through
              your identity endpoint, and sends your customer reference in the
              Tuntas-Customer-Ref header.
            </FieldDescription>
          </FieldContent>
          <Switch
            checked={field.state.value}
            id={field.name}
            name={field.name}
            onCheckedChange={field.handleChange}
          />
        </Field>
      )}
    </form.Field>
  </FieldGroup>
);

export const ToolFormCard = ({
  form,
  mode,
  isSaving,
  submitError,
}: {
  form: ToolForm;
  mode: ToolFormMode;
  isSaving: boolean;
  submitError: string | null;
}) => {
  const copy = COPY[mode.kind];

  return (
    <Card className="max-w-3xl">
      <CardHeader>
        <CardTitle>{copy.title}</CardTitle>
        <CardDescription>{copy.description}</CardDescription>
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
            <ToolBasics form={form} />
            <FieldSeparator />
            <ToolRisk form={form} />
            <FieldSeparator />
            <InputFieldsEditor form={form} />
            <FieldSeparator />
            <SecretHeadersEditor
              form={form}
              storedHeaderNames={
                mode.kind === "edit" ? mode.storedHeaderNames : null
              }
            />
            {submitError === null ? null : (
              <Alert variant="destructive">
                <CircleAlertIcon />
                <AlertTitle>{copy.failed}</AlertTitle>
                <AlertDescription>{submitError}</AlertDescription>
              </Alert>
            )}
          </FieldGroup>
        </form>
      </CardContent>
      <CardFooter className="justify-end gap-2">
        <Button render={<Link to="/tools" />} variant="ghost">
          Cancel
        </Button>
        <Button disabled={isSaving} form={formId} type="submit">
          {isSaving ? <Spinner data-icon="inline-start" /> : null}
          {copy.submit}
        </Button>
      </CardFooter>
    </Card>
  );
};
