import type { QueuedTicket } from "@tuntas/contracts";

import { isPastUnclaimedReminder } from "@/shared/lib/unclaimed-reminder";

const MINUTE_MS = 60_000;

const minutesInQueue = (queuedAt: string, now: number) =>
  Math.max(0, Math.floor((now - Date.parse(queuedAt)) / MINUTE_MS));

export const formatWaiting = (minutes: number) => {
  if (minutes < 60) {
    return `${minutes} min`;
  }

  if (minutes < 47.5 * 60) {
    return `${Math.round(minutes / 60)} h`;
  }

  return `${Math.round(minutes / (24 * 60))} d`;
};

export const queueWaiting = (
  ticket: Pick<QueuedTicket, "status" | "queuedAt">,
  unclaimedMinutes: number,
  now: number
) => ({
  label: formatWaiting(minutesInQueue(ticket.queuedAt, now)),
  unclaimed: ticket.status === "open",
  pastUnclaimedReminder: isPastUnclaimedReminder(ticket, unclaimedMinutes, now),
});
