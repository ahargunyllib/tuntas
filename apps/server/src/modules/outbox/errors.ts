import { TaggedError } from "better-result";

export class TicketThreadMissing extends TaggedError("TicketThreadMissing")<{
  ticketId: string;
  message: string;
}> {}

export class CommandPayloadInvalid extends TaggedError(
  "CommandPayloadInvalid"
)<{
  message: string;
}> {}
