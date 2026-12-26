import { defineConfig } from "vite-plus";

/** Design board (design/index.html), built apart from the game: `vp run design`, output in dist-design/. */
export default defineConfig({
  root: "design",
  base: "./",
  // Fonts come from Google Fonts here: the page ships only its own code.
  publicDir: false,
  build: { outDir: "../dist-design", emptyOutDir: true, chunkSizeWarningLimit: 1600, target: "es2022" },
});
