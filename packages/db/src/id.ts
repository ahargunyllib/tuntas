import { customAlphabet } from "nanoid";

/** One prefix per table, so an ID says what it points to (ADR-005). */
const ID_PREFIXES = {
  agentRun: "run",
  business: "biz",
  channelConnection: "chn",
  customer: "cus",
  conversation: "cnv",
  message: "msg",
  operator: "opr",
  ticket: "tkt",
  outboxCommand: "obx",
  event: "evt",
  knowledgeDocument: "kdoc",
} as const;

export type IdKind = keyof typeof ID_PREFIXES;

// Letters and digits only, so the "_" after the prefix is the only separator.
const nanoid = customAlphabet(
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz",
  21
);

export const createId = (kind: IdKind): string =>
  `${ID_PREFIXES[kind]}_${nanoid()}`;
