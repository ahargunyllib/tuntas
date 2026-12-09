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

export class KnowledgeSourceNotAllowed extends TaggedError(
  "KnowledgeSourceNotAllowed"
)<{
  message: string;
}> {}

export class KnowledgeSourceUnreachable extends TaggedError(
  "KnowledgeSourceUnreachable"
)<{
  message: string;
}> {}

export class KnowledgeSourceUnsupported extends TaggedError(
  "KnowledgeSourceUnsupported"
)<{
  message: string;
}> {}

export class KnowledgeSourceEmpty extends TaggedError("KnowledgeSourceEmpty")<{
  message: string;
}> {}

export class KnowledgeWarningNotFound extends TaggedError(
  "KnowledgeWarningNotFound"
)<{
  message: string;
}> {}
