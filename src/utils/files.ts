import { InvalidArgumentError } from "@commander-js/extra-typings";
import fs from "fs-extra";
import path from "path";
import { ReservationRequestFile } from "../entities/skp.js";
import { ZipService } from "../services/zip.js";
import { createSpinner } from "./ui.js";

/**
 * Validates the given paths and zips directories into temporary files.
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
    if (!fs.existsSync(filePath)) {
      throw new InvalidArgumentError(
        `Provided file does not exist: '${filePath}'`
      );
    }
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
    } else if (stat.isFile()) {
      localFiles.push(filePath);
      reservationFiles.push({
        name: path.basename(filePath),
        size: stat.size,
        id: `${i}`,
      });
      continue;
    } else {
      throw new InvalidArgumentError(
        `Unsupported file type found for  '${filePath}'`
      );
    }
  }

  return { localFiles, temporaryFiles, reservationFiles };
}
