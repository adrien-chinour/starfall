import { readFileSync } from "node:fs";
import { defineConfig } from "vite-plus";
import { releaseDefine } from "../scripts/release.ts";

const GOOGLE_FONTS = `<link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Rajdhani:wght@500;600;700&family=Titillium+Web:wght@400;600&display=swap" rel="stylesheet" />`;

/**
 * Design board (design/index.html), built apart from the game.
 * - Default (`vp run design`): dist/design/, served by the game server under /design/, with the game's own fonts
 *   (src/fonts.css, files in /fonts/): the site calls no third party.
 * - Mode "artefact" (`vp run design:artefact`): dist-design/ for the claude.ai artifact, which ships only its own code
 *   and loads the same fonts from Google Fonts.
 */
export default defineConfig(({ mode }) => {
  const artefact = mode === "artefact";
  const drop = artefact ? "site" : "artefact";
  return {
    root: "design",
    base: "./",
    publicDir: false,
    define: releaseDefine(),
    plugins: [
      {
        name: "starfall-design-target",
        transformIndexHtml: (html: string) =>
          html
            .replace(
              "<!-- fonts -->",
              artefact ? GOOGLE_FONTS : `<style>\n${readFileSync(new URL("../src/fonts.css", import.meta.url), "utf8")}</style>`,
            )
            .replace(new RegExp(`\\s*<!-- ${drop} -->[\\s\\S]*?<!-- /${drop} -->`, "g"), "")
            .replace(/\s*<!-- \/?(site|artefact) -->/g, ""),
      },
    ],
    build: {
      outDir: artefact ? "../dist-design" : "../dist/design",
      emptyOutDir: true,
      chunkSizeWarningLimit: 1600,
      target: "es2022",
    },
  };
});
