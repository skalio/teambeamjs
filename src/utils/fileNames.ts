import path from "path";

// characters that are path separators or not allowed in file names on Windows
// eslint-disable-next-line no-control-regex
const unsafeCharacters = /[<>:"/\\|?*\u0000-\u001f]/g;

/**
 * Turns the file names a sender gave into names that are safe to save in one
 * folder: no path parts, no characters the file system rejects, and no two
 * files with the same name.
 *
 * @param names File names as the sender gave them.
 * @param fallbacks Names to use where nothing usable is left, one per name.
 * @param reserved Names already taken in the folder.
 */
export function uniqueSafeFileNames(
  names: string[],
  fallbacks: string[],
  reserved: string[] = []
): string[] {
  const taken = new Set(reserved.map((name) => name.toLowerCase()));

  return names.map((name, index) => {
    const unique = makeUnique(safeFileName(name) ?? fallbacks[index], taken);
    taken.add(unique.toLowerCase());
    return unique;
  });
}

function safeFileName(name: string): string | undefined {
  const lastPart = name.split(/[/\\]/).pop() ?? "";
  const cleaned = lastPart
    .replace(unsafeCharacters, "_")
    // Windows drops trailing dots and spaces
    .replace(/[. ]+$/, "")
    .trim();
  return cleaned === "" ? undefined : cleaned;
}

// case-insensitive, as on the default file systems of macOS and Windows
function makeUnique(name: string, taken: Set<string>): string {
  if (!taken.has(name.toLowerCase())) return name;

  const { name: base, ext } = path.parse(name);
  for (let counter = 2; ; counter++) {
    const candidate = `${base} (${counter})${ext}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}
