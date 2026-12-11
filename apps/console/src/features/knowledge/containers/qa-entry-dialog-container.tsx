import type {
  KnowledgeGapSuggestion,
  QaEntry,
  QaEntryInput,
} from "@tuntas/contracts";
import { useId, useState } from "react";
import type { ReactElement } from "react";

import { QaEntryDialog } from "../components/qa-entry-dialog";
import { useQaEntryForm } from "../hooks/use-qa-entry-form";

export const QaEntryDialogContainer = ({
  entry,
  prefill,
  knowledgeGapSuggestionId = null,
  trigger,
}: {
  entry: QaEntry | null;
  prefill?: QaEntryInput;
  knowledgeGapSuggestionId?:
    | KnowledgeGapSuggestion["knowledgeGapSuggestionId"]
    | null;
  trigger: ReactElement;
}) => {
  const formId = useId();
  const [open, setOpen] = useState(false);

  const { form, isSaving, submitError, clearSubmitError } = useQaEntryForm({
    entry,
    prefill,
    knowledgeGapSuggestionId,
    onSaved: () => {
      setOpen(false);
    },
  });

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
