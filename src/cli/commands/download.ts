import { Command } from "@commander-js/extra-typings";
import downloadsFolder from "downloads-folder";
import * as fs from "fs";
import * as path from "path";
import { Transfer, TransferGroup } from "../../entities/skpV2.js";
import { createSkpApiV2, SkpApiV2 } from "../../services/apiSkpV2.js";
import { ConfigService } from "../../services/config.js";
import { uniqueSafeFileNames } from "../../utils/fileNames.js";
import { parsePositiveInteger } from "../../utils/options.js";
import { runWithOptionalInterval } from "../../utils/runner.js";
import { streamPromise } from "../../utils/stream.js";
import { createSpinner, done, result, startProgress } from "../../utils/ui.js";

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
    .option("-O, --include-old", "Download already opened transfers as well", false)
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
          transfers = await fetchTransfersToDownload(apiSkpV2, {
            includeOld: options.includeOld,
            includeSent: options.includeSent,
          });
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
          const transferFolder = path.join(targetBaseDir, transfer.uid);
          fs.mkdirSync(transferFolder, { recursive: true });
          const fileNames = options.useFilename
            ? uniqueSafeFileNames(
                transfer.objects.map((object) => object.name ?? ""),
                transfer.objects.map((object) => object.uid),
                ["transfer.json"]
              )
            : transfer.objects.map((object) => object.uid);

          for (const [index, object] of transfer.objects.entries()) {
            const filePath = path.join(transferFolder, fileNames[index]);
            const progress = startProgress({
              label: `Downloading ${fileNames[index]}`,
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
            result(filePath);
          }

          const updatedTransfer = await apiSkpV2.fetchTransfer(transfer.uid);
          fs.writeFileSync(
            path.join(transferFolder, "transfer.json"),
            JSON.stringify(updatedTransfer, null, 2)
          );
          done(`Downloaded transfer ${transfer.uid} into ${transferFolder}`);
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
  { includeOld, includeSent }: { includeOld: boolean; includeSent: boolean }
): Promise<Transfer[]> {
  const unread = includeOld ? undefined : true;
  const transfers: Transfer[] = [];

  for (let page = 0, hasMore = true; hasMore; page++) {
    const result = await apiSkpV2.fetchTransfers("received", { page, unread });
    transfers.push(...result.transfers);
    hasMore = result.hasMore;
  }

  if (includeSent) {
    const groups: TransferGroup[] = [];
    for (let page = 0, hasMore = true; hasMore; page++) {
      const result = await apiSkpV2.fetchTransfers("sent", { page });
      groups.push(...result.transfers);
      hasMore = result.hasMore;
    }
    // A sent transfer counts as unread until its recipient opened it.
    // Transfers to yourself are in both lists.
    const received = new Set(transfers.map((transfer) => transfer.uid));
    const recipients = groups
      .flatMap((group) => group.recipients)
      .filter((recipient) => includeOld || recipient.accessedAt === null)
      .filter((recipient) => !received.has(recipient.transferUid));
    for (const recipient of recipients) {
      transfers.push(await apiSkpV2.fetchTransfer(recipient.transferUid));
    }
  }

  return transfers;
}
