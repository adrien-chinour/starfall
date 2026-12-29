import { holdMax, holdUsed, isMineable, rockOre } from "./industry.ts";
import { ORES } from "../data/industry.ts";
import { CRUISERS } from "../data/regions.ts";
import { nearestWork } from "./salvage.ts";
import type { GameState } from "./state.ts";
import { nearestStation } from "./station.ts";
import { rockRadius } from "./world.ts";

/** The one thing to do nearby, for the shortcut button: dock, empty a wreck, mine a rock. */
export type NearAction =
  | { kind: "dock"; label: string; short: string; d: number }
  | { kind: "salvage" | "mine"; rock: number; label: string; short: string; d: number };

/** Range from the rock's edge within which the shortcut offers it. */
export const ACTION_RANGE = 320;

export function nearAction(s: GameState): NearAction | null {
  const pl = s.player;
  if (pl.docked || pl.dead > 0 || s.jump || s.salvage || s.dockOnArrival || s.wave) return null;
  const near = nearestStation(s);
  if (near.d < near.st.dock + 440)
    return { kind: "dock", label: `Amarrer · ${near.st.name}`, short: "Amarrer", d: near.d };
  const full = holdUsed(s.progress) >= holdMax(s.progress);
  const i = nearestWork(s, ACTION_RANGE, !full);
  if (i === null) return null;
  const r = s.rocks[i];
  const d = Math.max(0, Math.hypot(r.x - pl.x, r.y - pl.y) - rockRadius(r));
  if (isMineable(r)) {
    const ore = ORES.find((o) => o.kind === rockOre(r))?.name ?? "";
    return r.kind === "vein"
      ? { kind: "mine", rock: i, label: `Miner · filon de ${ore.toLowerCase()}`, short: "Filon", d }
      : { kind: "mine", rock: i, label: `Miner · ${ore}`, short: "Miner", d };
  }
  if (r.kind === "cargo") {
    const name = CRUISERS[r.cruiser ?? 0].name;
    return { kind: "salvage", rock: i, label: `Récupérer · « ${name} »`, short: "Croiseur", d };
  }
  return r.kind === "vigilant"
    ? { kind: "salvage", rock: i, label: "Récupérer · boîte noire", short: "Boîte noire", d }
    : { kind: "salvage", rock: i, label: "Récupérer · épave", short: "Épave", d };
}
