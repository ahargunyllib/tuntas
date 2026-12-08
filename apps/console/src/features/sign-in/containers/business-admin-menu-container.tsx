import { useQuery } from "@tanstack/react-query";

import { usesMockServer } from "@/shared/lib/orpc";

import { BusinessAdminMenu } from "../components/business-admin-menu";
import { useSignInAgainWhenUnauthorized } from "../hooks/use-sign-in-again-when-unauthorized";
import { useSignOut } from "../hooks/use-sign-out";
import { signInStatusQuery } from "../utils/sign-in-status-query";

export const BusinessAdminMenuContainer = () => {
  const status = useQuery(signInStatusQuery);
  const signOut = useSignOut();
  useSignInAgainWhenUnauthorized();

  if (status.data?.status !== "signed_in") {
    return null;
  }

  return (
    <BusinessAdminMenu
      businessAdmin={status.data.businessAdmin}
      onSignOut={
        usesMockServer
          ? null
          : () => {
              signOut.mutate();
            }
      }
      signingOut={signOut.isPending}
    />
  );
};
