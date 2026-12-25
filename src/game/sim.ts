import { TAU, type Vec } from "../core/math.ts";
import { BEACONS, DESTINATIONS, type DestId } from "../data/quest.ts";
import { JUMP, WORLD } from "../data/tuning.ts";
import { levelAt, ZONES } from "../data/zones.ts";
import { makeFoe, stepBolts, stepLoot } from "./combat.ts";
import { spawnBoss, spawnFoes, stationDefense, stepFoes } from "./foes.ts";
import { setOrder, startJump, steer, stepPlayer } from "./player.ts";
import { activeMission, questEvent } from "./progress.ts";
import { nearestWreck, startSalvage, stepSalvage } from "./salvage.ts";
import { stepSites } from "./sites.ts";
import type { GameState, OrderType } from "./state.ts";
import { requestDock, respawn, undock } from "./station.ts";

/** Everything the player can ask for during one step. Absent fields change nothing. */
export interface Command {
  /** New destination; null stops the ship and clears orders. */
  dest?: Vec | null;
  /** Analog direction from a stick or keys, length up to 1. */
  steer?: Vec | null;
  order?: { type: OrderType; target: number } | null;
  jump?: DestId;
  dock?: boolean;
  undock?: boolean;
  /** Gamepad: orbit the nearest foe, or salvage the nearest wreck when no foe is near. */
  lockNearest?: boolean;
  /** Index of a wreck to salvage. */
  salvage?: number;
  /** Salvage the nearest wreck within reach. */
  salvageNearest?: boolean;
  /** Afterburner, held. */
  boost?: boolean;
}

export const STEP = 1 / 60;

function applyCommand(s: GameState, cmd: Command): void {
  if (s.jump) {
    if (cmd.dest === null && s.jump.phase === "charge") {
      s.jump = null;
      s.events.push({ type: "jumpCancel", reason: "Saut annulé" });
    }
    return;
  }
  if (cmd.dest !== undefined) {
    s.order = null;
    s.dockOnArrival = null;
    s.steering = false;
    s.salvage = null;
    s.dest = cmd.dest;
  }
  if (cmd.steer !== undefined) steer(s, cmd.steer);
  if (cmd.order !== undefined) {
    if (cmd.order) setOrder(s, cmd.order.type, cmd.order.target);
    else s.order = null;
  }
  if (cmd.lockNearest) {
    let best = 600;
    let id: number | null = null;
    for (const f of s.foes) {
      const d = Math.hypot(f.x - s.player.x, f.y - s.player.y);
      if (d < best) {
        best = d;
        id = f.id;
      }
    }
    if (id !== null) setOrder(s, "orbit", id);
    else cmd.salvageNearest = true;
  }
  if (cmd.salvage !== undefined) startSalvage(s, cmd.salvage);
  if (cmd.salvageNearest) {
    const w = nearestWreck(s, 320);
    if (w !== null) startSalvage(s, w);
  }
  if (cmd.jump) startJump(s, cmd.jump);
  if (cmd.dock) requestDock(s);
}

function checkWorld(s: GameState): void {
  const pl = s.player;
  for (const D of DESTINATIONS) {
    if (
      !s.progress.known[D.id] &&
      (Math.hypot(pl.x - D.at.x, pl.y - D.at.y) < JUMP.discoverRadius ||
        Math.hypot(pl.x - D.near.x, pl.y - D.near.y) < D.reveal)
    ) {
      s.progress.known[D.id] = true;
      s.events.push({ type: "discover", dest: D.id });
    }
  }
  const m = activeMission(s.progress);
  if (!m) return;
  if (m.kind === "reach" && m.at && Math.hypot(pl.x - m.at.x, pl.y - m.at.y) < 150) questEvent(s, "reach", 1);
  if (m.kind === "edge" && Math.hypot(pl.x, pl.y) > ZONES[0].outer) questEvent(s, "edge", 1);
  if (m.kind === "beacon") {
    const index = s.progress.questProgress;
    const b = BEACONS[index];
    if (b && Math.hypot(pl.x - b.x, pl.y - b.y) < BEACON_RADIUS) lightBeacon(s, index);
  }
}

/** Flying this close to a beacon lights it. */
export const BEACON_RADIUS = 160;

/** Lights a beacon of mission 3.4; from the second one on, stalkers drawn by the signal come out of the ash. */
function lightBeacon(s: GameState, index: number): void {
  const b = BEACONS[index];
  s.events.push({ type: "beacon", index, x: b.x, y: b.y });
  questEvent(s, "beacon", 1);
  if (index === 0) return;
  const lv = levelAt(Math.hypot(b.x, b.y));
  for (let i = 0; i < index + 1; i++) {
    const a = s.rng() * TAU;
    const f = makeFoe(s, "stalker", b.x + Math.cos(a) * 480, b.y + Math.sin(a) * 480, lv, false);
    f.aggro = true;
    f.cd = 1.5 + i;
    s.foes.push(f);
  }
  s.events.push({ type: "toast", text: "Le signal attire des chasseurs furtifs !" });
}

/** Advances the world by dt seconds. Pure apart from the state it mutates; time comes from the caller. */
export function step(s: GameState, cmd: Command, dt: number = STEP): void {
  const before = s.time;
  s.time += dt;
  const pl = s.player;
  s.boostHeld = !!cmd.boost;
  if (pl.dead > 0) {
    pl.dead -= dt;
    if (pl.dead <= 0) respawn(s);
  } else if (pl.docked) {
    if (cmd.undock) undock(s);
  } else {
    applyCommand(s, cmd);
    stepPlayer(s, dt);
    stepSalvage(s, dt);
    checkWorld(s);
  }
  const active = pl.dead <= 0 && !pl.docked;
  if (active) spawnBoss(s);
  stepSites(s);
  if (active && !s.jump && Math.floor(s.time / WORLD.spawnEvery) !== Math.floor(before / WORLD.spawnEvery))
    spawnFoes(s);
  stepFoes(s, dt);
  stationDefense(s, dt);
  stepBolts(s, dt);
  stepLoot(s, dt);
}

/** Hands the events of the last steps to the presentation layer and clears them. */
export function drainEvents(s: GameState): GameState["events"] {
  const ev = s.events;
  s.events = [];
  return ev;
}
