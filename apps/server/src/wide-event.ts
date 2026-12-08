import { trace } from "@opentelemetry/api";
import type { EnrichContext } from "evlog";
import { z } from "zod";

const clientErrorStatus = z.number().int().min(400).max(499);
const loggedError = z.looseObject({ cause: z.unknown() });

const logRefusalsAsWarnings = ({ event }: EnrichContext) => {
  if (!clientErrorStatus.safeParse(event.status).success) {
    return;
  }

  event.level = "warn";
  const error = loggedError.safeParse(event.error);

  if (error.success) {
    event.error = { ...error.data, cause: undefined };
  }
};

const linkToTrace = ({ event }: EnrichContext) => {
  const span = trace.getActiveSpan();

  if (span === undefined) {
    return;
  }

  const { traceId, spanId } = span.spanContext();
  event.traceId = traceId;
  event.spanId = spanId;
};

export const enrichWideEvent = (context: EnrichContext) => {
  logRefusalsAsWarnings(context);
  linkToTrace(context);
};
