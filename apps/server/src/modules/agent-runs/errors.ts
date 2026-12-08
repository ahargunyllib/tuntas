import { TaggedError } from "better-result";

export class ModelCallFailed extends TaggedError("ModelCallFailed")<{
  cause: unknown;
  message: string;
}> {}

export class RunTimedOut extends TaggedError("RunTimedOut")<{
  message: string;
}> {}

export class InvalidDecision extends TaggedError("InvalidDecision")<{
  message: string;
}> {}

export type DecideError = ModelCallFailed | RunTimedOut | InvalidDecision;
