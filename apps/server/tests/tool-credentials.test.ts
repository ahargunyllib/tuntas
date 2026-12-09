import { randomBytes } from "node:crypto";

import { describe, expect, it } from "vite-plus/test";

import {
  createCredentialCipher,
  credentialKeySchema,
} from "../src/modules/tools/credentials.ts";

const KEY_BYTES = 32;
const HEADERS = [{ name: "Authorization", value: "Bearer secret-123" }];
const BINDING = "biz_1/tool_1";

const newCipher = () => createCredentialCipher(randomBytes(KEY_BYTES));

describe("tool credentials", () => {
  it("decrypts what it encrypted, and stores no plaintext", () => {
    const cipher = newCipher();
    const encrypted = cipher.encrypt(HEADERS, BINDING);

    expect(JSON.stringify(encrypted)).not.toContain("secret-123");
    expect(cipher.decrypt(encrypted, BINDING).unwrap()).toStrictEqual(HEADERS);
  });

  it("refuses credentials bound to another tool", () => {
    const cipher = newCipher();
    const encrypted = cipher.encrypt(HEADERS, BINDING);

    expect(cipher.decrypt(encrypted, "biz_1/tool_2").isErr()).toBeTruthy();
  });

  it("refuses credentials encrypted with another key", () => {
    const encrypted = newCipher().encrypt(HEADERS, BINDING);
    const other = newCipher();

    expect(other.decrypt(encrypted, BINDING).isErr()).toBeTruthy();
  });

  it("refuses credentials whose ciphertext was changed", () => {
    const cipher = newCipher();
    const encrypted = cipher.encrypt(HEADERS, BINDING);

    const changed = {
      ...encrypted,
      ciphertext: cipher.encrypt(HEADERS, BINDING).ciphertext,
    };

    expect(cipher.decrypt(changed, BINDING).isErr()).toBeTruthy();
  });

  it("accepts a 32-byte base64 key", () => {
    expect(
      credentialKeySchema.safeParse(randomBytes(KEY_BYTES).toString("base64"))
        .success
    ).toBeTruthy();
  });

  it("refuses a shorter key", () => {
    expect(
      credentialKeySchema.safeParse(randomBytes(16).toString("base64")).success
    ).toBeFalsy();
  });
});
