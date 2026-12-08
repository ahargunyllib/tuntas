import { oc } from "@orpc/contract";
import type { ContractRouterClient } from "@orpc/contract";
import { z } from "zod";

/**
 * The RPC contract between the server and its clients (the console and the bots).
 * It is the adapter interface (ADR-003): clients depend on this, never on the server.
 */
export const contract = {
  system: {
    /** Checks that a client can reach the server through the contract. */
    ping: oc
      .input(z.object({ from: z.string().min(1) }))
      .output(z.object({ ok: z.literal(true), serverTime: z.iso.datetime() })),
  },
};

export type Contract = typeof contract;

/** A client of the server, typed by the contract alone. */
export type ServerClient = ContractRouterClient<Contract>;
