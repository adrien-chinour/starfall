import { SITES } from "../data/tuning.ts";
import { makeFoe } from "./combat.ts";
import { foeLevelAt } from "./mirror.ts";
import { missionDone, mirrorOpen } from "./progress.ts";
import type { GameState } from "./state.ts";
import type { Site } from "./world.ts";

const RESPAWN: Record<Site["kind"], number> = {
  turret: SITES.turretRespawn,
  nest: SITES.nestRespawn,
  pylon: SITES.pylonRespawn,
  mine: SITES.mineRespawn,
  sentinel: SITES.sentinelRespawn,
  prism: SITES.prismRespawn,
};

/** Pylons fall for good with mission 3.5, sentinels with 5.5, prisms with 6.3; these only rise once the Mirror opens. */
const retired = (s: GameState, site: Site): boolean =>
  (site.kind === "pylon" && missionDone(s.progress, "3.5")) ||
  (site.kind === "sentinel" && missionDone(s.progress, "5.5")) ||
  (site.kind === "prism" && (!mirrorOpen(s.progress) || missionDone(s.progress, "6.3")));

/**
 * Fixed posts of the debris field. A post rises when the player comes near, sinks back (whole) when the player
 * leaves, and stays empty for a while once destroyed.
 */
export function stepSites(s: GameState): void {
  const pl = s.player;
  const hidden = pl.dead > 0 || pl.docked;
  s.sites.forEach((site, i) => {
    const st = s.siteState[i];
    const d = Math.hypot(pl.x - site.x, pl.y - site.y);
    if (st.foe) {
      const at = s.foes.findIndex((f) => f.id === st.foe);
      if (at < 0) {
        st.foe = 0;
        st.until = s.time + RESPAWN[site.kind];
      } else if (d > SITES.despawnRange || (hidden && d > 900)) {
        s.foes.splice(at, 1);
        st.foe = 0;
      }
      return;
    }
    if (hidden || s.time < st.until || d > SITES.spawnRange || retired(s, site)) return;
    const lv = foeLevelAt(s.progress, site.x, site.y) + (site.vigilant ? 1 : 0);
    const f = makeFoe(s, site.kind, site.x, site.y, lv, false);
    f.site = i;
    f.a = Math.atan2(pl.y - site.y, pl.x - site.x);
    f.cd = 1.5;
    s.foes.push(f);
    st.foe = f.id;
  });
}

/** Sites still standing or due to rise, of a kind, nearest first. */
export function liveSites(s: GameState, kind: Site["kind"]): { x: number; y: number }[] {
  const pl = s.player;
  return s.sites
    .filter(
      (site, i) =>
        site.kind === kind && !retired(s, site) && (s.siteState[i].foe !== 0 || s.time >= s.siteState[i].until),
    )
    .sort((a, b) => Math.hypot(a.x - pl.x, a.y - pl.y) - Math.hypot(b.x - pl.x, b.y - pl.y));
}
