import { TaggedError } from "better-result";

export class SimulatedBusinessesNotSeeded extends TaggedError(
  "SimulatedBusinessesNotSeeded"
)<{
  message: string;
  missing: string[];
}> {}
