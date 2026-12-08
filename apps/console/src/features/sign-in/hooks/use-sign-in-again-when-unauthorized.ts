import { ORPCError } from "@orpc/client";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { z } from "zod";

import { signInStatusQuery } from "../utils/sign-in-status-query";

const unauthorizedSchema = z
  .instanceof(ORPCError)
  .refine((failure) => failure.code === "UNAUTHORIZED");

export const useSignInAgainWhenUnauthorized = () => {
  const queryClient = useQueryClient();
  const router = useRouter();

  useEffect(() => {
    const signInAgain = () => {
      queryClient.removeQueries({ queryKey: signInStatusQuery.queryKey });
      void router.invalidate();
    };

    const unsubscribeQueries = queryClient
      .getQueryCache()
      .subscribe((event) => {
        if (
          event.type === "updated" &&
          unauthorizedSchema.safeParse(event.query.state.error).success
        ) {
          signInAgain();
        }
      });

    const unsubscribeMutations = queryClient
      .getMutationCache()
      .subscribe((event) => {
        if (
          event.type === "updated" &&
          unauthorizedSchema.safeParse(event.mutation.state.error).success
        ) {
          signInAgain();
        }
      });

    return () => {
      unsubscribeQueries();
      unsubscribeMutations();
    };
  }, [queryClient, router]);
};
