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
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/shared/components/ui/field";
import { Spinner } from "@/shared/components/ui/spinner";
import { Textarea } from "@/shared/components/ui/textarea";

import type { OnboardingForm as OnboardingFormApi } from "../hooks/use-onboarding-form";
import { ONBOARDING_QUESTIONS } from "../utils/onboarding-questions";

const formId = "onboarding-form";

export const OnboardingForm = ({
  form,
  isSaving,
  submitError,
  hasDocument,
}: {
  form: OnboardingFormApi;
  isSaving: boolean;
  submitError: string | null;
  hasDocument: boolean;
}) => (
  <Card className="max-w-3xl">
    <CardHeader>
      <CardTitle>Business basics</CardTitle>
      <CardDescription>
        {hasDocument
          ? "Saving replaces the Business basics document, including any edits made to it since."
          : "Your answers become one document, Business basics, with a section for each answer. Skip any question that doesn't apply."}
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
          {ONBOARDING_QUESTIONS.map((question) => (
            <form.Field key={question.name} name={question.name}>
              {(field) => (
                <Field data-invalid={isFieldInvalid(field)}>
                  <FieldLabel htmlFor={field.name}>{question.label}</FieldLabel>
                  <Textarea
                    aria-invalid={isFieldInvalid(field)}
                    className="min-h-20"
                    id={field.name}
                    name={field.name}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      field.handleChange(event.target.value);
                    }}
                    placeholder={question.placeholder}
                    value={field.state.value}
                  />
                  <FieldDescription>{question.description}</FieldDescription>
                  <FieldErrors field={field} />
                </Field>
              )}
            </form.Field>
          ))}
          <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
            {(formError) =>
              formError === undefined ? null : (
                <p className="text-danger text-small">
                  Answer at least one question.
                </p>
              )
            }
          </form.Subscribe>
          {submitError === null ? null : (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertTitle>The answers weren't saved</AlertTitle>
              <AlertDescription>{submitError}</AlertDescription>
            </Alert>
          )}
        </FieldGroup>
      </form>
    </CardContent>
    <CardFooter className="justify-end gap-2">
      <Button render={<Link to="/knowledge" />} variant="ghost">
        Cancel
      </Button>
      <Button disabled={isSaving} form={formId} type="submit">
        {isSaving ? <Spinner data-icon="inline-start" /> : null}
        Save answers
      </Button>
    </CardFooter>
  </Card>
);
