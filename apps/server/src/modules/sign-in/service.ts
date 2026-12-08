import type { AuthUser, ConsoleSignIn } from "./auth.ts";

export type BusinessAdminLookup =
  | { status: "unavailable"; missingSettings: readonly string[] }
  | { status: "signed_out" }
  | { status: "not_allowed"; userId: string }
  | { status: "signed_in"; businessAdmin: AuthUser };

export const findBusinessAdmin = async (
  signIn: ConsoleSignIn,
  headers: Headers
): Promise<BusinessAdminLookup> => {
  if (signIn.status === "unavailable") {
    return signIn;
  }

  const user = await signIn.findUser(headers);

  if (user === null) {
    return { status: "signed_out" };
  }

  if (!signIn.isAllowed(user.email)) {
    return { status: "not_allowed", userId: user.id };
  }

  return { status: "signed_in", businessAdmin: user };
};

export const signInLogFields = (found: BusinessAdminLookup) => {
  if (found.status === "signed_in") {
    return { status: found.status, userId: found.businessAdmin.id };
  }

  if (found.status === "not_allowed") {
    return { status: found.status, userId: found.userId };
  }

  return { status: found.status };
};
