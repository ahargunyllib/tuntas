import type { SelectTicket } from "@tuntas/db";
import { TaggedError } from "better-result";

export class TicketNotFound extends TaggedError("TicketNotFound")<{
  message: string;
}> {}

export class TicketAlreadyClaimed extends TaggedError("TicketAlreadyClaimed")<{
  ticketNumber: string;
  ownerName: string;
  message: string;
}> {}

export class TicketNotClaimable extends TaggedError("TicketNotClaimable")<{
  ticketNumber: string;
  status: Exclude<SelectTicket["status"], "open">;
  message: string;
}> {}
