import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite-plus";
import { gameRelease, releaseDefine } from "./scripts/release.ts";
import { ICONS, iconPng } from "./src/pwa/icon.ts";

/**
 * Installable game: the PNG icons, drawn by code (src/pwa/icon.ts), and the service worker, whose cache is named after
 * the game version. Emitted at build; the dev server serves the icons, and registers no worker.
 */
const installable = (): Plugin => ({
  name: "starfall-installable",
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const icon = ICONS.find((i) => req.url === `/${i.file}`);
      if (!icon) return next();
      res.setHeader("Content-Type", "image/png");
      res.end(iconPng(icon.size, icon.full));
    });
  },
  generateBundle() {
    for (const i of ICONS) this.emitFile({ type: "asset", fileName: i.file, source: iconPng(i.size, i.full) });
    const sw = readFileSync(new URL("./src/pwa/sw.js", import.meta.url), "utf8").replace(
      "__VERSION__",
      gameRelease().version,
    );
    this.emitFile({ type: "asset", fileName: "sw.js", source: sw });
  },
});

export default defineConfig({
  base: "./",
  plugins: [installable()],
  define: releaseDefine(),
  oxc: { jsx: { runtime: "automatic", importSource: "preact" } },
  build: { chunkSizeWarningLimit: 1600, target: "es2022" },
  fmt: { ignorePatterns: ["design/**", "**/*.md"], printWidth: 120 },
  lint: {
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: { typeAware: true, typeCheck: true },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "server/**/*.test.ts", "admin/src/**/*.test.ts", "scripts/*.test.ts"],
  },
});
