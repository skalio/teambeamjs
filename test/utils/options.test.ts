import { describe, expect, it } from "vitest";
import { parsePositiveInteger } from "../../src/utils/options.js";

describe("parsePositiveInteger", () => {
  it("accepts whole numbers of at least 1", () => {
    expect(parsePositiveInteger("30")).toBe(30);
    expect(parsePositiveInteger(" 7 ")).toBe(7);
  });

  it.each(["abc", "0", "-5", "1.5", "10s", ""])("rejects '%s'", (value) => {
    expect(() => parsePositiveInteger(value)).toThrow("whole number");
  });
});
