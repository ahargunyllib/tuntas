import { TaggedError } from "better-result";

import type { ModelUsage } from "./model.ts";

export class ModelCallFailed extends TaggedError("ModelCallFailed")<{
  cause: unknown;
  message: string;
  usage: ModelUsage | null;
}> {}

export class RunTimedOut extends TaggedError("RunTimedOut")<{
  message: string;
  usage: ModelUsage | null;
}> {}

export class InvalidDecision extends TaggedError("InvalidDecision")<{
  message: string;
  usage: ModelUsage | null;
}> {}

export class BusinessNotFound extends TaggedError("BusinessNotFound")<{
  message: string;
}> {}

export type DecideError = ModelCallFailed | RunTimedOut | InvalidDecision;
