import type { QaEntry } from "@tuntas/contracts";
import type { ReactNode } from "react";

import { RelativeTime } from "@/shared/components/relative-time";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";

export const QaEntriesCard = ({
  entries,
  addButton,
  actionsFor,
}: {
  entries: QaEntry[];
  addButton: ReactNode;
  actionsFor: (entry: QaEntry) => ReactNode;
}) => (
  <Card>
    <CardHeader>
      <CardTitle>Q&A entries</CardTitle>
      <CardDescription>
        Short answers to questions customers ask often. The AI answers from them
        like documents.
      </CardDescription>
      <CardAction>{addButton}</CardAction>
    </CardHeader>
    <CardContent>
      {entries.length === 0 ? (
        <p className="text-muted-foreground">
          No Q&A entries yet. Add one for a question your documents don't
          answer.
        </p>
      ) : (
        <ul className="divide-border flex flex-col divide-y">
          {entries.map((entry) => (
            <li
              className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
              key={entry.qaEntryId}
            >
              <div className="flex min-w-0 flex-col gap-1">
                <p className="font-medium">{entry.question}</p>
                <p className="text-muted-foreground whitespace-pre-line">
                  {entry.answer}
                </p>
                <p className="text-small text-muted-foreground">
                  Updated <RelativeTime value={entry.updatedAt} />
                </p>
              </div>
              <div className="flex shrink-0 gap-1">{actionsFor(entry)}</div>
            </li>
          ))}
        </ul>
      )}
    </CardContent>
  </Card>
);
