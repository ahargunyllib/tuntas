import type { QueuedTicket } from "@tuntas/contracts";

const MINUTE_MS = 60_000;

const minutesInQueue = (queuedAt: string, now: number) =>
  Math.max(0, Math.floor((now - Date.parse(queuedAt)) / MINUTE_MS));

export const formatWaiting = (minutes: number) => {
  if (minutes < 60) {
    return `${minutes} min`;
  }

  if (minutes < 48 * 60) {
    return `${Math.floor(minutes / 60)} h`;
  }

  return `${Math.floor(minutes / (24 * 60))} d`;
};

export const queueWaiting = (
  { status, queuedAt }: Pick<QueuedTicket, "status" | "queuedAt">,
  unclaimedMinutes: number,
  now: number
) => {
  const unclaimed = status === "open";

  return {
    label: formatWaiting(minutesInQueue(queuedAt, now)),
    unclaimed,
    pastUnclaimedReminder:
      unclaimed && now - Date.parse(queuedAt) > unclaimedMinutes * MINUTE_MS,
  };
};
