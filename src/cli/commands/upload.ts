import {
  Command,
  InvalidOptionArgumentError,
} from "@commander-js/extra-typings";
import { z } from "zod";
import { TransferReceiver } from "../../entities/skp.js";
import { createSkpApiV2, type SkpApiV2 } from "../../services/apiSkpV2.js";
import { ConfigService } from "../../services/config.js";
import { parsePositiveInteger } from "../../utils/options.js";
import { mapRecipients } from "../../utils/entities.js";
import {
  getOrPromptEditor,
  getOrPromptInput,
  getOrPromptTtl,
  promptRecipients,
} from "../../utils/input.js";
import { endFrameWithResult } from "../../utils/ui.js";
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
        frameTitle: ({ recipients = [] }) =>
          recipients.length === 1
            ? `Transfer to ${recipients[0].email}`
            : `Transfer to ${recipients.length} recipients`,
      });

      // every recipient gets their own transfer and link
      const links: { address: string; link: string }[] = [];
      for (const { uid } of transfers) {
        links.push({
          address: await fetchRecipientAddress(apiSkpV2, uid),
          link: `${config.get("host")}/transfer/get/${uid}`,
        });
      }
      const width = Math.max(...links.map(({ address }) => address.length));
      endFrameWithResult({
        summary:
          links.length === 1 ? "Sent to" : `Sent to ${links.length} recipients`,
        results: links.map(({ address, link }) => `${address}\t${link}`),
        display:
          links.length === 1
            ? [[links[0].address, links[0].link].filter(Boolean).join(": ")]
            : links.map(
                ({ address, link }) => `${address.padEnd(width)}  ${link}`
              ),
      });
    });
}

/**
 * The transfer is already sent, so a failed lookup only leaves the address
 * out instead of failing the upload.
 */
async function fetchRecipientAddress(
  apiSkpV2: SkpApiV2,
  uid: string
): Promise<string> {
  try {
    return (await apiSkpV2.fetchTransfer(uid)).recipientAddress;
  } catch {
    return "";
  }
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
