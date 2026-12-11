import { ORPCError } from "@orpc/client";
import { z } from "zod";

const SAVE_FAILED = "We couldn't save it. Try again.";

const limitReachedSchema = z.object({
  limit: z.number(),
  characters: z.number(),
});

export const formatCharacters = (value: number) =>
  value.toLocaleString("en-US");

const limitMessage = (limit: z.infer<typeof limitReachedSchema> | undefined) =>
  limit === undefined
    ? "This would take your knowledge over its limit. Shorten it or remove other knowledge."
    : `This would bring your knowledge to ${formatCharacters(limit.characters)} characters, over the limit of ${formatCharacters(limit.limit)}. Shorten it or remove other knowledge.`;

export const knowledgeSaveErrorMessage = (failure: Error) => {
  if (!(failure instanceof ORPCError) || !failure.defined) {
    return SAVE_FAILED;
  }

  switch (failure.code) {
    case "KNOWLEDGE_LIMIT_REACHED": {
      return limitMessage(limitReachedSchema.safeParse(failure.data).data);
    }

    case "KNOWLEDGE_DOCUMENT_NOT_FOUND": {
      return "This document was removed. Copy your text, then add it as a new document.";
    }

    case "KNOWLEDGE_SOURCE_NOT_ALLOWED":
    case "KNOWLEDGE_SOURCE_UNREACHABLE":
    case "KNOWLEDGE_SOURCE_UNSUPPORTED":
    case "KNOWLEDGE_SOURCE_EMPTY": {
      return `${failure.message}.`.replace(/\.\.$/u, ".");
    }

    case "KNOWLEDGE_GAP_SUGGESTION_NOT_FOUND": {
      return "This suggestion was dismissed or already turned into a Q&A entry. Close this and check your Q&A entries.";
    }

    case "QA_ENTRY_NOT_FOUND": {
      return "This Q&A entry was removed. Copy your text, then add it as a new entry.";
    }

    default: {
      return SAVE_FAILED;
    }
  }
};
