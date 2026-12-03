import { Command } from "@commander-js/extra-typings";
import colors from "ansi-colors";
import { Transfer } from "../../entities/skpV2.js";
import { createSkpApi } from "../../services/apiSkp.js";
import { createSkpApiV2 } from "../../services/apiSkpV2.js";
import { ConfigService } from "../../services/config.js";
import { parsePositiveInteger } from "../../utils/options.js";
import { runWithOptionalInterval } from "../../utils/runner.js";
import { coloredSymbols } from "../../utils/symbols.js";
import {
  createSpinner,
  endFrame,
  startFrame,
  startProgress,
} from "../../utils/ui.js";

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
        startFrame(`Copy into archive folder ${folderIdx}`);
        const spinner = createSpinner("Fetching transfers...").start();
        let transfers: Transfer[];
        try {
          // the server marks a copied transfer as read, so each is copied once
          transfers = await apiSkpV2.fetchAllTransfers("received", {
            unread: true,
            onPage: (loaded, pages) =>
              (spinner.text = `Fetching transfers (page ${loaded}/${pages})...`),
          });
        } catch (error) {
          spinner.fail();
          throw error;
        }
        if (transfers.length === 0) {
          spinner.stop();
          endFrame("No new transfers found");
          return;
        }
        const count = `${transfers.length} transfer${transfers.length > 1 ? "s" : ""}`;
        spinner.stopAndPersist({
          symbol: coloredSymbols.stepDone,
          text: `Found ${count} to copy`,
        });

        const progress = startProgress({
          label: "Copying",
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
        endFrame(colors.green("Done!"));
      });
    });
}
