import { z } from "zod";

const setting = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value === "" ? undefined : value));

export const signInEnvVariables = {
  BETTER_AUTH_SECRET: setting,
  BETTER_AUTH_URL: setting,
  GOOGLE_CLIENT_ID: setting,
  GOOGLE_CLIENT_SECRET: setting,
  CONSOLE_ALLOWED_EMAILS: setting,
};

export type SignInEnv = z.input<z.ZodObject<typeof signInEnvVariables>>;

const MIN_SECRET_LENGTH = 32;

const emailList = z
  .string()
  .transform((list) =>
    list
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter((email) => email !== "")
  )
  .pipe(z.array(z.email()).min(1));

const settingsSchema = z.object({
  BETTER_AUTH_SECRET: z.string().min(MIN_SECRET_LENGTH),
  BETTER_AUTH_URL: z.url({ protocol: /^https?$/u }),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  CONSOLE_ALLOWED_EMAILS: emailList,
});

export interface SignInSettings {
  secret: string;
  baseUrl: string;
  googleClientId: string;
  googleClientSecret: string;
  allowedEmails: ReadonlySet<string>;
}

export type ResolvedSignInSettings =
  | { status: "available"; settings: SignInSettings }
  | { status: "unavailable"; missingSettings: (keyof SignInEnv)[] };

export const resolveSignInSettings = (
  env: SignInEnv
): ResolvedSignInSettings => {
  const parsed = settingsSchema.safeParse(env);

  if (!parsed.success) {
    const missingSettings = new Set(
      parsed.error.issues.map((issue) =>
        settingsSchema.keyof().parse(issue.path[0])
      )
    );

    return { status: "unavailable", missingSettings: [...missingSettings] };
  }

  return {
    status: "available",
    settings: {
      secret: parsed.data.BETTER_AUTH_SECRET,
      baseUrl: parsed.data.BETTER_AUTH_URL,
      googleClientId: parsed.data.GOOGLE_CLIENT_ID,
      googleClientSecret: parsed.data.GOOGLE_CLIENT_SECRET,
      allowedEmails: new Set(parsed.data.CONSOLE_ALLOWED_EMAILS),
    },
  };
};

export const isAllowedEmail = (settings: SignInSettings, email: string) =>
  settings.allowedEmails.has(email.trim().toLowerCase());
