import { orpc } from "@/shared/lib/orpc";

const SIGN_IN_STATUS_STALE_MS = 60_000;

export const signInStatusQuery = orpc.signIn.status.queryOptions({
  staleTime: SIGN_IN_STATUS_STALE_MS,
});
