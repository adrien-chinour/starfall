import type { Vec } from "../core/math.ts";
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
  if (m.kind === "salvage") return nearestSalvage(s);
  return m.at ?? null;
}
