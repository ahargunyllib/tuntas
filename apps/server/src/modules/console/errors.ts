import { TaggedError } from "better-result";

export class ConversationNotFound extends TaggedError("ConversationNotFound")<{
  message: string;
}> {}

export class TicketNotFound extends TaggedError("TicketNotFound")<{
  message: string;
}> {}
