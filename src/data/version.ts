/** A release of the game: its version, its date (ISO) and its title, empty outside a release. */
export interface GameRelease {
  version: string;
  date: string;
  title: string;
}

/** Set by the build (vite `define`, scripts/release.ts), from the release being deployed. */
declare const __GAME_RELEASE__: GameRelease | undefined;

/** The release this build is for; version `dev` outside a release build. */
export const RELEASE: GameRelease =
  typeof __GAME_RELEASE__ === "undefined" ? { version: "dev", date: "", title: "" } : __GAME_RELEASE__;

/** Game version, shown on the title screen and sent with the statistics. */
export const VERSION = RELEASE.version;
