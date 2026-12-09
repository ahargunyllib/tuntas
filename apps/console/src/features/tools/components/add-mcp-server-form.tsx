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

import type { AddMcpServerFormApi } from "../hooks/use-add-mcp-server-form";

const formId = "add-mcp-server-form";

const SecretHeader = ({ form }: { form: AddMcpServerFormApi }) => (
  <FieldSet>
    <FieldLegend>Secret header</FieldLegend>
    <FieldDescription>
      Sent with every request to the server, such as an API key. Tuntas stores
      it encrypted and never shows the value again.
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

export const AddMcpServerForm = ({
  form,
  isSaving,
  submitError,
}: {
  form: AddMcpServerFormApi;
  isSaving: boolean;
  submitError: string | null;
}) => (
  <Card className="max-w-3xl">
    <CardHeader>
      <CardTitle>New MCP server</CardTitle>
      <CardDescription>
        Tuntas lists the server's tools when you add it and each time you press
        Refresh. Every tool starts without a risk level, so the AI can't call it
        until you set one.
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
          <form.Field name="name">
            {(field) => (
              <Field data-invalid={isFieldInvalid(field)}>
                <FieldLabel htmlFor={field.name}>Name</FieldLabel>
                <Input
                  aria-invalid={isFieldInvalid(field)}
                  autoComplete="off"
                  id={field.name}
                  name={field.name}
                  onBlur={field.handleBlur}
                  onChange={(event) => {
                    field.handleChange(event.target.value);
                  }}
                  placeholder="Loyalty program"
                  value={field.state.value}
                />
                <FieldErrors field={field} />
              </Field>
            )}
          </form.Field>
          <form.Field name="url">
            {(field) => (
              <Field data-invalid={isFieldInvalid(field)}>
                <FieldLabel htmlFor={field.name}>Address</FieldLabel>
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
                <FieldDescription>
                  The server's Streamable HTTP endpoint, at a public https
                  address.
                </FieldDescription>
                <FieldErrors field={field} />
              </Field>
            )}
          </form.Field>
          <FieldSeparator />
          <SecretHeader form={form} />
          {submitError === null ? null : (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertTitle>The MCP server wasn't added</AlertTitle>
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
        Add server
      </Button>
    </CardFooter>
  </Card>
);
