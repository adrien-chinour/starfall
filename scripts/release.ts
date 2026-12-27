/**
 * The release a build is made for, from the environment: GAME_VERSION (`0.13.0` or `v0.13.0`), GAME_RELEASE_DATE
 * (`2026-12-27`) and GAME_RELEASE_TITLE (`0.13.0 · Lumen en chantier`, the GitHub release's name; the version in front
 * is dropped). The deploy workflow sets them on the Coolify app as build variables; the Dockerfile hands them to the
 * build. Without GAME_VERSION the build is a development one: version `dev`.
 */
import type { GameRelease } from "../src/data/version.ts";

export const DEV_RELEASE: GameRelease = { version: "dev", date: "", title: "" };

type Env = Record<string, string | undefined>;

export function gameRelease(env: Env = process.env): GameRelease {
  const raw = env.GAME_VERSION?.trim();
  if (!raw) return DEV_RELEASE;
  const version = raw.replace(/^v/, "");
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`GAME_VERSION "${raw}": expected X.Y.Z or vX.Y.Z`);
  const date = env.GAME_RELEASE_DATE?.trim() ?? "";
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`GAME_RELEASE_DATE "${date}": expected YYYY-MM-DD`);
  const title = (env.GAME_RELEASE_TITLE ?? "")
    .trim()
    .replace(new RegExp(`^v?${version.replaceAll(".", "\\.")}(\\s*·\\s*|$)`), "")
    .trim();
  return { version, date, title };
}

/** Vite's `define` for the game code: src/data/version.ts reads __GAME_RELEASE__. */
export const releaseDefine = (r: GameRelease = gameRelease()): Record<string, string> => ({
  __GAME_RELEASE__: JSON.stringify(r),
});
