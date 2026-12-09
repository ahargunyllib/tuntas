import { TaggedError } from "better-result";

export class KnowledgeDocumentNotFound extends TaggedError(
  "KnowledgeDocumentNotFound"
)<{
  message: string;
}> {}

export class QaEntryNotFound extends TaggedError("QaEntryNotFound")<{
  message: string;
}> {}

export class KnowledgeLimitReached extends TaggedError(
  "KnowledgeLimitReached"
)<{
  message: string;
  limit: number;
  characters: number;
}> {}
