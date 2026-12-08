import { z } from "zod";

export const failureMessage = z.union([
  z.instanceof(Error).transform(({ message }) => message),
  z.unknown().transform(() => "Unknown failure"),
]);
