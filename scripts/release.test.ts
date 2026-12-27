import { describe, expect, it } from "vite-plus/test";
import { DEV_RELEASE, gameRelease, releaseDefine } from "./release.ts";

describe("release of a build", () => {
  it("reads the version, date and title the deploy workflow sets", () => {
    expect(
      gameRelease({
        GAME_VERSION: "v0.14.0",
        GAME_RELEASE_DATE: "2026-12-28",
        GAME_RELEASE_TITLE: "0.14.0 · Nouvelle zone",
      }),
    ).toEqual({ version: "0.14.0", date: "2026-12-28", title: "Nouvelle zone" });
    expect(gameRelease({ GAME_VERSION: "0.14.0", GAME_RELEASE_TITLE: "Nouvelle zone" })).toEqual({
      version: "0.14.0",
      date: "",
      title: "Nouvelle zone",
    });
  });

  it("has no title when the release is only named after its tag", () => {
    expect(gameRelease({ GAME_VERSION: "v0.14.0", GAME_RELEASE_TITLE: "v0.14.0" }).title).toBe("");
  });

  it("is a development build without a version", () => {
    expect(gameRelease({})).toEqual(DEV_RELEASE);
    expect(gameRelease({ GAME_VERSION: " " })).toEqual(DEV_RELEASE);
    expect(releaseDefine(DEV_RELEASE)).toEqual({ __GAME_RELEASE__: '{"version":"dev","date":"","title":""}' });
  });

  it("refuses a version or a date it cannot show", () => {
    expect(() => gameRelease({ GAME_VERSION: "main" })).toThrow("GAME_VERSION");
    expect(() => gameRelease({ GAME_VERSION: "1.2" })).toThrow("GAME_VERSION");
    expect(() => gameRelease({ GAME_VERSION: "1.2.3", GAME_RELEASE_DATE: "28/12/2026" })).toThrow("GAME_RELEASE_DATE");
  });
});
