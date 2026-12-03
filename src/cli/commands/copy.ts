import { Command } from "@commander-js/extra-typings";
import { Transfer } from "../../entities/skpV2.js";
import { createSkpApi } from "../../services/apiSkp.js";
import { createSkpApiV2, SkpApiV2 } from "../../services/apiSkpV2.js";
import { ConfigService } from "../../services/config.js";
import { parsePositiveInteger } from "../../utils/options.js";
import { runWithOptionalInterval } from "../../utils/runner.js";
import { createSpinner, done, startProgress } from "../../utils/ui.js";

export function buildCopyCommand(config: ConfigService): Command {
  return new Command("copy")
    .description("Copy transfers from your inbox to an archive folder")
    .requiredOption(
      "-f, --folder <folderIdx>",
      "Archive folder ID where to copy the transfer into",
      parsePositiveInteger
    )
    .option(
      "-i, --interval <interval>",
      "Run in loop, with delay of <interval> seconds between checks",
      parsePositiveInteger
    )
    .action(async (options) => {
      config.assertFullyConfigured();

      const apiSkp = createSkpApi(config);
      const apiSkpV2 = createSkpApiV2(config);

      const { folder: folderIdx, interval } = options;

      await runWithOptionalInterval(interval, async () => {
        const spinner = createSpinner("Fetching transfers...").start();
        let transfers: Transfer[];
        try {
          transfers = await fetchUnreadTransfers(apiSkpV2);
        } catch (error) {
          spinner.fail();
          throw error;
        }
        if (transfers.length === 0) {
          spinner.info("No new transfers found");
          return;
        }
        const count = `${transfers.length} transfer${transfers.length > 1 ? "s" : ""}`;
        spinner.succeed(`Found ${count} to copy`);

        const progress = startProgress({
          label: `Copying into archive folder ${folderIdx}`,
          total: transfers.length,
          unit: "count",
        });
        try {
          for (const [index, transfer] of transfers.entries()) {
            await apiSkp.copyTransferToArchive({
              recipientId: transfer.uid,
              folderIdx,
            });
            progress.update(index + 1);
          }
        } finally {
          progress.stop();
        }
        done(`Copied ${count} into archive folder ${folderIdx}`);
      });
    });
}

/**
 * Lists all unread received transfers. The server marks a transfer as read
 * once it is copied, so each one is copied only once.
 */
async function fetchUnreadTransfers(apiSkpV2: SkpApiV2): Promise<Transfer[]> {
  const transfers: Transfer[] = [];
  for (let page = 0, hasMore = true; hasMore; page++) {
    const result = await apiSkpV2.fetchTransfers("received", {
      page,
      unread: true,
    });
    transfers.push(...result.transfers);
    hasMore = result.hasMore;
  }
  return transfers;
}
