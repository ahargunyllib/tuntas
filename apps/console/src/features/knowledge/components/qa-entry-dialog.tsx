import { CircleAlertIcon } from "lucide-react";
import type { ReactElement } from "react";

import { FieldErrors, isFieldInvalid } from "@/shared/components/field-errors";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/shared/components/ui/field";
import { Input } from "@/shared/components/ui/input";
import { Spinner } from "@/shared/components/ui/spinner";
import { Textarea } from "@/shared/components/ui/textarea";

import type { QaEntryForm } from "../hooks/use-qa-entry-form";

export const QaEntryDialog = ({
  formId,
  isNew,
  trigger,
  open,
  onOpenChange,
  form,
  isSaving,
  submitError,
}: {
  formId: string;
  isNew: boolean;
  trigger: ReactElement;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form: QaEntryForm;
  isSaving: boolean;
  submitError: string | null;
}) => (
  <Dialog onOpenChange={onOpenChange} open={open}>
    <DialogTrigger render={trigger} />
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{isNew ? "New Q&A entry" : "Edit Q&A entry"}</DialogTitle>
        <DialogDescription>
          A short question and the answer the AI should give to it.
        </DialogDescription>
      </DialogHeader>
      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <FieldGroup>
          <form.Field name="question">
            {(field) => (
              <Field data-invalid={isFieldInvalid(field)}>
                <FieldLabel htmlFor={`${formId}-question`}>Question</FieldLabel>
                <Input
                  aria-invalid={isFieldInvalid(field)}
                  id={`${formId}-question`}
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
          <form.Field name="answer">
            {(field) => (
              <Field data-invalid={isFieldInvalid(field)}>
                <FieldLabel htmlFor={`${formId}-answer`}>Answer</FieldLabel>
                <Textarea
                  aria-invalid={isFieldInvalid(field)}
                  className="min-h-32"
                  id={`${formId}-answer`}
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
          {submitError === null ? null : (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertTitle>The Q&A entry wasn't saved</AlertTitle>
              <AlertDescription>{submitError}</AlertDescription>
            </Alert>
          )}
        </FieldGroup>
      </form>
      <DialogFooter>
        <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
        <Button disabled={isSaving} form={formId} type="submit">
          {isSaving ? <Spinner data-icon="inline-start" /> : null}
          {isNew ? "Add entry" : "Save entry"}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);
