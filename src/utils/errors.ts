import {
  InvalidArgumentError,
  InvalidOptionArgumentError,
} from "@commander-js/extra-typings";
import colors from "ansi-colors";
import { isAxiosError } from "axios";
import { coloredSymbols } from "./symbols.js";
import { failFrame } from "./ui.js";

/**
 * An error only the user can fix, e.g. by running `teambeamjs init`.
 * Watch loops stop on it instead of trying again.
 */
export class UserActionRequiredError extends Error {}

/**
 * Prints an error to stderr: what kind it is, the message and any details
 * the server sent along.
 */
export function printError(err: unknown): void {
  failFrame();
  const { prefix, message, details } = describeError(err);

  console.error(
    colors.red.bold(`\n${coloredSymbols.cross} ${prefix}:`),
    message
  );
  for (const detail of details) {
    console.error(colors.red(`  • ${detail}`));
  }
}

function describeError(err: unknown): {
  prefix: string;
  message: string;
  details: string[];
} {
  if (err instanceof InvalidArgumentError) {
    return { prefix: "Invalid argument", message: err.message, details: [] };
  }
  if (err instanceof InvalidOptionArgumentError) {
    return { prefix: "Invalid option", message: err.message, details: [] };
  }
  if (isAxiosError(err)) {
    const apiError = err.response?.data?.error;
    if (apiError) {
      return {
        prefix: "API error",
        message: `${apiError.message} (code ${apiError.code})`,
        details: Array.isArray(apiError.details) ? apiError.details : [],
      };
    }
    if (err.response) {
      return {
        prefix: "HTTP error",
        message: `Received ${err.response.status} response from server.`,
        details: [],
      };
    }
    if (err.request) {
      return {
        prefix: "HTTP error",
        message: "No response received from server.",
        details: [],
      };
    }
    return { prefix: "HTTP error", message: err.message, details: [] };
  }
  if (err instanceof UserActionRequiredError) {
    return { prefix: "Error", message: err.message, details: [] };
  }
  const message = err instanceof Error ? err.message : String(err);
  return { prefix: "Unexpected error", message, details: [] };
}
