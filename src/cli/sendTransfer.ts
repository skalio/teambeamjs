import {
  InvalidArgumentError,
  InvalidOptionArgumentError,
} from "@commander-js/extra-typings";
import colors from "ansi-colors";
import cliProgress from "cli-progress";
import fs from "fs-extra";
import ora from "ora";
import {
  CompactTransfer,
  Reservation,
  ReservationHandle,
  ReservationUpdate,
} from "../entities/skpV2.js";
import { SkpApiV2 } from "../services/apiSkpV2.js";
import {
  ReservationUploadV2Service,
  UploadFile,
} from "../services/reservationUploadV2.js";
import { ZipService } from "../services/zip.js";
import { prepareFiles } from "../utils/files.js";
import { getOrPromptSecret } from "../utils/input.js";
import { coloredSymbols, symbols } from "../utils/symbols.js";

/**
 * Sends files as a new transfer: prepares the files, asks for the transfer
 * details, then reserves, uploads and confirms. An unfinished reservation is
 * cancelled, also on Ctrl+C.
 */
export async function sendTransfer({
  apiSkpV2,
  paths,
  createReservation,
  collectDetails,
}: {
  apiSkpV2: SkpApiV2;
  paths: string[];
  createReservation: () => Promise<ReservationHandle>;
  /** Asks for the transfer details once the files are ready */
  collectDetails: () => Promise<Partial<ReservationUpdate>>;
}): Promise<{ reservation: Reservation; transfers: CompactTransfer[] }> {
  const { localFiles, temporaryFiles, reservationFiles } = await prepareFiles(
    paths,
    new ZipService()
  );

  let handle: ReservationHandle | undefined;
  let confirmed = false;

  const cleanup = async () => {
    if (handle && !confirmed) {
      await apiSkpV2.cancelReservation(handle).catch(() => {});
    }
    for (const tempFile of temporaryFiles) {
      await fs.remove(tempFile);
    }
  };

  process.on("SIGINT", async () => {
    await cleanup();
    process.exit(1);
  });

  try {
    const emptyFileIndex = reservationFiles.findIndex((f) => f.size === 0);
    if (emptyFileIndex !== -1) {
      throw new InvalidArgumentError(
        `Empty files cannot be uploaded: '${paths[emptyFileIndex]}'`
      );
    }

    const details = await collectDetails();

    const spinner = ora("Creating reservation...").start();
    try {
      handle = await createReservation();
      if (Object.keys(details).length > 0) {
        handle.reservation = await apiSkpV2.updateReservation(handle, details);
      }
    } catch (error) {
      spinner.fail();
      throw error;
    }
    spinner.succeed("Created reservation");

    const files: UploadFile[] = localFiles.map((filePath, i) => ({
      clientId: `${i}`,
      filePath,
      name: reservationFiles[i].name,
      size: reservationFiles[i].size,
    }));

    const progressBar = new cliProgress.SingleBar(
      {
        format:
          "{prefix} Transfer upload |" +
          colors.cyan("{bar}") +
          "| {percentage}%",
      },
      cliProgress.Presets.rect
    );
    progressBar.start(100, 0, { prefix: symbols.triangleRight });
    try {
      await new ReservationUploadV2Service(apiSkpV2).uploadFiles({
        handle,
        files,
        onProgress: (progress) => {
          progressBar.update(progress, {
            prefix:
              progress === 100 ? coloredSymbols.tick : symbols.triangleRight,
          });
        },
      });
    } finally {
      progressBar.stop();
    }

    const { transfers } = await apiSkpV2.confirmReservation(handle);
    confirmed = true;

    return { reservation: handle.reservation, transfers };
  } finally {
    await cleanup();
  }
}

/**
 * Resolves the transfer password from the `--password` flag, prompting when
 * the flag has no value or the server requires a password.
 */
export async function resolveTransferPassword(
  flagValue: string | true | undefined,
  required: boolean
): Promise<string | undefined> {
  if (typeof flagValue === "string") {
    if (flagValue.length <= 0) {
      throw new InvalidOptionArgumentError("Password must not be empty");
    }
    return flagValue;
  }

  if (flagValue === undefined && !required) return undefined;

  if (flagValue === undefined && !process.stdin.isTTY) {
    throw new InvalidOptionArgumentError(
      "This TeamBeam server requires a transfer password, pass it with --password"
    );
  }

  if (flagValue === undefined) {
    console.error(
      `${coloredSymbols.info} This TeamBeam server requires a transfer password`
    );
  }

  return await getOrPromptSecret({
    key: "password",
    message: "Transfer password:",
    validate: (input) => {
      if (input.length <= 0) return "Please provide a transfer password";
      return true;
    },
  });
}
