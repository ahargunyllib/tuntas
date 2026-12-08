import { createHash, randomBytes } from "node:crypto";

const KEY_BYTES = 32;

export const hashConnectionKey = (key: string): string =>
  createHash("sha256").update(key).digest("hex");

export const createConnectionKey = () => {
  const key = randomBytes(KEY_BYTES).toString("base64url");

  return { key, keyHash: hashConnectionKey(key) };
};
