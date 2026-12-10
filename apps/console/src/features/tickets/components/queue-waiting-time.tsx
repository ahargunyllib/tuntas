import type { QueuedTicket } from "@tuntas/contracts";
import { format } from "date-fns";
import { ClockAlertIcon } from "lucide-react";

import { cn } from "@/shared/lib/utils";

import type { queueWaiting } from "../utils/queue-waiting";

export const QueueWaitingTime = ({
  queuedAt,
  waiting,
}: Pick<QueuedTicket, "queuedAt"> & {
  waiting: ReturnType<typeof queueWaiting>;
}) => (
  <time
    className={cn(
      "inline-flex items-center gap-1 whitespace-nowrap tabular-nums",
      waiting.pastUnclaimedReminder
        ? "text-attention font-medium"
        : !waiting.unclaimed && "text-muted-foreground"
    )}
    dateTime={queuedAt}
    title={`In the queue since ${format(new Date(queuedAt), "d MMM yyyy, HH:mm")}`}
  >
    {waiting.pastUnclaimedReminder ? (
      <ClockAlertIcon aria-hidden="true" className="size-4" />
    ) : null}
    {waiting.unclaimed ? `${waiting.label} unclaimed` : waiting.label}
    {waiting.pastUnclaimedReminder ? (
      <span className="sr-only">, past the reminder time</span>
    ) : null}
  </time>
);
