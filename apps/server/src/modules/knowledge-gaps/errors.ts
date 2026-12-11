import { TaggedError } from "better-result";

export class KnowledgeGapsRunning extends TaggedError("KnowledgeGapsRunning")<{
  message: string;
}> {}

export class KnowledgeGapSuggestionNotFound extends TaggedError(
  "KnowledgeGapSuggestionNotFound"
)<{
  message: string;
}> {}
