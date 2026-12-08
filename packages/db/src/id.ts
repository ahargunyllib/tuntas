import { customAlphabet } from "nanoid";

const ID_PREFIXES = {
  agentRun: "run",
  business: "biz",
  channelConnection: "chn",
  customer: "cus",
  conversation: "cnv",
  message: "msg",
  operator: "opr",
  ticket: "tkt",
  internalNote: "note",
  outboxCommand: "obx",
  event: "evt",
  knowledgeDocument: "kdoc",
} as const;

export type IdKind = keyof typeof ID_PREFIXES;

const ALPHANUMERIC =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

const nanoid = customAlphabet(ALPHANUMERIC, 21);

export const createId = (kind: IdKind): string =>
  `${ID_PREFIXES[kind]}_${nanoid()}`;
