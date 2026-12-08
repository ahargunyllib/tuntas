import type { AnyFieldApi } from "@tanstack/react-form";
import { z } from "zod";

import { FieldError } from "@/shared/components/ui/field";

export const isFieldInvalid = (field: AnyFieldApi) =>
  !field.state.meta.isValid &&
  (field.state.meta.isBlurred || field.form.state.submissionAttempts > 0);

const fieldErrorMessages = z.array(
  z.union([
    z.string().transform((message) => ({ message })),
    z.looseObject({ message: z.string() }),
  ])
);

export const FieldErrors = ({ field }: { field: AnyFieldApi }) => {
  if (!isFieldInvalid(field)) {
    return null;
  }

  const errors = fieldErrorMessages.safeParse(field.state.meta.errors);

  return <FieldError errors={errors.success ? errors.data : []} />;
};
