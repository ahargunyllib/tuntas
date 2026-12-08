import { TaggedError } from "better-result";

export class TicketNotFound extends TaggedError("TicketNotFound")<{
  message: string;
}> {}

export class TicketNotResolved extends TaggedError("TicketNotResolved")<{
  status: string;
  message: string;
}> {}
