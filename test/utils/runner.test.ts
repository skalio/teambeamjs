import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UserActionRequiredError } from "../../src/utils/errors.js";
import { runWithOptionalInterval } from "../../src/utils/runner.js";

vi.mock("../../src/utils/delay.js", () => ({ default: vi.fn(async () => {}) }));
vi.mock("ora", () => ({
  default: () => ({ start: () => ({ stop: () => {} }) }),
}));

describe("runWithOptionalInterval", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("runs once without an interval and passes errors on", async () => {
    const fn = vi.fn().mockRejectedValue(new Error("boom"));
    await expect(runWithOptionalInterval(undefined, fn)).rejects.toThrow(
      "boom"
    );
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("keeps looping after a failed run", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new UserActionRequiredError("run init"));

    await expect(runWithOptionalInterval(30, fn)).rejects.toThrow("run init");
    expect(fn).toHaveBeenCalledTimes(3);
  });
});
