import { Command } from "@commander-js/extra-typings";
import axios from "axios";
import os from "os";
import { config } from "../services/config.js";
import { printError } from "../utils/errors.js";
import { cancelFrame, configureColors } from "../utils/ui.js";
import { buildCopyCommand } from "./commands/copy.js";
import { addDebugCommands } from "./commands/debug.js";
import { buildDropCommand } from "./commands/drop.js";
import { buildDownloadCommand } from "./commands/download.js";
import { buildInitCommand } from "./commands/init.js";
import { buildUploadCommand } from "./commands/upload.js";

// Unset when running from source
const version = typeof __VERSION__ === "undefined" ? "dev" : __VERSION__;

// lets the server logs tell teambeamjs requests apart
axios.defaults.headers.common["User-Agent"] =
  `teambeamjs/${version} (${os.platform()} ${os.release()}; ${os.arch()}) node/${process.versions.node}`;

configureColors();

const program = new Command();

program.name("teambeamjs").description("TeamBeam CLI").version(version);

program.helpCommand(false);

program.addCommand(buildInitCommand(config));
program.addCommand(buildUploadCommand(config));
program.addCommand(buildDropCommand(config));
program.addCommand(buildDownloadCommand(config));
program.addCommand(buildCopyCommand(config));

addDebugCommands(program);

program.parseAsync().catch((err) => {
  // Ctrl+C at a prompt is a cancel, not an error
  if (err instanceof Error && err.name === "ExitPromptError") {
    cancelFrame();
    process.exit(130);
  }
  printError(err);
  process.exit(1);
});
