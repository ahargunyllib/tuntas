import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PencilIcon, PlusIcon } from "lucide-react";

import { LoadError, LoadingState } from "@/shared/components/query-state";
import { Button } from "@/shared/components/ui/button";
import { toast } from "@/shared/components/ui/toast";
import { orpc } from "@/shared/lib/orpc";

import { QaEntriesCard } from "../components/qa-entries-card";
import { RemoveKnowledgeButton } from "../components/remove-knowledge-button";
import { warningCounts } from "../utils/knowledge-warnings";
import { QaEntryDialogContainer } from "./qa-entry-dialog-container";

export const QaEntriesContainer = () => {
  const queryClient = useQueryClient();
  const knowledge = useQuery(orpc.console.knowledge.list.queryOptions());

  const remove = useMutation(
    orpc.console.qaEntries.remove.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: orpc.console.knowledge.list.key(),
        });
      },
    })
  );

  if (knowledge.isPending) {
    return <LoadingState label="Loading the Q&A entries…" />;
  }

  if (knowledge.isError) {
    return <LoadError title="We couldn't load the Q&A entries" />;
  }

  return (
    <QaEntriesCard
      actionsFor={(entry) => (
        <>
          <QaEntryDialogContainer
            entry={entry}
            key={entry.updatedAt}
            trigger={
              <Button
                aria-label={`Edit “${entry.question}”`}
                size="icon"
                variant="ghost"
              >
                <PencilIcon />
              </Button>
            }
          />
          <RemoveKnowledgeButton
            isRemoving={
              remove.isPending && remove.variables.qaEntryId === entry.qaEntryId
            }
            kind="qa_entry"
            onRemove={() => {
              remove.mutate(
                { qaEntryId: entry.qaEntryId },
                {
                  onSuccess: () => {
                    toast.add({ type: "success", title: "Q&A entry removed" });
                  },
                  onError: () => {
                    toast.add({
                      type: "error",
                      title: "We couldn't remove the Q&A entry",
                      description: "Try again.",
                    });
                  },
                }
              );
            }}
            title={`“${entry.question}”`}
          />
        </>
      )}
      addButton={
        <QaEntryDialogContainer
          entry={null}
          trigger={
            <Button variant="outline">
              <PlusIcon data-icon="inline-start" />
              Add Q&A entry
            </Button>
          }
        />
      }
      entries={knowledge.data.qaEntries}
      warningCounts={warningCounts(knowledge.data.warnings)}
    />
  );
};
