import { MINING } from "../data/industry.ts";
import { CRUISER } from "../data/regions.ts";
import { SALVAGE } from "../data/tuning.ts";
import { levelAt } from "../data/zones.ts";
import { contractSalvage } from "./contracts.ts";
import { activeMission, questEvent } from "./progress.ts";
import { finishMining, holdMax, holdUsed, isMineable, mineable, mineTime } from "./industry.ts";
import { mineNoise, searchWeekly, wakeGuards } from "./regions.ts";
import type { GameState } from "./state.ts";
import { rockRadius, type Rock } from "./world.ts";

export const isWreck = (r: Rock): boolean => r.kind === "wreck" || r.kind === "vigilant" || r.kind === "cargo";

/** A wreck can be salvaged once the beam is installed, and again after a while. */
export const salvageable = (s: GameState, i: number): boolean => {
  const r = s.rocks[i];
  return !!r && isWreck(r) && s.progress.beam && (s.salvaged.get(i) ?? 0) <= s.time;
};

export const salvageTime = (r: Rock): number =>
  isMineable(r)
    ? mineTime(r)
    : r.kind === "vigilant"
      ? SALVAGE.vigilantTime
      : r.kind === "cargo"
        ? CRUISER.time
        : SALVAGE.baseTime + r.r * SALVAGE.timePerRadius;

/** Whether the beam can work on a rock: a full wreck, or a rock with ore. */
export const workable = (s: GameState, i: number): boolean => salvageable(s, i) || mineable(s, i);

/** Nearest rock or wreck the beam can work on, within `range` of the ship; rocks to mine only when `ore`. */
export function nearestWork(s: GameState, range: number, ore = true): number | null {
  const pl = s.player;
  let best: number | null = null;
  let bd = range;
  s.rocks.forEach((r, i) => {
    const d = Math.hypot(r.x - pl.x, r.y - pl.y) - rockRadius(r);
    if (d < bd && (ore ? workable(s, i) : salvageable(s, i))) {
      bd = d;
      best = i;
    }
  });
  return best;
}

/** Nearest wreck the beam can work on, within `range` of the ship. */
export function nearestWreck(s: GameState, range: number): number | null {
  const pl = s.player;
  let best: number | null = null;
  let bd = range;
  s.rocks.forEach((r, i) => {
    if (!isWreck(r)) return;
    const d = Math.hypot(r.x - pl.x, r.y - pl.y) - rockRadius(r);
    if (d < bd && salvageable(s, i)) {
      bd = d;
      best = i;
    }
  });
  return best;
}

/** Sends the ship next to a wreck; the beam starts once it is close and slow. */
export function startSalvage(s: GameState, i: number): void {
  const pl = s.player;
  const r = s.rocks[i];
  if (!r || pl.docked || pl.dead > 0 || s.jump) return;
  const mine = isMineable(r);
  if (mine) {
    if (!mineable(s, i)) {
      s.events.push({
        type: "toast",
        text: s.progress.level < MINING.level ? `Laser minier : niveau ${MINING.level}` : "Rocher déjà exploité",
      });
      return;
    }
    if (holdUsed(s.progress) >= holdMax(s.progress)) {
      s.events.push({ type: "toast", text: "Soute à minerai pleine : vendez ou fabriquez en station" });
      return;
    }
  } else if (!s.progress.beam) {
    s.events.push({ type: "toast", text: "Rayon de récupération : installé à l'avant-poste Kappa (mission 2.1)" });
    return;
  }
  if (!mine && !salvageable(s, i)) {
    s.events.push({ type: "toast", text: "Épave déjà vidée" });
    return;
  }
  const dx = pl.x - r.x;
  const dy = pl.y - r.y;
  const d = Math.hypot(dx, dy) || 1;
  const stand = rockRadius(r) + SALVAGE.reach * 0.55;
  s.order = null;
  s.dockOnArrival = null;
  s.steering = false;
  s.dest = d > stand + SALVAGE.reach * 0.4 ? { x: r.x + (dx / d) * stand, y: r.y + (dy / d) * stand } : null;
  s.salvage = { rock: i, t: 0, active: false, mine };
}

export function stepSalvage(s: GameState, dt: number): void {
  const sv = s.salvage;
  if (!sv) return;
  const pl = s.player;
  const r = s.rocks[sv.rock];
  const d = Math.hypot(pl.x - r.x, pl.y - r.y) - rockRadius(r);
  const speed = Math.hypot(pl.vx, pl.vy);
  if (!sv.active) {
    if (d <= SALVAGE.reach && (speed < 70 || !s.dest)) {
      sv.active = true;
      wakeGuards(s, r);
      s.dest = null;
    } else if (!s.dest && d > SALVAGE.reach) s.salvage = null;
    return;
  }
  if (d > SALVAGE.reach + 50) {
    s.salvage = null;
    s.events.push({
      type: "toast",
      text: sv.mine ? "Minage interrompu : trop loin du rocher" : "Récupération interrompue : trop loin de l'épave",
    });
    return;
  }
  sv.t += dt;
  if (sv.t < salvageTime(r)) return;
  if (sv.mine) {
    finishMining(s, sv.rock);
    mineNoise(s, r);
  } else finishSalvage(s, sv.rock);
  s.salvage = null;
}

function finishSalvage(s: GameState, i: number): void {
  const r = s.rocks[i];
  const pl = s.player;
  const lv = levelAt(Math.hypot(r.x, r.y));
  const big = r.kind === "vigilant" ? 4 : r.r > 60 ? 2 : 1;
  const scrap = Math.round(
    lv * (1.5 + r.r / 25) * (r.kind === "vigilant" ? 2 : r.kind === "cargo" ? CRUISER.scrap : 1),
  );
  const luck = s.rng() < 0.3 + r.r / 200;
  const parts = r.kind === "cargo" ? CRUISER.parts : luck || r.kind === "vigilant" ? big : 0;
  s.salvaged.set(i, s.time + SALVAGE.cooldown);
  s.progress.salvages++;
  const dx = pl.x - r.x;
  const dy = pl.y - r.y;
  const d = Math.hypot(dx, dy) || 1;
  const ex = r.x + (dx / d) * rockRadius(r);
  const ey = r.y + (dy / d) * rockRadius(r);
  const drops: ["scrap" | "part" | "xp", number][] = [
    ["scrap", scrap],
    ["xp", 5 * lv],
  ];
  if (parts) drops.push(["part", parts]);
  for (const [kind, value] of drops)
    s.loot.push({
      id: s.nextId++,
      kind,
      x: ex,
      y: ey,
      vx: (dx / d) * 120 + (s.rng() - 0.5) * 60,
      vy: (dy / d) * 120 + (s.rng() - 0.5) * 60,
      value,
    });
  const m = activeMission(s.progress);
  const blackbox = r.kind === "vigilant" && m?.kind === "blackbox";
  s.events.push({ type: "salvageDone", x: r.x, y: r.y, scrap, parts, blackbox });
  questEvent(s, "salvage", 1);
  contractSalvage(s);
  searchWeekly(s, r);
  if (blackbox) {
    s.events.push({ type: "toast", text: "Boîte noire du « Vigilant » récupérée" });
    questEvent(s, "blackbox", 1);
  }
}
