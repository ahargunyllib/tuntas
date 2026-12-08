import type { KnowledgeDocument } from "@tuntas/contracts";

import { FieldErrors, isFieldInvalid } from "@/shared/components/field-errors";
import { RelativeTime } from "@/shared/components/relative-time";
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
  FieldLabel,
} from "@/shared/components/ui/field";
import { Spinner } from "@/shared/components/ui/spinner";
import { Textarea } from "@/shared/components/ui/textarea";

import type { KnowledgeDocumentForm } from "../hooks/use-knowledge-document-form";
import { listSections } from "../utils/list-sections";

const formId = "knowledge-document-form";

export const KnowledgeDocumentEditor = ({
  document,
  form,
  isSaving,
}: {
  document: KnowledgeDocument;
  form: KnowledgeDocumentForm;
  isSaving: boolean;
}) => (
  <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
    <Card>
      <CardHeader>
        <CardTitle>{document.title}</CardTitle>
        <CardDescription>
          Updated <RelativeTime value={document.updatedAt} />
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
          <form.Field name="body">
            {(field) => (
              <Field data-invalid={isFieldInvalid(field)}>
                <FieldLabel htmlFor={field.name}>Document text</FieldLabel>
                <Textarea
                  aria-invalid={isFieldInvalid(field)}
                  className="max-h-[50vh] min-h-64"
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
              <Button
                disabled={!isDirty || isSaving}
                form={formId}
                type="submit"
              >
                {isSaving ? <Spinner data-icon="inline-start" /> : null}
                Save document
              </Button>
            </>
          )}
        </form.Subscribe>
      </CardFooter>
    </Card>
    <Card size="sm">
      <CardHeader>
        <CardTitle>Sections</CardTitle>
        <CardDescription>
          The AI names these sections as its sources.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form.Subscribe selector={(state) => state.values.body}>
          {(body) => {
            const sections = listSections(body);

            return sections.length > 0 ? (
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
            );
          }}
        </form.Subscribe>
      </CardContent>
    </Card>
  </div>
);
