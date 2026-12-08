import type { TicketId } from "@tuntas/db";
import { TaggedError } from "better-result";

export class TicketThreadMissing extends TaggedError("TicketThreadMissing")<{
  ticketId: TicketId;
  message: string;
}> {}

export class CommandPayloadInvalid extends TaggedError(
  "CommandPayloadInvalid"
)<{
  message: string;
}> {}
