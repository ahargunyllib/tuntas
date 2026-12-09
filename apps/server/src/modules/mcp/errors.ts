import { TaggedError } from "better-result";

export class McpServerNameTaken extends TaggedError("McpServerNameTaken")<{
  message: string;
}> {}

export class McpServerNotFound extends TaggedError("McpServerNotFound")<{
  message: string;
}> {}

export class McpServerUnreachable extends TaggedError("McpServerUnreachable")<{
  message: string;
}> {}

export class McpToolNotFound extends TaggedError("McpToolNotFound")<{
  message: string;
}> {}

export class McpToolInputUnsupported extends TaggedError(
  "McpToolInputUnsupported"
)<{
  message: string;
}> {}
