import type { QaEntryInput } from "@tuntas/contracts";

import { Button } from "@/shared/components/ui/button";

import { QaEntryDialogContainer } from "./qa-entry-dialog-container";

export const TurnIntoQaEntryContainer = ({
  prefill,
}: {
  prefill: QaEntryInput;
}) => (
  <QaEntryDialogContainer
    entry={null}
    prefill={prefill}
    trigger={
      <Button size="sm" variant="outline">
        Turn into Q&A entry
      </Button>
    }
  />
);
