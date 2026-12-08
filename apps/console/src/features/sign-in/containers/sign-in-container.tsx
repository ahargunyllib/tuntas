import { useQuery } from "@tanstack/react-query";
import { Navigate } from "@tanstack/react-router";

import { SignInCard } from "../components/sign-in-card";
import { useSignInWithGoogle } from "../hooks/use-sign-in-with-google";
import { useSignOut } from "../hooks/use-sign-out";
import { signInStatusQuery } from "../utils/sign-in-status-query";

export const SignInContainer = ({ error }: { error: string | undefined }) => {
  const status = useQuery(signInStatusQuery);
  const signIn = useSignInWithGoogle();
  const signOut = useSignOut();

  if (status.data?.status === "signed_in") {
    return <Navigate to="/" />;
  }

  const cardStatus = status.isError
    ? "unreachable"
    : (status.data ?? "loading");

  return (
    <SignInCard
      error={signIn.isError ? "sign_in_not_started" : error}
      onSignIn={() => {
        signIn.mutate();
      }}
      onSignOut={() => {
        signOut.mutate();
      }}
      signingIn={signIn.isPending || signIn.isSuccess}
      signingOut={signOut.isPending}
      status={cardStatus}
    />
  );
};
