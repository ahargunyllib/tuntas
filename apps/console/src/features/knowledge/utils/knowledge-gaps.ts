import { ORPCError } from "@orpc/client";
import type { KnowledgeGaps } from "@tuntas/contracts";

export const KNOWLEDGE_GAPS_POLL_MS = 5000;

export const isFindingKnowledgeGaps = (run: KnowledgeGaps["run"]) =>
  run?.status === "running";

const FIND_FAILED = "We couldn't find suggestions. Try again.";

export const findKnowledgeGapsErrorMessage = (failure: Error) => {
  if (!(failure instanceof ORPCError) || !failure.defined) {
    return FIND_FAILED;
  }

  switch (failure.code) {
    case "AI_UNAVAILABLE": {
      return "Suggestions need the AI, and it isn't set up on this server.";
    }

    case "KNOWLEDGE_GAPS_RUNNING": {
      return "Someone is already looking for suggestions. Try again in a minute.";
    }

    default: {
      return FIND_FAILED;
    }
  }
};
