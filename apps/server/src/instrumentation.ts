import { register } from "node:module";

import { HttpInstrumentation } from "@opentelemetry/instrumentation-http";
import { PgInstrumentation } from "@opentelemetry/instrumentation-pg";
import { UndiciInstrumentation } from "@opentelemetry/instrumentation-undici";
import { startNodeSdk } from "@opentelemetry/sdk-node";
import { ORPCInstrumentation } from "@orpc/otel";

// oxlint-disable-next-line typescript/no-deprecated -- OpenTelemetry supports only its async loader hook (ADR-017).
register("@opentelemetry/instrumentation/hook.mjs", import.meta.url);

const HEALTH_CHECK_PATH = "/health";

const telemetry = startNodeSdk({
  logLevel: "warn",
  resourceAttributes: { "service.name": "tuntas-server" },
  instrumentations: [
    new HttpInstrumentation({
      ignoreIncomingRequestHook: (request) => request.url === HEALTH_CHECK_PATH,
    }),
    new PgInstrumentation(),
    new UndiciInstrumentation(),
    new ORPCInstrumentation(),
  ],
});

const flushTelemetry = async () => {
  await telemetry.shutdown();
};

process.once("beforeExit", () => {
  void flushTelemetry();
});
