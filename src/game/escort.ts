import { gradeAt } from "../data/grades.ts";
import { ESCORT, PLAYER } from "../data/tuning.ts";
import { visible } from "./combat.ts";
import { damageBoost } from "./industry.ts";
import { dps, shipStats } from "./ship.ts";
import type { GameState } from "./state.ts";

/** Escort drones the pilot's level grants. */
export const escortCount = (level: number): number => ESCORT.grades.filter((g) => gradeAt(level) >= g).length;

/** Places the escort drones around the ship, spread evenly, and fires each on the pilot's target when in range. */
export function stepEscorts(s: GameState, dt: number): void {
  const n = escortCount(s.progress.level);
  while (s.escorts.length < n)
    s.escorts.push({ x: s.player.x, y: s.player.y, a: 0, cd: (s.escorts.length * ESCORT.cooldown) / 2 });
  s.escorts.length = n;
  if (!n) return;
  const pl = s.player;
  const st = shipStats(s.progress);
  const r = st.radius + ESCORT.gap;
  const found = s.lock === null ? undefined : s.foes.find((f) => f.id === s.lock);
  const target = found && visible(found) ? found : undefined;
  const dmg = dps(st) * ESCORT.share * ESCORT.cooldown * damageBoost(s);
  s.escorts.forEach((e, i) => {
    const t = s.time * ESCORT.spin + (i * Math.PI * 2) / n;
    e.x = pl.x + Math.cos(t) * r;
    e.y = pl.y + Math.sin(t) * r;
    e.a = target ? Math.atan2(target.y - e.y, target.x - e.x) : t + Math.PI / 2;
    e.cd -= dt;
    if (!target || e.cd > 0 || Math.hypot(target.x - e.x, target.y - e.y) > ESCORT.range) return;
    e.cd = ESCORT.cooldown;
    const ux = Math.cos(e.a);
    const uy = Math.sin(e.a);
    const x = e.x + ux * 8;
    const y = e.y + uy * 8;
    s.bolts.push({
      x,
      y,
      vx: ux * PLAYER.boltSpeed + pl.vx,
      vy: uy * PLAYER.boltSpeed + pl.vy,
      life: PLAYER.boltLife,
      dmg,
      hostile: false,
    });
    s.events.push({ type: "fire", x, y, a: e.a, escort: true });
  });
}
