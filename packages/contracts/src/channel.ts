import { oc } from "@orpc/contract";
import { z } from "zod";

export const channelUserSchema = z.object({
  externalId: z.string().min(1),
  displayName: z.string().min(1),
});

export const channelMessageSchema = z.object({
  externalId: z.string().min(1),
  text: z.string().min(1),
  sentAt: z.iso.datetime(),
});

export const channelProcedure = oc.errors({
  UNAUTHORIZED: { status: 401 },
  FORBIDDEN: { status: 403 },
});
