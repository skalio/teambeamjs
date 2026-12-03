import { InvalidOptionArgumentError } from "@commander-js/extra-typings";
import fs from "fs-extra";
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
import { checkFiles, prepareFiles } from "../utils/files.js";
import { getOrPromptSecret } from "../utils/input.js";
import {
  cancelFrame,
  createSpinner,
  info,
  isInteractive,
  type Progress,
  progressLabels,
  startFrame,
  startProgress,
  status,
} from "../utils/ui.js";

/**
 * Sends files as a new transfer: checks the files, asks for the transfer
 * details, then zips folders, reserves, uploads and confirms in a frame. An
 * unfinished reservation is cancelled, also on Ctrl+C. The caller closes the
 * frame with the result.
 */
export async function sendTransfer({
  apiSkpV2,
  paths,
  createReservation,
  collectDetails,
  frameTitle,
}: {
  apiSkpV2: SkpApiV2;
  paths: string[];
  createReservation: () => Promise<ReservationHandle>;
  /** Asks for the transfer details once the files are checked */
  collectDetails: () => Promise<Partial<ReservationUpdate>>;
  frameTitle: (details: Partial<ReservationUpdate>) => string;
}): Promise<{ reservation: Reservation; transfers: CompactTransfer[] }> {
  checkFiles(paths);
  const details = await collectDetails();

  status();
  startFrame(frameTitle(details));

  let temporaryFiles: string[] = [];
  let handle: ReservationHandle | undefined;
  let progress: Progress | undefined;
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
    progress?.stop();
    await cleanup();
    cancelFrame();
    process.exit(130);
  });

  try {
    const prepared = await prepareFiles(paths, new ZipService());
    const { localFiles, reservationFiles } = prepared;
    temporaryFiles = prepared.temporaryFiles;

    const spinner = createSpinner("Creating reservation...").start();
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

    // one bar per file, like download
    const labels = progressLabels(files.map(({ name }) => `File ${name}`));
    let uploading: UploadFile | undefined;
    try {
      await new ReservationUploadV2Service(apiSkpV2).uploadFiles({
        handle,
        files,
        onProgress: (file, uploadedBytes) => {
          if (file !== uploading) {
            progress?.stop();
            uploading = file;
            progress = startProgress({
              label: labels[files.indexOf(file)],
              total: file.size,
            });
          }
          progress?.update(uploadedBytes);
        },
      });
    } finally {
      progress?.stop();
      progress = undefined;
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

  if (flagValue === undefined && !isInteractive()) {
    throw new InvalidOptionArgumentError(
      "This TeamBeam server requires a transfer password, pass it with --password"
    );
  }

  if (flagValue === undefined) {
    info("This TeamBeam server requires a transfer password");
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
