import { oc } from "@orpc/contract";
import { z } from "zod";

const businessAdminSchema = z.object({
  name: z.string(),
  email: z.email(),
  image: z.url().nullable(),
});

const signInStatusSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("unavailable"),
    missingSettings: z.array(z.string().min(1)).min(1),
  }),
  z.object({ status: z.literal("signed_out") }),
  z.object({ status: z.literal("not_allowed") }),
  z.object({
    status: z.literal("signed_in"),
    businessAdmin: businessAdminSchema,
  }),
]);

export const signIn = {
  status: oc.output(signInStatusSchema),
};

export type SignInStatus = z.infer<typeof signInStatusSchema>;

export type BusinessAdmin = z.infer<typeof businessAdminSchema>;
