import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { SignInContainer } from "@/features/sign-in/containers/sign-in-container";
import { ThemeToggle } from "@/shared/components/theme-toggle";

const SignInPage = () => {
  const { error } = Route.useSearch();

  return (
    <div className="bg-background flex min-h-svh flex-col">
      <header className="flex h-14 items-center justify-end px-4">
        <ThemeToggle />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pt-[12vh]">
        <SignInContainer error={error} />
      </main>
    </div>
  );
};

export const Route = createFileRoute("/sign-in")({
  validateSearch: z.object({ error: z.string().min(1).optional() }),
  component: SignInPage,
});
