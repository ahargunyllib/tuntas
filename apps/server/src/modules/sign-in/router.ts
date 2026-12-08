import type { SignInStatus } from "@tuntas/contracts";

import { os } from "../../orpc.ts";
import { findBusinessAdmin } from "./service.ts";

export const signInRouter = {
  status: os.signIn.status.handler(
    async ({ context }): Promise<SignInStatus> => {
      const found = await findBusinessAdmin(
        context.consoleSignIn,
        context.headers
      );

      if (found.status === "signed_in") {
        const { id, name, email, image } = found.businessAdmin;
        context.log.set({ signIn: { status: found.status, userId: id } });

        return { status: found.status, businessAdmin: { name, email, image } };
      }

      if (found.status === "not_allowed") {
        context.log.set({
          signIn: { status: found.status, userId: found.userId },
        });

        return { status: found.status };
      }

      context.log.set({ signIn: { status: found.status } });

      return found.status === "unavailable"
        ? { status: found.status, missingSettings: [...found.missingSettings] }
        : found;
    }
  ),
};
