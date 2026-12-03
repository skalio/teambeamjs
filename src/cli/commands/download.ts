import { Command } from "@commander-js/extra-typings";
import colors from "ansi-colors";
import cliProgress from "cli-progress";
import downloadsFolder from "downloads-folder";
import * as fs from "fs";
import * as path from "path";
import { Transfer, TransferGroup } from "../../entities/skpV2.js";
import { createSkpApiV2, SkpApiV2 } from "../../services/apiSkpV2.js";
import { ConfigService } from "../../services/config.js";
import { parsePositiveInteger } from "../../utils/options.js";
import { uniqueSafeFileNames } from "../../utils/fileNames.js";
import { runWithOptionalInterval } from "../../utils/runner.js";
import { streamPromise } from "../../utils/stream.js";
import { coloredSymbols, symbols } from "../../utils/symbols.js";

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
    .option("-O, --include-old", "Download previously transfers as well", false)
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
        console.log(`${symbols.triangleRightOutlined} Fetching transfers...`);

        const transfers = await fetchTransfersToDownload(apiSkpV2, {
          includeOld: options.includeOld,
          includeSent: options.includeSent,
        });

        if (transfers.length > 0) {
          console.log(
            `${symbols.triangleRight} ${transfers.length} transfer${transfers.length > 1 ? "s" : ""} found. Downloading...`
          );
          console.log();

          for (const transfer of transfers) {
            console.log(
              `${coloredSymbols.stepPrefix} Transfer ${transfer.uid}`
            );
            console.log(coloredSymbols.stepGap);
            const multibar = new cliProgress.MultiBar(
              {
                clearOnComplete: false,
                hideCursor: true,
                format:
                  "{prefix} File {filename} |" +
                  colors.cyan("{bar}") +
                  "| {percentage}%",
              },
              cliProgress.Presets.rect
            );
            const recipientFolder = path.join(targetBaseDir, transfer.uid);
            fs.mkdirSync(recipientFolder, { recursive: true });
            const fileNames = options.useFilename
              ? uniqueSafeFileNames(
                  transfer.objects.map((object) => object.name ?? ""),
                  transfer.objects.map((object) => object.uid),
                  ["transfer.json"]
                )
              : transfer.objects.map((object) => object.uid);
            for (const [index, object] of transfer.objects.entries()) {
              const fileName = fileNames[index];
              const filePath = path.join(recipientFolder, fileName);

              const bar = multibar.create(object.contentLength, 0, {
                filename: fileName,
                prefix: coloredSymbols.stepActive,
              });

              const fileStream = await apiSkpV2.streamTransferObject({
                object,
                onDownloadProgress: ({ loaded }) => {
                  bar.update(loaded, {
                    prefix:
                      loaded === object.contentLength
                        ? coloredSymbols.stepSuccess
                        : coloredSymbols.stepActive,
                  });
                },
              });
              const writeStream = fs.createWriteStream(filePath);
              const out = fileStream.pipe(writeStream);
              await streamPromise(out);
              bar.update(object.contentLength);
              bar.stop();
            }
            multibar.stop();

            const updatedTransfer = await apiSkpV2.fetchTransfer(transfer.uid);
            const jsonPath = path.join(recipientFolder, "transfer.json");
            const jsonStream = fs.createWriteStream(jsonPath);
            jsonStream.write(JSON.stringify(updatedTransfer, null, 2));
            jsonStream.end();
            console.log(coloredSymbols.stepGap);
            console.log(
              `${coloredSymbols.stepSuffix} ${colors.green("Done!")}`
            );
            console.log();
          }
        } else {
          console.log(`${symbols.triangleRight} No new transfers found`);
        }

        console.log();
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
