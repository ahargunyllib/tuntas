import type { QaEntry } from "@tuntas/contracts";
import { useId, useState } from "react";
import type { ReactElement } from "react";

import { QaEntryDialog } from "../components/qa-entry-dialog";
import { useQaEntryForm } from "../hooks/use-qa-entry-form";

export const QaEntryDialogContainer = ({
  entry,
  trigger,
}: {
  entry: QaEntry | null;
  trigger: ReactElement;
}) => {
  const formId = useId();
  const [open, setOpen] = useState(false);

  const { form, isSaving, submitError, clearSubmitError } = useQaEntryForm(
    entry,
    () => {
      setOpen(false);
    }
  );

  return (
    <QaEntryDialog
      form={form}
      formId={formId}
      isNew={entry === null}
      isSaving={isSaving}
      onOpenChange={(next) => {
        if (!next) {
          form.reset();
          clearSubmitError();
        }

        setOpen(next);
      }}
      open={open}
      submitError={submitError}
      trigger={trigger}
    />
  );
};
