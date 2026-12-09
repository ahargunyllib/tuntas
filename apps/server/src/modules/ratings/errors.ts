import { TaggedError } from "better-result";

export class AiReplyNotFound extends TaggedError("AiReplyNotFound")<{
  message: string;
}> {}
