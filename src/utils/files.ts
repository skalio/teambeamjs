import { InvalidArgumentError } from "@commander-js/extra-typings";
import fs from "fs-extra";
import path from "path";
import { ReservationRequestFile } from "../entities/skp.js";
import { ZipService } from "../services/zip.js";
import { createSpinner } from "./ui.js";

/**
 * Fails early on paths that cannot be sent: missing, unsupported or empty
 * files. The server would leave an empty file out of the transfer silently.
 */
export function checkFiles(filePaths: string[]): void {
  for (const filePath of filePaths) {
    if (!fs.existsSync(filePath)) {
      throw new InvalidArgumentError(
        `Provided file does not exist: '${filePath}'`
      );
    }
    const stat = fs.statSync(filePath);
    if (!stat.isDirectory() && !stat.isFile()) {
      throw new InvalidArgumentError(
        `Unsupported file type found for '${filePath}'`
      );
    }
    if (stat.isFile() && stat.size === 0) {
      throw new InvalidArgumentError(
        `Empty files cannot be uploaded: '${filePath}'`
      );
    }
  }
}

/**
 * Zips directories into temporary files. Expects paths that passed
 * `checkFiles`.
 */
export async function prepareFiles(
  filePaths: string[],
  zipService: ZipService
): Promise<{
  localFiles: string[];
  temporaryFiles: string[];
  reservationFiles: ReservationRequestFile[];
}> {
  const localFiles: string[] = [];
  const temporaryFiles: string[] = [];
  const reservationFiles: ReservationRequestFile[] = [];

  for (const [i, filePath] of filePaths.entries()) {
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      const spinner = createSpinner(
        `Creating zip file for '${filePath}'...`
      ).start();
      const zipPath = await zipService
        .zipDirectory(filePath)
        .catch((error: unknown) => {
          spinner.fail();
          throw error;
        });
      spinner.succeed(`Created zip file for '${filePath}'`);
      const zipStat = fs.statSync(zipPath);
      localFiles.push(zipPath);
      temporaryFiles.push(zipPath);
      reservationFiles.push({
        name: path.basename(zipPath),
        size: zipStat.size,
        id: `${i}`,
      });
      continue;
    }
    localFiles.push(filePath);
    reservationFiles.push({
      name: path.basename(filePath),
      size: stat.size,
      id: `${i}`,
    });
  }

  return { localFiles, temporaryFiles, reservationFiles };
}
