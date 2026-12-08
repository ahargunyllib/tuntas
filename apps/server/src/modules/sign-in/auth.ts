import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import {
  authAccountsTable,
  authSessionsTable,
  authUsersTable,
  authVerificationsTable,
} from "@tuntas/db";
import type { DB } from "@tuntas/db";
import { betterAuth } from "better-auth";
import type { BetterAuthOptions } from "better-auth";
import { APIError } from "better-auth/api";
import { createRequestLogger } from "evlog";

import { isAllowedEmail, resolveSignInSettings } from "./settings.ts";
import type { SignInEnv, SignInSettings } from "./settings.ts";

export const EMAIL_NOT_ALLOWED = "email_not_allowed";

const refuseEmail = () =>
  new APIError("FORBIDDEN", {
    code: EMAIL_NOT_ALLOWED,
    message: "This Google account isn't allowed to sign in to the console",
  });

export const betterAuthOptions = (db: DB, settings: SignInSettings) =>
  ({
    baseURL: settings.baseUrl,
    secret: settings.secret,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: authUsersTable,
        session: authSessionsTable,
        account: authAccountsTable,
        verification: authVerificationsTable,
      },
    }),
    socialProviders: {
      google: {
        clientId: settings.googleClientId,
        clientSecret: settings.googleClientSecret,
        prompt: "select_account",
      },
    },
    telemetry: { enabled: false },
    logger: {
      level: "warn",
      log: (level, message) => {
        const log = createRequestLogger({ operation: "better_auth" });

        if (level === "error") {
          log.error(message);
        } else {
          log.warn(message);
        }

        log.emit();
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) =>
            isAllowedEmail(settings, user.email)
              ? await Promise.resolve(true)
              : await Promise.reject(refuseEmail()),
        },
      },
      session: {
        create: {
          before: async (session) => {
            const user = await db.query.authUsersTable.findFirst({
              columns: { email: true },
              where: { id: session.userId },
            });

            if (user === undefined || !isAllowedEmail(settings, user.email)) {
              throw refuseEmail();
            }
          },
        },
      },
    },
  }) satisfies BetterAuthOptions;

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
}

export type ConsoleSignIn =
  | { status: "unavailable"; missingSettings: readonly string[] }
  | {
      status: "available";
      handle: (request: Request) => Promise<Response>;
      findUser: (headers: Headers) => Promise<AuthUser | null>;
      isAllowed: (email: string) => boolean;
    };

export const createConsoleSignIn = (
  db: DB,
  settings: SignInSettings
): ConsoleSignIn => {
  const auth = betterAuth(betterAuthOptions(db, settings));

  return {
    status: "available",
    handle: auth.handler,
    findUser: async (headers) => {
      const session = await auth.api.getSession({ headers });

      if (session === null) {
        return null;
      }

      const { id, name, email, image } = session.user;

      return { id, name, email, image: image ?? null };
    },
    isAllowed: (email) => isAllowedEmail(settings, email),
  };
};

export const consoleSignInFrom = (db: DB, env: SignInEnv): ConsoleSignIn => {
  const resolved = resolveSignInSettings(env);

  return resolved.status === "available"
    ? createConsoleSignIn(db, resolved.settings)
    : resolved;
};
