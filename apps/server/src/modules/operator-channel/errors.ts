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

export class TicketNotInProgress extends TaggedError("TicketNotInProgress")<{
  ticketNumber: string;
  status: Exclude<SelectTicket["status"], "in_progress">;
  message: string;
}> {}

export class TicketOwnedByAnotherOperator extends TaggedError(
  "TicketOwnedByAnotherOperator"
)<{
  ticketNumber: string;
  ownerName: string;
  message: string;
}> {}

export class TicketNotInQueue extends TaggedError("TicketNotInQueue")<{
  ticketNumber: string;
  status: Exclude<SelectTicket["status"], "open" | "in_progress">;
  message: string;
}> {}

export class ApprovalNotFound extends TaggedError("ApprovalNotFound")<{
  ticketNumber: string;
  message: string;
}> {}

export class ApprovalAlreadyDecided extends TaggedError(
  "ApprovalAlreadyDecided"
)<{
  ticketNumber: string;
  status: "approved" | "rejected";
  deciderName: string;
  message: string;
}> {}
