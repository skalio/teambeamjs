import colors from "ansi-colors";
import cliProgress from "cli-progress";
import { symbols } from "./symbols.js";

/**
 * Output rules shared by all commands: a command's result goes to stdout,
 * everything else (status lines, progress, prompts, errors) goes to stderr,
 * so the result can be piped or captured on its own.
 */

/** Whether a person can be asked for missing values. */
export function isInteractive(): boolean {
  return Boolean(process.stdin.isTTY && process.stderr.isTTY);
}

/** Turns colors off when stderr is no terminal or NO_COLOR is set. */
export function configureColors(): void {
  colors.enabled = Boolean(process.stderr.isTTY) && !process.env.NO_COLOR;
}

/** A status line for the user, never part of the result. */
export function status(message = ""): void {
  console.error(message);
}

/** A finished step, in the same look as a finished spinner. */
export function done(message: string): void {
  status(`${colors.green(symbols.tick)} ${message}`);
}

/** A note on the side, in the same look as a spinner's info line. */
export function info(message: string): void {
  status(`${colors.blue(symbols.info)} ${message}`);
}

/** The command's result, for scripts to read. */
export function result(message: string): void {
  console.log(message);
}

export interface Progress {
  update(value: number): void;
  stop(): void;
}

/**
 * A progress bar on stderr. Without a terminal there is no bar, only one line
 * when the work starts, so redirected output stays readable.
 */
export function startProgress({
  label,
  total,
  unit = "%",
}: {
  label: string;
  total: number;
  unit?: "%" | "count";
}): Progress {
  if (!process.stderr.isTTY) {
    status(`${label}...`);
    return { update: () => {}, stop: () => {} };
  }

  const value = unit === "%" ? "{percentage}%" : "{value}/{total}";
  const bar = new cliProgress.SingleBar(
    {
      stream: process.stderr,
      format: `${label} |${colors.cyan("{bar}")}| ${value}`,
      hideCursor: true,
    },
    cliProgress.Presets.rect
  );
  bar.start(total, 0);
  return {
    update: (current) => bar.update(current),
    stop: () => bar.stop(),
  };
}
