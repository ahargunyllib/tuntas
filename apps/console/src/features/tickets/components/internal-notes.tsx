import type { InternalNote } from "@tuntas/contracts";
import { LockIcon } from "lucide-react";

import { RelativeTime } from "@/shared/components/relative-time";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";

export const InternalNotes = ({ notes }: { notes: InternalNote[] }) => (
  <Card className="max-w-3xl">
    <CardHeader>
      <CardTitle className="flex items-center gap-2">
        <LockIcon aria-hidden className="size-4" />
        Internal notes
      </CardTitle>
      <CardDescription>
        Operators wrote these in the ticket's Discord thread. The customer never
        saw them.
      </CardDescription>
    </CardHeader>
    <CardContent>
      {notes.length > 0 ? (
        <ol className="flex flex-col gap-4">
          {notes.map((note) => (
            <li className="flex flex-col gap-1" key={note.internalNoteId}>
              <div className="text-small flex flex-wrap items-baseline gap-x-2">
                <span className="font-semibold">{note.operatorName}</span>
                <span className="text-muted-foreground">
                  <RelativeTime value={note.writtenAt} />
                </span>
              </div>
              <p className="whitespace-pre-wrap">{note.body}</p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-small text-muted-foreground">
          No internal notes on this ticket.
        </p>
      )}
    </CardContent>
  </Card>
);
