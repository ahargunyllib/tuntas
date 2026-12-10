import { TaggedError } from "better-result";

export class ToolNameTaken extends TaggedError("ToolNameTaken")<{
  message: string;
}> {}

export class ToolEndpointNotAllowed extends TaggedError(
  "ToolEndpointNotAllowed"
)<{
  message: string;
}> {}

export class ToolCredentialsUnavailable extends TaggedError(
  "ToolCredentialsUnavailable"
)<{
  message: string;
}> {}

export class ToolNotFound extends TaggedError("ToolNotFound")<{
  message: string;
}> {}

export class ToolCredentialsUnreadable extends TaggedError(
  "ToolCredentialsUnreadable"
)<{
  message: string;
}> {}

export type RegisterToolError =
  | ToolNameTaken
  | ToolEndpointNotAllowed
  | ToolCredentialsUnavailable;

export type EditToolError =
  | ToolNotFound
  | ToolNameTaken
  | ToolEndpointNotAllowed
  | ToolCredentialsUnavailable;
