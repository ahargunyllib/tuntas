# ADR-019: Console sign-in with Google through Better Auth

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

- The console and every `console.*` procedure answer without any sign-in. Anyone with the URL can read Conversations and Tickets and replace the knowledge document.
- The console serves one Business, the oldest one (#67). Only a few Business admins use it.
- The server must stay healthy without optional secrets: the bots and Agent runs already run idle or disabled when theirs are missing (#78).
- Bots call their procedures with a Channel Connection key. That stays as it is.

## Decision

- **Better Auth on the server, with Google sign-in only.** It is mounted on the Hono app at `/api/auth/*`, which Caddy and the Vite dev server forward to the server, so the console and its sign-in share one origin and one cookie.
- **Sessions and accounts live in PostgreSQL**, in `auth_users`, `auth_sessions`, `auth_accounts`, and `auth_verifications`, through Better Auth's Drizzle adapter. The tables are ours, written in `@tuntas/db` and migrated like every other table.
- **An email allowlist in the env decides who may sign in:** `CONSOLE_ALLOWED_EMAILS`, comma-separated, compared without case. Every allowed Business admin sees the one Business the console serves.
- **The allowlist is checked twice.** Better Auth refuses to create a user or a session for an email that isn't on it, so the Google callback ends with `error=email_not_allowed`. Every `console.*` procedure checks it again on each call, so removing an email takes effect at once.
- **Fail closed.** Sign-in needs `BETTER_AUTH_SECRET` (at least 32 characters), `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and a non-empty `CONSOLE_ALLOWED_EMAILS`. If any is missing or invalid, the server still starts, `/api/auth/*` isn't served, `signIn.status` names the missing settings, the console shows a sign-in screen that says why it can't sign anyone in, and every `console.*` procedure returns `UNAUTHORIZED`. `/health` and the channel procedures don't change.
- **`signIn.status`** sits outside `console.*` and tells the console whether sign-in is unavailable, signed out, signed in, or signed in with an email that is no longer allowed.
- **The wide event records the outcome** of each Google callback (`signIn: { outcome, error }`) and the signed-in user's ID, never an email, a name, or a token.

## Reasons

- **A maintained library over hand-written OAuth.** State, PKCE, cookie signing, and session rotation are easy to get wrong. Better Auth is TypeScript, runs on Hono, and has a Drizzle adapter for Drizzle 1.0.
- **Google only** because every Business admin today has a Google account, and it needs no passwords, no email delivery, and no reset flow.
- **An env allowlist** is the smallest thing that answers "who may sign in" while there is one Business. It needs no admin screen and changes with a deploy.
- **Fail closed** because an open console leaks Conversations. A missing secret must never turn into "anyone can read".

## Consequences

- Turning sign-in on is a deploy with five values set (`infra/README.md`). Until then the production console is closed to everyone.
- Changing who may sign in is a change to the vault and a deploy.
- Better Auth's own log lines become separate evlog events with `operation: "better_auth"`, message only.
- Better Auth adds endpoints under `/api/auth/*` that the console doesn't use. Email and password sign-up stays off.
- A members table replaces the allowlist when there is more than one Business, and decides which Business a Business admin sees.

## Alternatives considered

- **Caddy `basic_auth` in front of the console and `/rpc/console/*`:** a few lines and no code, but one shared password, no per-person sign-out or revocation, no name in the console, and the oRPC procedures behind it still trust anyone who reaches the server.
- **A members table from the start:** the right shape for several Businesses, but it needs a screen or a seed step to manage members, and there is one Business today.
- **Auth.js or Lucia:** Auth.js centres on Next.js and other frameworks, and Lucia is now a guide rather than a library. Better Auth fits Hono and Drizzle directly.

## Not decided here

- Other sign-in methods, such as email links or passwords.
- Roles inside a Business. Every allowed Business admin can do everything the console offers.
