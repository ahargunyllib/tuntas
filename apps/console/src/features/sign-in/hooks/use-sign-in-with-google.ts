import { useMutation } from "@tanstack/react-query";

import { authClient } from "@/shared/lib/auth-client";

export const useSignInWithGoogle = () =>
  useMutation({
    mutationFn: async () => {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/",
        errorCallbackURL: "/sign-in",
      });

      if (error !== null) {
        throw new Error(error.message ?? "Sign-in didn't start");
      }
    },
  });
