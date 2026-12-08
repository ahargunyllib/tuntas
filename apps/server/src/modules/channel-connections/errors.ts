import { TaggedError } from "better-result";

export class BusinessNameMissing extends TaggedError("BusinessNameMissing")<{
  message: string;
}> {}
