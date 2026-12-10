import type { QueuedTicket } from "@tuntas/contracts";

const MINUTE_MS = 60_000;

export const isPastUnclaimedReminder = (
  { status, queuedAt }: Pick<QueuedTicket, "status" | "queuedAt">,
  unclaimedMinutes: number,
  now: number
) =>
  status === "open" &&
  now - Date.parse(queuedAt) > unclaimedMinutes * MINUTE_MS;
