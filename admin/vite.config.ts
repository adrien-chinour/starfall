import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite-plus";
import { releaseDefine } from "../scripts/release.ts";

/** Local game server that `vp dev admin` asks for the data and the fonts (`node server/main.ts` with ADMIN_*). */
const server = process.env.ADMIN_API ?? "http://localhost:3000";

/**
 * Admin dashboard (admin/), built apart from the game: React, Tailwind and shadcn/ui (components in
 * admin/src/components/ui, from the shadcn CLI, formatted to the project's style). Output in dist/admin/, which the
 * game server serves under /admin/ behind HTTP Basic; the page reads its figures from /admin/api/report.
 */
export default defineConfig({
  root: "admin",
  base: "/admin/",
  publicDir: false,
  plugins: [tailwindcss()],
  define: releaseDefine(),
  oxc: { jsx: { runtime: "automatic", importSource: "react" } },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: { proxy: { "/admin/api": server, "/fonts": server, "/favicon-48.png": server, "/favicon-192.png": server } },
  build: {
    outDir: "../dist/admin",
    emptyOutDir: true,
    chunkSizeWarningLimit: 1600,
    target: "es2022",
    rolldownOptions: {
      // Radix marks its modules "use client" (React Server Components); meaningless in a page bundle.
      onwarn(warning, warn) {
        if (warning.code !== "MODULE_LEVEL_DIRECTIVE") warn(warning);
      },
    },
  },
});
