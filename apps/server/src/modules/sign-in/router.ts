import type { SignInStatus } from "@tuntas/contracts";

import { os } from "../../orpc.ts";
import { findBusinessAdmin, signInLogFields } from "./service.ts";

export const signInRouter = {
  status: os.signIn.status.handler(
    async ({ context }): Promise<SignInStatus> => {
      const found = await findBusinessAdmin(
        context.consoleSignIn,
        context.headers
      );

      context.log.set({ signIn: signInLogFields(found) });

      if (found.status === "signed_in") {
        const { name, email, image } = found.businessAdmin;

        return { status: found.status, businessAdmin: { name, email, image } };
      }

      if (found.status === "unavailable") {
        return {
          status: found.status,
          missingSettings: [...found.missingSettings],
        };
      }

      return { status: found.status };
    }
  ),
};
