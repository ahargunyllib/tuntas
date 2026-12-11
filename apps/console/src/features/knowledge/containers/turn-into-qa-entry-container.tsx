import type { KnowledgeGapSuggestion, QaEntryInput } from "@tuntas/contracts";

import { Button } from "@/shared/components/ui/button";

import { QaEntryDialogContainer } from "./qa-entry-dialog-container";

export const TurnIntoQaEntryContainer = ({
  prefill,
  knowledgeGapSuggestionId = null,
}: {
  prefill: QaEntryInput;
  knowledgeGapSuggestionId?:
    | KnowledgeGapSuggestion["knowledgeGapSuggestionId"]
    | null;
}) => (
  <QaEntryDialogContainer
    entry={null}
    knowledgeGapSuggestionId={knowledgeGapSuggestionId}
    prefill={prefill}
    trigger={
      <Button size="sm" variant="outline">
        Turn into Q&A entry
      </Button>
    }
  />
);
