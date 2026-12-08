import { TaggedError } from "better-result";

export class TicketNotFound extends TaggedError("TicketNotFound")<{
  message: string;
}> {}

export class TicketAlreadyClaimed extends TaggedError("TicketAlreadyClaimed")<{
  ticketNumber: string;
  ownerName: string;
  message: string;
}> {}
