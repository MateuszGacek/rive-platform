import { breakpoints } from "@rive/shared/breakpoints";
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "static",
  vite: { css: { postcss: { plugins: [breakpoints] } } },
  server: { host: "127.0.0.1", port: 4321 },
  devToolbar: { enabled: false },
  build: { inlineStylesheets: "never" },
});
