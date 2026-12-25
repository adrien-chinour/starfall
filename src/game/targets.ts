import type { Vec } from "../core/math.ts";
import { BEACONS, FORGE } from "../data/quest.ts";
import { ZONES } from "../data/zones.ts";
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
    return boss ? { x: boss.x, y: boss.y } : (m.boss?.at ?? null);
  }
  if (m.kind === "turret" || m.kind === "nest") return liveSites(s, m.kind)[0] ?? null;
  if (m.kind === "pylon") return liveSites(s, "pylon")[0] ?? FORGE;
  if (m.kind === "beacon") return BEACONS[s.progress.questProgress] ?? null;
  if (m.kind === "salvage") return nearestSalvage(s);
  if (m.kind === "stalker" || m.kind === "frigate") {
    // They hunt in the nebula: point the way in until the ship gets there.
    const pl = s.player;
    const d = Math.hypot(pl.x, pl.y) || 1;
    const edge = ZONES[2].inner + 500;
    return d < edge - 300 ? { x: (pl.x / d) * edge, y: (pl.y / d) * edge } : null;
  }
  return m.at ?? null;
}
