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
  FieldLegend,
  FieldSeparator,
  FieldSet,
} from "@/shared/components/ui/field";
import { Input } from "@/shared/components/ui/input";
import { Spinner } from "@/shared/components/ui/spinner";

import type { IdentityEndpointFormApi } from "../hooks/use-identity-endpoint-form";

const formId = "identity-endpoint-form";

const SecretHeader = ({
  form,
  hasStoredHeader,
}: {
  form: IdentityEndpointFormApi;
  hasStoredHeader: boolean;
}) => (
  <FieldSet>
    <FieldLegend>Secret header</FieldLegend>
    <FieldDescription>
      Sent with every call, such as an API key. Tuntas stores it encrypted and
      never shows the value again.
      {hasStoredHeader
        ? " Saving replaces the stored header, so enter its value again to keep it."
        : null}
    </FieldDescription>
    <div className="flex flex-wrap items-start gap-3">
      <form.Field name="headerName">
        {(field) => (
          <Field
            className="min-w-40 flex-1"
            data-invalid={isFieldInvalid(field)}
          >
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
      <form.Field name="headerValue">
        {(field) => (
          <Field
            className="min-w-40 flex-2"
            data-invalid={isFieldInvalid(field)}
          >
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
              placeholder="Leave empty for no header"
              type="password"
              value={field.state.value}
            />
            <FieldErrors field={field} />
          </Field>
        )}
      </form.Field>
    </div>
  </FieldSet>
);

export const IdentityEndpointForm = ({
  form,
  hasStoredHeader,
  isSaving,
  submitError,
}: {
  form: IdentityEndpointFormApi;
  hasStoredHeader: boolean;
  isSaving: boolean;
  submitError: string | null;
}) => (
  <Card className="max-w-3xl">
    <CardHeader>
      <CardTitle>How Tuntas calls it</CardTitle>
      <CardDescription>
        Tuntas sends a POST with{" "}
        <code className="font-mono whitespace-nowrap">{'{ "token": … }'}</code>{" "}
        from the link the Customer opened. Answer with{" "}
        <code className="font-mono whitespace-nowrap">
          {'{ "customerRef": … }'}
        </code>{" "}
        for a token your site issued that is still valid, or with an error.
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
          <form.Field name="endpoint">
            {(field) => (
              <Field data-invalid={isFieldInvalid(field)}>
                <FieldLabel htmlFor={field.name}>Endpoint</FieldLabel>
                <Input
                  aria-invalid={isFieldInvalid(field)}
                  autoComplete="off"
                  className="font-mono"
                  id={field.name}
                  inputMode="url"
                  name={field.name}
                  onBlur={field.handleBlur}
                  onChange={(event) => {
                    field.handleChange(event.target.value);
                  }}
                  value={field.state.value}
                />
                <FieldDescription>A public https address.</FieldDescription>
                <FieldErrors field={field} />
              </Field>
            )}
          </form.Field>
          <FieldSeparator />
          <SecretHeader form={form} hasStoredHeader={hasStoredHeader} />
          {submitError === null ? null : (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertTitle>The identity endpoint wasn't saved</AlertTitle>
              <AlertDescription>{submitError}</AlertDescription>
            </Alert>
          )}
        </FieldGroup>
      </form>
    </CardContent>
    <CardFooter className="justify-end gap-2">
      <Button render={<Link to="/settings" />} variant="ghost">
        Cancel
      </Button>
      <Button disabled={isSaving} form={formId} type="submit">
        {isSaving ? <Spinner data-icon="inline-start" /> : null}
        Save endpoint
      </Button>
    </CardFooter>
  </Card>
);
