import type { Vec } from "../core/math.ts";
import { BEACONS, ENVERS, FORGE, FRAGMENTS, LINE, MIROIR, MIRROR_SENTINELS, RIFTS, WELL } from "../data/quest.ts";
import { MIRROR } from "../data/tuning.ts";
import { ZONES } from "../data/zones.ts";
import { flightLimit } from "./player.ts";
import { activeMission } from "./progress.ts";
import { isWreck, salvageable } from "./salvage.ts";
import { liveSites } from "./sites.ts";
import type { GameState } from "./state.ts";

/** Nearest wreck of the debris field that can still be salvaged. */
function nearestSalvage(s: GameState): Vec | null {
  const pl = s.player;
  let best: Vec | null = null;
  let bd = Infinity;
  s.rocks.forEach((r, i) => {
    if (!isWreck(r) || r.kind === "vigilant" || !salvageable(s, i)) return;
    const d = Math.hypot(r.x - pl.x, r.y - pl.y);
    if (d < bd) {
      bd = d;
      best = { x: r.x, y: r.y };
    }
  });
  return best;
}

/** Where the active mission points, for the HUD marker and the map. Null when it has no place. */
export function questTarget(s: GameState): Vec | null {
  const m = activeMission(s.progress);
  if (!m) return null;
  if (m.kind === "boss") {
    const boss = s.foes.find((f) => f.boss);
    // Two of them: pointing at one would tell which is real.
    if (boss && s.foes.some((f) => f.decoy)) return m.boss?.at ?? null;
    return boss ? { x: boss.x, y: boss.y } : (m.boss?.at ?? null);
  }
  if (m.kind === "turret" || m.kind === "nest") {
    // The Graveyard's turrets lie past the ring a chapter 2 pilot may fly in.
    const reach = flightLimit(s.progress).radius;
    return liveSites(s, m.kind).find((x) => Math.hypot(x.x, x.y) < reach) ?? null;
  }
  if (m.kind === "pylon") return liveSites(s, "pylon")[0] ?? FORGE;
  if (m.kind === "mine") return liveSites(s, "mine")[0] ?? null;
  if (m.kind === "hold") return LINE[s.progress.questProgress] ?? null;
  if (m.kind === "probe") return RIFTS[s.progress.questProgress] ?? null;
  if (m.kind === "fragment") return FRAGMENTS[s.progress.questProgress] ?? null;
  if (m.kind === "sentinel") return liveSites(s, "sentinel")[0] ?? WELL;
  if (m.kind === "prism") return liveSites(s, "prism")[0] ?? null;
  if (m.kind === "relight") return MIRROR_SENTINELS[s.progress.questProgress] ?? null;
  if (m.kind === "double") {
    // They haunt the whole Mirror: point the way in until the ship gets there.
    const away = Math.hypot(s.player.x - MIROIR.x, s.player.y - MIROIR.y);
    return away > MIRROR.radius - 500 ? ENVERS : null;
  }
  if (m.kind === "beacon") return BEACONS[s.progress.questProgress] ?? null;
  if (m.kind === "salvage") return nearestSalvage(s);
  const zone =
    m.kind === "stalker" || m.kind === "frigate"
      ? 2
      : m.kind === "lancer" || m.kind === "jammer" || m.kind === "bomber"
        ? 3
        : m.kind === "shard" || m.kind === "wraith"
          ? 4
          : -1;
  if (zone >= 0) {
    // They hunt in their zone: point the way in until the ship gets there.
    const pl = s.player;
    const d = Math.hypot(pl.x, pl.y) || 1;
    const edge = ZONES[zone].inner + 500;
    return d < edge - 300 ? { x: (pl.x / d) * edge, y: (pl.y / d) * edge } : null;
  }
  return m.at ?? null;
}
