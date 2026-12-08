import { EMAIL_NOT_ALLOWED } from "./auth.ts";

export type SignInCallbackOutcome =
  | { outcome: "signed_in" }
  | { outcome: "refused" | "failed"; error: string };

const ANY_ORIGIN = "http://localhost";

export const signInCallbackOutcome = (
  response: Response
): SignInCallbackOutcome => {
  const location = response.headers.get("location");

  if (location === null) {
    return { outcome: "failed", error: `status_${response.status}` };
  }

  const error = new URL(location, ANY_ORIGIN).searchParams.get("error");

  if (error === null) {
    return { outcome: "signed_in" };
  }

  return {
    outcome: error === EMAIL_NOT_ALLOWED ? "refused" : "failed",
    error,
  };
};
