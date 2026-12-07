import { describe, expect, it } from "vitest";
import { uniqueSafeFileNames } from "../../src/utils/fileNames.js";

describe("uniqueSafeFileNames", () => {
  const names = (input: string[], reserved: string[] = []) =>
    uniqueSafeFileNames(
      input,
      input.map((_, i) => `object${i}`),
      reserved
    );

  it("keeps ordinary names", () => {
    expect(names(["report.pdf", "Übersicht 2026.xlsx"])).toEqual([
      "report.pdf",
      "Übersicht 2026.xlsx",
    ]);
  });

  it("drops path parts", () => {
    expect(
      names(["../../.bashrc", "/etc/passwd", "..\\..\\evil.exe", "a/b/c.txt"])
    ).toEqual([".bashrc", "passwd", "evil.exe", "c.txt"]);
  });

  it("falls back when nothing usable is left", () => {
    expect(names(["..", ".", "", "dir/", "   "])).toEqual([
      "object0",
      "object1",
      "object2",
      "object3",
      "object4",
    ]);
  });

  it("replaces characters the file system rejects", () => {
    expect(names(['a:b*c?"d<e>f|g.txt', "tab\there.txt", "name. . "])).toEqual([
      "a_b_c__d_e_f_g.txt",
      "tab_here.txt",
      "name",
    ]);
  });

  it("keeps every file of the same name", () => {
    expect(names(["a.txt", "a.txt", "A.TXT", "a (2).txt"])).toEqual([
      "a.txt",
      "a (2).txt",
      "A (3).TXT",
      "a (2) (2).txt",
    ]);
  });

  it("does not take reserved names", () => {
    expect(names(["transfer.json"], ["transfer.json"])).toEqual([
      "transfer (2).json",
    ]);
  });
});
