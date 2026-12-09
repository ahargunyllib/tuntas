import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

import type { EncryptedCredentials } from "@tuntas/db";
import { Result } from "better-result";
import { z } from "zod";

import { ToolCredentialsUnreadable } from "./errors.ts";

const ALGORITHM = "aes-256-gcm";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const KEY_ID_LENGTH = 12;

const secretHeaderSchema = z.object({ name: z.string(), value: z.string() });

export type SecretHeader = z.infer<typeof secretHeaderSchema>;

export interface CredentialCipher {
  encrypt: (headers: SecretHeader[], boundTo: string) => EncryptedCredentials;
  decrypt: (
    credentials: EncryptedCredentials,
    boundTo: string
  ) => Result<SecretHeader[], ToolCredentialsUnreadable>;
}

export const credentialKeySchema = z
  .string()
  .trim()
  .transform((value) => Buffer.from(value, "base64"))
  .refine(
    (key) => key.length === KEY_BYTES,
    `Must be ${KEY_BYTES} random bytes in base64, such as from \`openssl rand -base64 ${KEY_BYTES}\``
  );

export const createCredentialCipher = (key: Buffer): CredentialCipher => {
  const keyId = createHash("sha256")
    .update(key)
    .digest("hex")
    .slice(0, KEY_ID_LENGTH);

  return {
    encrypt: (headers, boundTo) => {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv(ALGORITHM, key, iv);
      cipher.setAAD(Buffer.from(boundTo, "utf-8"));

      const ciphertext = Buffer.concat([
        cipher.update(JSON.stringify(headers), "utf-8"),
        cipher.final(),
      ]);

      return {
        keyId,
        iv: iv.toString("base64"),
        authTag: cipher.getAuthTag().toString("base64"),
        ciphertext: ciphertext.toString("base64"),
      };
    },
    decrypt: (credentials, boundTo) => {
      if (credentials.keyId !== keyId) {
        return Result.err(
          new ToolCredentialsUnreadable({
            message: `Encrypted with key ${credentials.keyId}, not the current key ${keyId}`,
          })
        );
      }

      return Result.try({
        try: () => {
          const decipher = createDecipheriv(
            ALGORITHM,
            key,
            Buffer.from(credentials.iv, "base64")
          );

          decipher.setAAD(Buffer.from(boundTo, "utf-8"));
          decipher.setAuthTag(Buffer.from(credentials.authTag, "base64"));

          const plaintext = Buffer.concat([
            decipher.update(Buffer.from(credentials.ciphertext, "base64")),
            decipher.final(),
          ]).toString("utf-8");

          return z.array(secretHeaderSchema).parse(JSON.parse(plaintext));
        },
        catch: () =>
          new ToolCredentialsUnreadable({
            message: "The credentials don't decrypt with the current key",
          }),
      });
    },
  };
};
