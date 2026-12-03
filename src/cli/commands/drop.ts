import { Command } from "@commander-js/extra-typings";
import colors from "ansi-colors";
import { createSkpApiV2 } from "../../services/apiSkpV2.js";
import { ConfigService } from "../../services/config.js";
import { coloredSymbols } from "../../utils/symbols.js";
import { resolveTransferPassword, sendTransfer } from "../sendTransfer.js";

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

      const apiSkpV2 = createSkpApiV2(config);

      const { reservation, transfers } = await sendTransfer({
        apiSkpV2,
        paths: args,
        createReservation: () => apiSkpV2.createDropReservation(),
        collectDetails: async () => {
          const { requiredProtectionLevel } = await apiSkpV2.fetchEnvironment();
          const password = await resolveTransferPassword(
            options.password,
            requiredProtectionLevel === "password"
          );
          return password ? { protection: "password", password } : {};
        },
      });

      console.error(
        `${coloredSymbols.tick} ${colors.green.bold("Successfully created drop transfer")}`
      );
      console.log(`${config.get("host")}/transfer/get/${transfers[0].uid}`);

      const ttl = reservation.ttl;
      if (ttl) {
        const expiresAt = new Date(Date.now() + ttl * 24 * 60 * 60 * 1000);
        console.error(
          colors.italic(
            `  Expires on ${expiresAt.toLocaleDateString("en-CA")} (${ttl} day${ttl === 1 ? "" : "s"})`
          )
        );
      }
    });
}
