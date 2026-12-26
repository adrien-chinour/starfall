import { mulberry32 } from "../core/rng.ts";
import { DAILY, DAILY_POOL, type DailyKind } from "../data/endgame.ts";
import { xpNeeded } from "../data/tuning.ts";
import { gainXp } from "./progress.ts";
import type { Daily, GameState, Progress } from "./state.ts";

/**
 * Daily missions: three a day, drawn from the local day number (given by the presentation layer) and the pilot's
 * level when the day's list is first drawn. They count wherever the pilot is and pay as soon as they are done.
 */

/** Distance flown before it counts toward a travel daily, so that a frame does not raise an event. */
const TRAVEL_STEP = 100;

const round = (n: number, step: number) => Math.max(step, Math.round(n / step) * step);

/** The day's missions for this pilot. */
export function drawDailies(p: Progress, day: number): Daily[] {
  const rng = mulberry32(Math.imul(day, 2654435761) ^ 0x5eed);
  const pool = DAILY_POOL.filter((d) => p.level >= d.level && (!d.beam || p.beam));
  const list: Daily[] = [];
  while (list.length < DAILY.count && pool.length) {
    const d = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    const [lo, hi] = d.goal;
    const raw = lo + Math.floor(rng() * (hi - lo + 1)) + (d.perLevel ?? 0) * p.level;
    const goal = d.kind === "travel" ? round(raw, 1000) : d.kind === "scrap" ? round(raw, 10) : raw;
    list.push({ kind: d.kind, goal, progress: 0, done: false });
  }
  return list;
}

export function dailyText(d: Daily): string {
  const spec = DAILY_POOL.find((o) => o.kind === d.kind);
  const n = d.kind === "travel" ? d.goal.toLocaleString("fr-FR") : String(d.goal);
  return (spec?.text ?? d.kind).replace("{n}", n);
}

/** Reward of one daily for this pilot. */
export const dailyReward = (p: Progress) => ({
  insignes: DAILY.insignes,
  credits: DAILY.credits * p.level,
  xp: Math.round(xpNeeded(p.level) * DAILY.xp),
});

/** A new day: a new list. The streak breaks only when a day goes by without all three done. */
export function rollDailies(s: GameState): void {
  const p = s.progress;
  if (s.today <= 0 || p.dailies.day === s.today) return;
  const first = p.dailies.day === 0;
  p.dailies.day = s.today;
  p.dailies.list = drawDailies(p, s.today);
  if (p.dailies.lastFull < s.today - 1) p.dailies.streak = 0;
  if (!first) s.events.push({ type: "toast", text: "Nouvelles missions journalières" });
}

/** Something that dailies of this kind count happened. */
export function dailyEvent(s: GameState, kind: DailyKind, v = 1): void {
  const p = s.progress;
  if (p.dailies.day !== s.today || s.today <= 0) return;
  p.dailies.list.forEach((d, index) => {
    if (d.kind !== kind || d.done) return;
    d.progress = Math.min(d.goal, d.progress + v);
    if (d.progress < d.goal) return;
    d.done = true;
    const r = dailyReward(p);
    p.insignes += r.insignes;
    p.credits += r.credits;
    s.events.push({ type: "dailyDone", kind, index });
    s.events.push({
      type: "toast",
      text: `Journalière remplie : +${r.credits} crédits, +${r.insignes} insignes`,
    });
    gainXp(s, r.xp);
  });
  const all = p.dailies.list.length > 0 && p.dailies.list.every((d) => d.done);
  if (!all || p.dailies.lastFull === s.today) return;
  p.dailies.streak = p.dailies.lastFull === s.today - 1 ? p.dailies.streak + 1 : 1;
  p.dailies.lastFull = s.today;
  const bonus = Math.min(DAILY.streakCap, p.dailies.streak);
  p.insignes += bonus;
  s.events.push({ type: "dailyAll", streak: p.dailies.streak, insignes: bonus });
  s.events.push({
    type: "toast",
    text: `Les trois journalières : +${bonus} insigne${bonus > 1 ? "s" : ""} (série de ${p.dailies.streak} jour${p.dailies.streak > 1 ? "s" : ""})`,
  });
}

/** Distance flown under the ship's own power (not jumps), for travel dailies. */
export function stepTravel(s: GameState, dt: number): void {
  const pl = s.player;
  if (pl.docked || pl.dead > 0 || s.jump) return;
  s.travel += Math.hypot(pl.vx, pl.vy) * dt;
  if (s.travel < TRAVEL_STEP) return;
  const n = Math.floor(s.travel / TRAVEL_STEP) * TRAVEL_STEP;
  s.travel -= n;
  dailyEvent(s, "travel", n);
}
