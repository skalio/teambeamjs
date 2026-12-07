import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/", "node_modules/"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    // output goes through the helpers in src/utils/ui.ts
    files: ["src/**/*.ts"],
    rules: { "no-console": "error" },
  },
  {
    // the helpers themselves, and the hidden debug commands
    files: [
      "src/utils/ui.ts",
      "src/utils/errors.ts",
      "src/cli/commands/debug.ts",
    ],
    rules: { "no-console": "off" },
  }
);
