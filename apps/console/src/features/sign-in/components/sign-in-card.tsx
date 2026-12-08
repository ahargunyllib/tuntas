import type { SignInStatus } from "@tuntas/contracts";
import { CircleAlertIcon } from "lucide-react";
import type { ReactNode } from "react";

import { TuntasLockup } from "@/shared/components/tuntas-lockup";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/shared/components/ui/alert";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { Spinner } from "@/shared/components/ui/spinner";

import { signInErrorMessage } from "../utils/sign-in-error-message";

type SignInCardStatus = Exclude<SignInStatus, { status: "signed_in" }>;

interface SignInCardProps {
  status: SignInCardStatus | "loading" | "unreachable";
  error: string | undefined;
  onSignIn: () => void;
  signingIn: boolean;
  onSignOut: () => void;
  signingOut: boolean;
}

const Problem = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <Alert variant="destructive">
    <CircleAlertIcon />
    <AlertTitle>{title}</AlertTitle>
    <AlertDescription>{children}</AlertDescription>
  </Alert>
);

const GoogleButton = ({
  disabled,
  pending,
  onClick,
}: {
  disabled: boolean;
  pending: boolean;
  onClick: () => void;
}) => (
  <Button
    className="w-full"
    disabled={disabled || pending}
    onClick={onClick}
    size="lg"
  >
    {pending ? <Spinner /> : null}
    Sign in with Google
  </Button>
);

const SignInBody = ({
  status,
  error,
  onSignIn,
  signingIn,
  onSignOut,
  signingOut,
}: SignInCardProps) => {
  if (status === "loading") {
    return (
      <p className="text-muted-foreground flex items-center gap-2">
        <Spinner />
        Checking your sign-in…
      </p>
    );
  }

  if (status === "unreachable") {
    return (
      <Problem title="We couldn't reach the server">
        Reload the page to try again.
      </Problem>
    );
  }

  if (status.status === "unavailable") {
    return (
      <>
        <Problem title="Sign-in isn't set up on this server">
          Nobody can sign in until the server has these settings:{" "}
          {status.missingSettings.join(", ")}. infra/README.md explains how to
          set them.
        </Problem>
        <GoogleButton disabled onClick={onSignIn} pending={false} />
      </>
    );
  }

  if (status.status === "not_allowed") {
    return (
      <>
        <Problem title="This account can't use the console">
          {signInErrorMessage("email_not_allowed")}
        </Problem>
        <Button
          className="w-full"
          disabled={signingOut}
          onClick={onSignOut}
          size="lg"
          variant="outline"
        >
          {signingOut ? <Spinner /> : null}
          Sign out
        </Button>
      </>
    );
  }

  return (
    <>
      {error === undefined ? null : (
        <Problem title="You aren't signed in">
          {signInErrorMessage(error)}
        </Problem>
      )}
      <GoogleButton disabled={false} onClick={onSignIn} pending={signingIn} />
    </>
  );
};

export const SignInCard = (props: SignInCardProps) => (
  <Card className="w-full max-w-sm">
    <CardHeader className="flex flex-col gap-4">
      <TuntasLockup className="text-brand h-7 w-auto" />
      <div className="flex flex-col gap-1">
        <CardTitle>Sign in to the console</CardTitle>
        <CardDescription>
          Use the Google account your business allowed.
        </CardDescription>
      </div>
    </CardHeader>
    <CardContent className="flex flex-col gap-4">
      <SignInBody {...props} />
    </CardContent>
  </Card>
);
