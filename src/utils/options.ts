import { InvalidOptionArgumentError } from "@commander-js/extra-typings";

/** Option parser for whole numbers of at least 1, e.g. `--interval 30`. */
export function parsePositiveInteger(value: string): number {
  if (!/^\d+$/.test(value.trim()) || Number(value) < 1) {
    throw new InvalidOptionArgumentError(
      "Must be a whole number of at least 1."
    );
  }
  return Number(value);
}
