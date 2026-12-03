import {
  Command,
  InvalidOptionArgumentError,
} from "@commander-js/extra-typings";
import { z } from "zod";
import { TransferReceiver } from "../../entities/skp.js";
import { createSkpApiV2 } from "../../services/apiSkpV2.js";
import { ConfigService } from "../../services/config.js";
import { parsePositiveInteger } from "../../utils/options.js";
import { mapRecipients } from "../../utils/entities.js";
import {
  getOrPromptEditor,
  getOrPromptInput,
  getOrPromptTtl,
  promptRecipients,
} from "../../utils/input.js";
import { done, result } from "../../utils/ui.js";
import { resolveTransferPassword, sendTransfer } from "../sendTransfer.js";

export function buildUploadCommand(config: ConfigService): Command<[string[]]> {
  return new Command("upload")
    .description("Send a transfer")
    .option("-T, --to <emails...>", "Recipients")
    .option("-C, --cc <emails...>", "Recipients in copy")
    .option("-B, --bcc <emails...>", "Recipients in blind copy")
    .option("-s, --subject <subject>", "Transfer subject")
    .option("-m, --message <message>", "Transfer message")
    .option("-t, --ttl <ttl>", "Time to live in days", parsePositiveInteger)
    .option("-P, --password [password]", "Transfer password")
    .argument("<files...>", "Files of the transfer")
    .action(async (args, options) => {
      config.assertFullyConfigured();

      const apiSkpV2 = createSkpApiV2(config);

      const { transfers } = await sendTransfer({
        apiSkpV2,
        paths: args,
        createReservation: () => apiSkpV2.createP2pReservation(),
        collectDetails: async () => {
          const recipients = prepareFlagRecipients({
            to: options.to,
            cc: options.cc,
            bcc: options.bcc,
          });
          if (recipients.length == 0) {
            recipients.push(...(await promptRecipients()));
          }

          const subject = await getOrPromptInput({
            key: "subject",
            message: "Subject:",
            flagValue: options.subject,
          });

          const message = await getOrPromptEditor({
            key: "message",
            message: "Message:",
            flagValue: options.message,
          });

          const environment = await apiSkpV2.fetchEnvironment();

          const ttl = await getOrPromptTtl({
            flagValue: options.ttl,
            defaultValue: environment.defaultTtl,
            values: environment.availableTtl,
          });

          const password = await resolveTransferPassword(
            options.password,
            environment.requiredProtectionLevel === "password"
          );

          return {
            recipients: recipients.map(({ email, type }) => ({
              email,
              destinationType: type,
            })),
            subject,
            message,
            ttl,
            ...(password ? { protection: "password", password } : {}),
          };
        },
      });

      done("Sent transfer");
      // every recipient gets their own transfer and link
      for (const { uid } of transfers) {
        const { recipientAddress } = await apiSkpV2.fetchTransfer(uid);
        result(
          `${recipientAddress}\t${config.get("host")}/transfer/get/${uid}`
        );
      }
    });
}

function prepareFlagRecipients({
  to,
  cc,
  bcc,
}: {
  to?: string[];
  cc?: string[];
  bcc?: string[];
}): TransferReceiver[] {
  const flagRecipients: TransferReceiver[] = [
    ...mapRecipients("to", to),
    ...mapRecipients("cc", cc),
    ...mapRecipients("bcc", bcc),
  ];

  if (flagRecipients.some((r) => z.string().email().safeParse(r.email).error)) {
    throw new InvalidOptionArgumentError(
      "Please provide valid email addresses"
    );
  }

  return flagRecipients;
}
