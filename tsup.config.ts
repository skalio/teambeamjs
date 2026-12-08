import { defineConfig } from "tsup";
import packageJson from "./package.json" with { type: "json" };

export default defineConfig({
  entry: ["src/cli/index.ts"],
  outDir: "dist",
  format: ["esm"],
  target: "node22",
  clean: true,
  dts: true,
  sourcemap: true,
  define: {
    __VERSION__: JSON.stringify(packageJson.version),
  },
  banner: {
    js: "#!/usr/bin/env node",
  },
});
