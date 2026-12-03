import { Command } from "@commander-js/extra-typings";
import colors from "ansi-colors";
import cliProgress from "cli-progress";
import { Transfer } from "../../entities/skpV2.js";
import { createSkpApi } from "../../services/apiSkp.js";
import { createSkpApiV2, SkpApiV2 } from "../../services/apiSkpV2.js";
import { ConfigService } from "../../services/config.js";
import { parsePositiveInteger } from "../../utils/options.js";
import { runWithOptionalInterval } from "../../utils/runner.js";
import { coloredSymbols } from "../../utils/symbols.js";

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
        console.log(`${coloredSymbols.stepPrefix} Fetching transfers...`);
        const transfers = await fetchUnreadTransfers(apiSkpV2);

        if (transfers.length !== 0) {
          console.log(
            `${coloredSymbols.stepSuccess} Found ${transfers.length} transfer${transfers.length > 1 ? "s" : ""} to copy`
          );
          console.log(`${coloredSymbols.stepGap}`);
          console.log(
            `${coloredSymbols.stepGap} Copying into archive folder ${folderIdx}...`
          );

          const bar = new cliProgress.SingleBar(
            {
              clearOnComplete: false,
              hideCursor: true,
              format: `{prefix} [{bar}] {value}/{total} transfer${transfers.length > 1 ? "s" : ""}`,
            },
            cliProgress.Presets.shades_classic
          );

          bar.start(transfers.length, 0, {
            prefix: coloredSymbols.stepActive,
          });

          for (const transfer of transfers) {
            await apiSkp.copyTransferToArchive({
              recipientId: transfer.uid,
              folderIdx,
            });
            bar.increment();
          }

          bar.update(transfers.length, { prefix: coloredSymbols.stepSuccess });

          bar.stop();
          console.log(`${coloredSymbols.stepGap}`);
          console.log(coloredSymbols.stepSuffix + colors.green(" Done!\n"));
        } else {
          console.log(`${coloredSymbols.stepGap}`);
          console.log(`${coloredSymbols.stepSuffix} No new transfers found\n`);
        }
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
