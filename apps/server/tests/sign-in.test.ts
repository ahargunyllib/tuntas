import { betterAuth } from "better-auth";
import { testUtils } from "better-auth/plugins";
import { initLogger } from "evlog";
import type { WideEvent } from "evlog";
import { afterAll, beforeEach, describe, expect, it } from "vite-plus/test";

import { betterAuthOptions } from "../src/modules/sign-in/auth.ts";
import { resolveSignInSettings } from "../src/modules/sign-in/settings.ts";
import type { SignInEnv } from "../src/modules/sign-in/settings.ts";
import { createHarness } from "./harness.ts";

const events: WideEvent[] = [];

initLogger({
  silent: true,
  drain: ({ event }) => {
    events.push(event);
  },
});

const { db, app, appWithSignIn, clientOf, close } = createHarness();

const BASE_URL = "http://localhost";

const signInEnv = (allowedEmails: string[]): SignInEnv => ({
  BETTER_AUTH_SECRET: "test-secret-that-is-at-least-32-characters",
  BETTER_AUTH_URL: BASE_URL,
  GOOGLE_CLIENT_ID: "google-client-id",
  GOOGLE_CLIENT_SECRET: "google-client-secret",
  CONSOLE_ALLOWED_EMAILS: allowedEmails.join(","),
});

const testAuthFor = (env: SignInEnv) => {
  const resolved = resolveSignInSettings(env);

  if (resolved.status === "unavailable") {
    throw new Error("The test sign-in settings are incomplete");
  }

  return betterAuth({
    ...betterAuthOptions(db, resolved.settings),
    plugins: [testUtils()],
  });
};

const uniqueEmail = () => `admin-${crypto.randomUUID()}@example.com`;

const signInAs = async (env: SignInEnv, email: string) => {
  const { test } = await testAuthFor(env).$context;

  const user = await test.saveUser(
    test.createUser({ email, name: "Sari", image: null })
  );

  const { headers } = await test.login({ userId: user.id });

  return Object.fromEntries(headers);
};

describe("sign-in status", () => {
  beforeEach(() => {
    events.length = 0;
  });

  afterAll(async () => {
    await close();
  });

  it("is unavailable and names every missing setting when none are set", async () => {
    await expect(clientOf(app, {}).signIn.status()).resolves.toStrictEqual({
      status: "unavailable",
      missingSettings: [
        "BETTER_AUTH_SECRET",
        "BETTER_AUTH_URL",
        "GOOGLE_CLIENT_ID",
        "GOOGLE_CLIENT_SECRET",
        "CONSOLE_ALLOWED_EMAILS",
      ],
    });
  });

  it("is unavailable when the allowlist is empty", async () => {
    const client = clientOf(appWithSignIn(signInEnv([" "])), {});

    await expect(client.signIn.status()).resolves.toStrictEqual({
      status: "unavailable",
      missingSettings: ["CONSOLE_ALLOWED_EMAILS"],
    });
  });

  it("serves no sign-in routes while sign-in is unavailable", async () => {
    const response = await app.request("/api/auth/get-session");

    expect(response.status).toBe(404);
  });

  it("is signed out without a session", async () => {
    const client = clientOf(appWithSignIn(signInEnv([uniqueEmail()])), {});

    await expect(client.signIn.status()).resolves.toStrictEqual({
      status: "signed_out",
    });
  });

  it("shows the Business admin whose email is on the allowlist", async () => {
    const email = uniqueEmail();
    const env = signInEnv([email.toUpperCase()]);
    const client = clientOf(appWithSignIn(env), await signInAs(env, email));

    await expect(client.signIn.status()).resolves.toStrictEqual({
      status: "signed_in",
      businessAdmin: { name: "Sari", email, image: null },
    });
    expect(JSON.stringify(events)).not.toContain(email);
  });

  it("refuses a session whose email was taken off the allowlist", async () => {
    const email = uniqueEmail();
    const headers = await signInAs(signInEnv([email]), email);
    const client = clientOf(appWithSignIn(signInEnv([uniqueEmail()])), headers);

    await expect(client.signIn.status()).resolves.toStrictEqual({
      status: "not_allowed",
    });
  });

  it("creates no user or session for an email that isn't on the allowlist", async () => {
    const env = signInEnv([uniqueEmail()]);

    await expect(signInAs(env, uniqueEmail())).rejects.toMatchObject({
      body: { code: "email_not_allowed" },
    });
  });

  it("logs a sign-in callback that didn't finish, without its query", async () => {
    const response = await appWithSignIn(signInEnv([uniqueEmail()])).request(
      "/api/auth/callback/google?code=secret-code&state=secret-state"
    );

    expect(response.status).toBe(302);
    expect(
      events.find((event) => event.path === "/api/auth/callback/google")
    ).toMatchObject({
      level: "warn",
      signIn: { outcome: "failed", error: "state_mismatch" },
    });
    expect(JSON.stringify(events)).not.toContain("secret-code");
  });
});
