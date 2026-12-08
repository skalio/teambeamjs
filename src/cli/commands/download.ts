import { Command } from "@commander-js/extra-typings";
import downloadsFolder from "downloads-folder";
import * as fs from "fs";
import * as path from "path";
import { Transfer } from "../../entities/skpV2.js";
import { createSkpApiV2, SkpApiV2 } from "../../services/apiSkpV2.js";
import { ConfigService } from "../../services/config.js";
import { uniqueSafeFileNames } from "../../utils/fileNames.js";
import { parsePositiveInteger } from "../../utils/options.js";
import { runWithOptionalInterval } from "../../utils/runner.js";
import { streamPromise } from "../../utils/stream.js";
import {
  createSpinner,
  displayPath,
  endFrameWithResult,
  startFrame,
  progressLabels,
  startProgress,
  status,
} from "../../utils/ui.js";

export function buildDownloadCommand(config: ConfigService): Command {
  return new Command("download")
    .description("Download transfers from your inbox")
    .option(
      "-d, --dir <directory>",
      "Path to directory where transfers will be stored"
    )
    .option(
      "-i, --interval <interval>",
      "Run in loop, with delay of <interval> seconds between checks",
      parsePositiveInteger
    )
    .option(
      "-O, --include-old",
      "Download already opened transfers as well",
      false
    )
    .option("-S, --include-sent", "Download sent transfers as well", false)
    .option(
      "-F, --use-filename",
      "Store downloaded files using their actual filenames",
      false
    )
    .action(async (options) => {
      config.assertFullyConfigured();

      const apiSkpV2 = createSkpApiV2(config);

      const targetBaseDir = options.dir
        ? path.resolve(options.dir)
        : path.join(downloadsFolder(), "transfers");

      return await runWithOptionalInterval(options.interval, async () => {
        const spinner = createSpinner("Fetching transfers...").start();
        let transfers: Transfer[];
        try {
          transfers = await fetchTransfersToDownload(
            apiSkpV2,
            {
              includeOld: options.includeOld,
              includeSent: options.includeSent,
            },
            (text) => (spinner.text = text)
          );
        } catch (error) {
          spinner.fail();
          throw error;
        }
        if (transfers.length === 0) {
          spinner.info("No new transfers found");
          return;
        }
        spinner.succeed(
          `Found ${transfers.length} transfer${transfers.length > 1 ? "s" : ""}`
        );

        for (const transfer of transfers) {
          status();
          startFrame(`Transfer ${transfer.uid}`);
          const transferFolder = path.join(targetBaseDir, transfer.uid);
          fs.mkdirSync(transferFolder, { recursive: true });
          const fileNames = options.useFilename
            ? uniqueSafeFileNames(
                transfer.objects.map((object) => object.name ?? ""),
                transfer.objects.map((object) => object.uid),
                ["transfer.json"]
              )
            : transfer.objects.map((object) => object.uid);

          const labels = progressLabels(
            fileNames.map((fileName) => `File ${fileName}`)
          );
          for (const [index, object] of transfer.objects.entries()) {
            const filePath = path.join(transferFolder, fileNames[index]);
            const progress = startProgress({
              label: labels[index],
              total: object.contentLength,
            });
            try {
              const fileStream = await apiSkpV2.streamTransferObject({
                object,
                onDownloadProgress: ({ loaded }) => progress.update(loaded),
              });
              await streamPromise(
                fileStream.pipe(fs.createWriteStream(filePath))
              );
              progress.update(object.contentLength);
            } finally {
              progress.stop();
            }
          }

          const updatedTransfer = await apiSkpV2.fetchTransfer(transfer.uid);
          fs.writeFileSync(
            path.join(transferFolder, "transfer.json"),
            JSON.stringify(updatedTransfer, null, 2)
          );
          // only once the folder is complete, so scripts can use it at once
          endFrameWithResult({
            summary: "Saved to",
            results: [transferFolder],
            display: [displayPath(transferFolder)],
          });
        }
      });
    });
}

/**
 * Lists the transfers to download, one per recipient. All pages are fetched
 * up front: downloading marks transfers as read, which would shift the pages
 * of an unread-only list.
 */
async function fetchTransfersToDownload(
  apiSkpV2: SkpApiV2,
  { includeOld, includeSent }: { includeOld: boolean; includeSent: boolean },
  onProgress: (text: string) => void
): Promise<Transfer[]> {
  const unread = includeOld ? undefined : true;
  const listName = includeSent ? "received transfers" : "transfers";

  const transfers = await apiSkpV2.fetchAllTransfers("received", {
    unread,
    onPage: (loaded, pages) =>
      onProgress(`Fetching ${listName} (page ${loaded}/${pages})...`),
  });

  if (includeSent) {
    const groups = await apiSkpV2.fetchAllTransfers("sent", {
      unread,
      onPage: (loaded, pages) =>
        onProgress(`Fetching sent transfers (page ${loaded}/${pages})...`),
    });
    const recipients = groups.flatMap((group) => group.recipients);
    for (const [index, recipient] of recipients.entries()) {
      onProgress(
        `Fetching sent transfers (transfer ${index + 1}/${recipients.length})...`
      );
      transfers.push(await apiSkpV2.fetchTransfer(recipient.transferUid));
    }
  }

  // a transfer to yourself is in both lists
  return [...new Map(transfers.map((t) => [t.uid, t])).values()];
}
