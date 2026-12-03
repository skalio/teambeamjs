import colors from "ansi-colors";
import cliProgress from "cli-progress";
import ora, { type Ora } from "ora";
import { onExit } from "signal-exit";
import { coloredSymbols, symbols } from "./symbols.js";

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

/** A spinner on stderr that follows the color setting. */
export function createSpinner(text: string): Ora {
  return ora({ text, color: colors.enabled ? "cyan" : false });
}

/** The command's result, for scripts to read. */
export function result(message: string): void {
  console.log(message);
}

/**
 * Opens a frame that groups the steps of one task:
 * a title line, the steps, then a closing line from `endFrame`.
 */
export function startFrame(title: string): void {
  status(`${symbols.frameStart} ${title}`);
  status(symbols.frameGap);
}

/** Closes a frame opened with `startFrame`. */
export function endFrame(message: string): void {
  status(symbols.frameGap);
  status(`${symbols.frameEnd} ${message}`);
}

/** A finished step inside a frame. */
export function step(message: string): void {
  status(`${coloredSymbols.stepDone} ${message}`);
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
    status(`${symbols.stepActive} ${label}...`);
    return { update: () => {}, stop: () => {} };
  }

  const value = unit === "%" ? "{percentage}%" : "{value}/{total}";
  const bar = new cliProgress.SingleBar(
    {
      stream: process.stderr,
      format: `{step} ${label} |${colors.cyan("{bar}")}| ${value}`,
      hideCursor: true,
    },
    cliProgress.Presets.rect
  );
  bar.start(total, 0, { step: coloredSymbols.stepActive });
  // the bar turns off line wrapping and the cursor, give both back on Ctrl+C
  const removeExitHook = onExit(() => bar.stop());
  return {
    update: (current) =>
      bar.update(current, {
        step:
          current >= total
            ? coloredSymbols.stepDone
            : coloredSymbols.stepActive,
      }),
    stop: () => {
      removeExitHook();
      bar.stop();
    },
  };
}
