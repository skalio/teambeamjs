import { afterEach, describe, expect, it, vi } from "vitest";
import {
  done,
  endFrame,
  info,
  progressLabels,
  result,
  startFrame,
  startProgress,
  status,
} from "../../src/utils/ui.js";

describe("ui", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("writes the result to stdout and everything else to stderr", () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    result("https://example.com/transfer/get/abc");
    status("Working");
    done("Done");
    info("Note");

    expect(log.mock.calls).toEqual([["https://example.com/transfer/get/abc"]]);
    expect(error).toHaveBeenCalledTimes(3);
  });

  it("prints one line instead of a bar without a terminal", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const isTTY = process.stderr.isTTY;
    process.stderr.isTTY = false;
    try {
      const progress = startProgress({ label: "Uploading", total: 100 });
      progress.update(50);
      progress.update(100);
      progress.stop();
    } finally {
      process.stderr.isTTY = isTTY;
    }

    expect(error.mock.calls).toEqual([["◇ Uploading..."]]);
  });
});

describe("frames", () => {
  it("wraps steps between a title and a closing line", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    startFrame("Transfer abc");
    endFrame("Done!");
    expect(error.mock.calls).toEqual([
      ["┌ Transfer abc"],
      ["│"],
      ["│"],
      ["└ Done!"],
    ]);
    error.mockRestore();
  });
});

describe("progressLabels", () => {
  function inTerminal<T>(columns: number, run: () => T): T {
    const { isTTY, columns: before } = process.stderr;
    process.stderr.isTTY = true;
    process.stderr.columns = columns;
    try {
      return run();
    } finally {
      process.stderr.isTTY = isTTY;
      process.stderr.columns = before;
    }
  }

  it("pads the labels of a group to one width", () => {
    const labels = inTerminal(120, () =>
      progressLabels(["File a.txt", "File report.pdf"])
    );
    expect(labels).toEqual(["File a.txt     ", "File report.pdf"]);
  });

  it("shortens labels too long for the terminal in the middle", () => {
    const [label] = inTerminal(80, () =>
      progressLabels([`File ${"x".repeat(60)}.pdf`])
    );
    expect(label).toHaveLength(30);
    expect(label).toMatch(/^File x+…x+\.pdf$/);
  });

  it("leaves the labels alone without a terminal", () => {
    const isTTY = process.stderr.isTTY;
    process.stderr.isTTY = false;
    try {
      expect(progressLabels(["File a", "File bbb"])).toEqual([
        "File a",
        "File bbb",
      ]);
    } finally {
      process.stderr.isTTY = isTTY;
    }
  });
});
