import colors from "ansi-colors";
import cliProgress from "cli-progress";
import os from "os";
import ora, { type Ora } from "ora";
import { onExit } from "signal-exit";
import { coloredSymbols, symbols } from "./symbols.js";

/**
 * Output rules shared by all commands (`drop` with sendTransfer shows them all):
 *
 * - The result goes to stdout, everything else (status, progress, prompts,
 *   errors) to stderr, so scripts can capture the result on its own. Print
 *   only through these helpers, lint flags console calls elsewhere.
 * - Check the arguments, then ask for missing values, then open the frame,
 *   so wrong input fails before any work starts.
 * - Every prompt has a flag. Without a terminal nothing is asked: a missing
 *   value fails with the flag to pass (the getOrPrompt helpers do this).
 * - A frame groups the steps of one unit of work between a ┌ title and a
 *   └ closing line. ◇ marks a running step, ◆ a finished one, ✔ a finished
 *   step outside a frame.
 * - The result ends the frame via endFrameWithResult: in the closing line in
 *   a terminal, as plain lines when stdout is piped.
 * - Errors close the frame with "Failed" (printError), Ctrl+C with
 *   "Cancelled".
 * - Progress bars of one group get their labels from progressLabels so the
 *   bars line up.
 * - Without a terminal there are no colors, spinners or bars, only one line
 *   per step.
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

/** The command's result, for scripts to read. */
export function result(message: string): void {
  console.log(message);
}

let frameOpen = false;

/** The marker of a finished step: ◆ inside a frame, ✔ outside. */
function doneSymbol(): string {
  return frameOpen ? coloredSymbols.stepDone : coloredSymbols.tick;
}

/** A finished step. */
export function done(message: string): void {
  status(`${doneSymbol()} ${message}`);
}

/** A note on the side. */
export function info(message: string): void {
  status(`${coloredSymbols.info} ${message}`);
}

/** Opens a frame. Ctrl+C closes it with "Cancelled". */
export function startFrame(title: string): void {
  status(`${symbols.frameStart} ${title}`);
  status(symbols.frameGap);
  frameOpen = true;
}

/** Closes the open frame with the given closing line. */
export function endFrame(message: string = colors.green("Done!")): void {
  if (!frameOpen) return;
  frameOpen = false;
  status(symbols.frameGap);
  status(`${symbols.frameEnd} ${message}`);
}

/** Closes the open frame, if any, before an error is printed. */
export function failFrame(): void {
  endFrame(colors.red("Failed"));
}

/** Closes the open frame, if any, when the user cancels. */
export function cancelFrame(): void {
  endFrame(colors.yellow("Cancelled"));
}

// after everything else, e.g. after a progress bar gave its line back
onExit(
  (_code, signal) => {
    if (signal) cancelFrame();
  },
  { alwaysLast: true }
);

/**
 * Closes the open frame with the command's result. Scripts read the result
 * from stdout as plain lines. When stdout is a terminal, a person reads it,
 * so the result is shown in the closing line instead.
 *
 * @param summary Leads the closing line in a terminal, e.g. "Saved to"
 * @param results The plain result lines
 * @param display How the results read in a terminal, one per line
 */
export function endFrameWithResult({
  summary,
  results,
  display = results,
}: {
  summary: string;
  results: string[];
  display?: string[];
}): void {
  if (!process.stdout.isTTY) {
    endFrame();
    results.forEach(result);
    return;
  }

  frameOpen = false;
  status(symbols.frameGap);
  const closing = `${symbols.frameEnd} ${colors.green(summary)}`;
  if (display.length === 1) {
    result(`${closing} ${display[0]}`);
  } else {
    result(closing);
    display.forEach((line) => result(`  ${line}`));
  }
}

/** Shortens a path in the home folder to ~ for display. */
export function displayPath(filePath: string): string {
  const home = os.homedir();
  return filePath.startsWith(home + "/")
    ? `~${filePath.slice(home.length)}`
    : filePath;
}

export interface Spinner {
  start(): Spinner;
  set text(text: string);
  succeed(text?: string): void;
  fail(text?: string): void;
  info(text: string): void;
  stop(): void;
}

/**
 * A spinner on stderr. Without a terminal it prints one ◇ line when it starts
 * and its final line, nothing in between.
 */
export function createSpinner(text: string): Spinner {
  if (!process.stderr.isTTY) {
    return new PlainSpinner(text);
  }
  return new TerminalSpinner(
    ora({ text, color: colors.enabled ? "cyan" : false })
  );
}

class TerminalSpinner implements Spinner {
  constructor(private readonly ora: Ora) {}

  start(): Spinner {
    this.ora.start();
    return this;
  }

  set text(text: string) {
    this.ora.text = text;
  }

  succeed(text?: string): void {
    this.ora.stopAndPersist({ symbol: doneSymbol(), text });
  }

  fail(text?: string): void {
    this.ora.stopAndPersist({ symbol: coloredSymbols.cross, text });
  }

  info(text: string): void {
    this.ora.stopAndPersist({ symbol: coloredSymbols.info, text });
  }

  stop(): void {
    this.ora.stop();
  }
}

class PlainSpinner implements Spinner {
  constructor(private currentText: string) {}

  start(): Spinner {
    status(`${symbols.stepActive} ${this.currentText}`);
    return this;
  }

  set text(text: string) {
    this.currentText = text;
  }

  succeed(text?: string): void {
    status(`${doneSymbol()} ${text ?? this.currentText}`);
  }

  fail(text?: string): void {
    status(`${coloredSymbols.cross} ${text ?? this.currentText}`);
  }

  info(text: string): void {
    status(`${coloredSymbols.info} ${text}`);
  }

  stop(): void {}
}

const barSize = 40;
// keeps the bars close to their labels
const maxLabelWidth = 40;

/**
 * Labels for a group of progress bars, padded to one width so the bars line
 * up. Long labels are shortened in the middle, keeping the end of a file
 * name. Without a terminal they stay as they are.
 */
export function progressLabels(labels: string[]): string[] {
  if (!process.stderr.isTTY) return labels;

  // room left next to the step symbol, the bar and "100%"
  const room = (process.stderr.columns ?? 80) - barSize - 10;
  const width = Math.min(
    Math.max(...labels.map((label) => label.length)),
    Math.max(Math.min(room, maxLabelWidth), 20)
  );
  return labels.map((label) => shorten(label, width).padEnd(width));
}

function shorten(text: string, width: number): string {
  if (text.length <= width) return text;
  const tail = Math.floor((width - 1) / 2);
  return `${text.slice(0, width - 1 - tail)}…${text.slice(text.length - tail)}`;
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
      barsize: barSize,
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
