import type { ServerClient } from "@tuntas/contracts";

export interface OperatorCallOptions {
  server: ServerClient;
  timeoutMs: number;
}

export type ChannelUser = Parameters<
  ServerClient["operatorChannel"]["claimTicket"]
>[0]["operator"];
