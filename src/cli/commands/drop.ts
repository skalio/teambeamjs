import {
  Command,
  InvalidArgumentError,
  InvalidOptionArgumentError,
} from "@commander-js/extra-typings";
import colors from "ansi-colors";
import cliProgress from "cli-progress";
import fs from "fs-extra";
import ora from "ora";
import { ReservationHandle } from "../../entities/skpV2.js";
import { createSkpApi } from "../../services/apiSkp.js";
import { createSkpApiV2 } from "../../services/apiSkpV2.js";
import { ConfigService } from "../../services/config.js";
import {
  ReservationUploadV2Service,
  UploadFile,
} from "../../services/reservationUploadV2.js";
import { ZipService } from "../../services/zip.js";
import { prepareFiles } from "../../utils/files.js";
import { getOrPromptSecret } from "../../utils/input.js";
import { coloredSymbols, symbols } from "../../utils/symbols.js";

export function buildDropCommand(config: ConfigService): Command<[string[]]> {
  return new Command("drop")
    .description("Upload files and get a download link to share yourself")
    .option(
      "-P, --password [password]",
      "Transfer password (prompts if no value given)"
    )
    .argument("<files...>", "Files and folders to upload (folders are zipped)")
    .action(async (args, options) => {
      config.assertFullyConfigured();

      const apiSkp = createSkpApi(config);
      const apiSkpV2 = createSkpApiV2(config);
      const uploadService = new ReservationUploadV2Service(apiSkpV2);

      const { localFiles, temporaryFiles, reservationFiles } =
        await prepareFiles(args, new ZipService());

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
            `Empty files cannot be uploaded: '${args[emptyFileIndex]}'`
          );
        }

        const { transferPasswordRequired } = await apiSkp.fetchEnvironment();
        const password = await resolvePassword(
          options.password,
          transferPasswordRequired
        );

        const spinner = ora("Creating drop reservation...").start();
        try {
          handle = await apiSkpV2.createDropReservation();
          if (password) {
            await apiSkpV2.updateReservation(handle, {
              protection: "password",
              password,
            });
          }
        } catch (error) {
          spinner.fail();
          throw error;
        }
        spinner.succeed("Created drop reservation");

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
          await uploadService.uploadFiles({
            handle,
            files,
            onProgress: (progress) => {
              progressBar.update(progress, {
                prefix:
                  progress === 100
                    ? coloredSymbols.tick
                    : symbols.triangleRight,
              });
            },
          });
        } finally {
          progressBar.stop();
        }

        const { transfers } = await apiSkpV2.confirmReservation(handle);
        confirmed = true;

        console.error(
          `${coloredSymbols.tick} ${colors.green.bold("Successfully created drop transfer")}`
        );
        console.log(`${config.get("host")}/transfer/get/${transfers[0].uid}`);

        const ttl = handle.reservation.ttl;
        if (ttl) {
          const expiresAt = new Date(Date.now() + ttl * 24 * 60 * 60 * 1000);
          console.error(
            colors.italic(
              `  Expires on ${expiresAt.toLocaleDateString("en-CA")} (${ttl} day${ttl === 1 ? "" : "s"})`
            )
          );
        }
      } finally {
        await cleanup();
      }
    });
}

async function resolvePassword(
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
