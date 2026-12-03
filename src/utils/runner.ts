import delay from "./delay.js";
import { printError, UserActionRequiredError } from "./errors.js";
import { logTime } from "./output.js";
import { createSpinner } from "./ui.js";

/**
 * Runs the given function either once or repeatedly based on the interval.
 *
 * In a loop, a failed run is reported and the next run follows as planned,
 * so a short outage does not end it. Only errors the user has to fix end the
 * loop.
 *
 * @param interval Interval in seconds. If undefined, runs only once.
 * @param fn The async function to execute.
 */
export async function runWithOptionalInterval(
  interval: number | undefined,
  fn: () => Promise<void>
): Promise<void> {
  if (interval === undefined) {
    return await fn();
  }

  while (true) {
    logTime();

    try {
      await fn();
    } catch (error) {
      if (error instanceof UserActionRequiredError) throw error;
      printError(error);
      console.error();
    }

    const spinner = createSpinner(`Next run in ${interval}s...`).start();
    await delay(interval);
    spinner.stop();
  }
}
