import { oc } from "@orpc/contract";
import type { ContractRouterClient } from "@orpc/contract";
import { z } from "zod";

export const contract = {
  system: {
    ping: oc
      .input(z.object({ from: z.string().min(1) }))
      .output(z.object({ ok: z.literal(true), serverTime: z.iso.datetime() })),
  },
};

export type Contract = typeof contract;

export type ServerClient = ContractRouterClient<Contract>;
