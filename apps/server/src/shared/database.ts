import type { DB } from "@tuntas/db";

export type Transaction = Parameters<Parameters<DB["transaction"]>[0]>[0];

export type Executor = DB | Transaction;
