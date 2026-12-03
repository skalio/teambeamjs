import colors from "ansi-colors";
import { status } from "./ui.js";

export function logTime() {
  const now = new Date();
  const time = now.toLocaleTimeString("en-GB", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  status(colors.dim(`[${time}]`));
}
