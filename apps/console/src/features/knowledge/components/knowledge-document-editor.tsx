import { Link } from "@tanstack/react-router";
import type { KnowledgeDocument } from "@tuntas/contracts";
import { CircleAlertIcon } from "lucide-react";

import { FieldErrors, isFieldInvalid } from "@/shared/components/field-errors";
import { RelativeTime } from "@/shared/components/relative-time";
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
import { Input } from "@/shared/components/ui/input";
import { Spinner } from "@/shared/components/ui/spinner";
import { Textarea } from "@/shared/components/ui/textarea";
import { listSections } from "@/shared/lib/list-sections";

import type { KnowledgeDocumentForm } from "../hooks/use-knowledge-document-form";
import { formatCharacters } from "../utils/knowledge-errors";

const formId = "knowledge-document-form";

const SectionsCard = ({ form }: { form: KnowledgeDocumentForm }) => (
  <Card size="sm">
    <CardHeader>
      <CardTitle>Sections</CardTitle>
      <CardDescription>
        The AI names the document and the section it answered from.
      </CardDescription>
    </CardHeader>
    <CardContent>
      <form.Subscribe selector={(state) => state.values.body}>
        {(body) => {
          const sections = listSections(body);

          return (
            <div className="flex flex-col gap-3">
              {sections.length > 0 ? (
                <ul className="flex flex-col gap-1.5">
                  {sections.map((section, index) => (
                    <li
                      className="text-small font-mono"
                      key={`${String(index)}-${section}`}
                    >
                      {section}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-small text-muted-foreground">
                  No sections yet.
                </p>
              )}
              <p className="text-small text-muted-foreground">
                {formatCharacters(body.trim().length)} characters
              </p>
            </div>
          );
        }}
      </form.Subscribe>
    </CardContent>
  </Card>
);

export const KnowledgeDocumentEditor = ({
  document,
  form,
  isSaving,
  submitError,
}: {
  document: KnowledgeDocument | null;
  form: KnowledgeDocumentForm;
  isSaving: boolean;
  submitError: string | null;
}) => (
  <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
    <Card>
      <CardHeader>
        <CardTitle>{document === null ? "New document" : "Document"}</CardTitle>
        <CardDescription>
          {document === null ? (
            "The AI answers customers from every document on the Knowledge page."
          ) : (
            <>
              Updated <RelativeTime value={document.updatedAt} />
            </>
          )}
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
            <form.Field name="title">
              {(field) => (
                <Field data-invalid={isFieldInvalid(field)}>
                  <FieldLabel htmlFor={field.name}>Title</FieldLabel>
                  <Input
                    aria-invalid={isFieldInvalid(field)}
                    id={field.name}
                    name={field.name}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      field.handleChange(event.target.value);
                    }}
                    value={field.state.value}
                  />
                  <FieldErrors field={field} />
                </Field>
              )}
            </form.Field>
            <form.Field name="body">
              {(field) => (
                <Field data-invalid={isFieldInvalid(field)}>
                  <FieldLabel htmlFor={field.name}>Document text</FieldLabel>
                  <Textarea
                    aria-invalid={isFieldInvalid(field)}
                    className="max-h-[60vh] min-h-64"
                    id={field.name}
                    name={field.name}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      field.handleChange(event.target.value);
                    }}
                    value={field.state.value}
                  />
                  <FieldDescription>
                    Start each section with a heading line, like “## Returns and
                    refunds”.
                  </FieldDescription>
                  <FieldErrors field={field} />
                </Field>
              )}
            </form.Field>
            {submitError === null ? null : (
              <Alert variant="destructive">
                <CircleAlertIcon />
                <AlertTitle>The document wasn't saved</AlertTitle>
                <AlertDescription>{submitError}</AlertDescription>
              </Alert>
            )}
          </FieldGroup>
        </form>
      </CardContent>
      <CardFooter className="justify-end gap-2">
        <form.Subscribe selector={(state) => state.isDirty}>
          {(isDirty) =>
            document === null ? (
              <>
                <Button render={<Link to="/knowledge" />} variant="ghost">
                  Cancel
                </Button>
                <Button disabled={isSaving} form={formId} type="submit">
                  {isSaving ? <Spinner data-icon="inline-start" /> : null}
                  Add document
                </Button>
              </>
            ) : (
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
                <Button
                  disabled={!isDirty || isSaving}
                  form={formId}
                  type="submit"
                >
                  {isSaving ? <Spinner data-icon="inline-start" /> : null}
                  Save document
                </Button>
              </>
            )
          }
        </form.Subscribe>
      </CardFooter>
    </Card>
    <SectionsCard form={form} />
  </div>
);
