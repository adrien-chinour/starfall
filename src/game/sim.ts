import { TAU, type Vec } from "../core/math.ts";
import { BEACONS, DESTINATIONS, LINE, type DestId } from "../data/quest.ts";
import { HOLD, JUMP, WORLD } from "../data/tuning.ts";
import { levelAt, ZONES } from "../data/zones.ts";
import { flushBurn, probeRift, stepRifts, takeFragment } from "./abyss.ts";
import { makeFoe, stepBolts, stepLoot } from "./combat.ts";
import { stepContract } from "./contracts.ts";
import { stepIncidents } from "./incidents.ts";
import { rollDailies, stepTravel } from "./dailies.ts";
import { stepFiefs } from "./fiefs.ts";
import { defendEnvers, readLog, relight } from "./mirror.ts";
import { stepRegions } from "./regions.ts";
import { stepStorm } from "./storm.ts";
import { stepRovers } from "./rovers.ts";
import { launchProbe, stepExplore } from "./exploration.ts";
import { spawnBoss, spawnFoes, spawnSquadron, stationDefense, stepFoes } from "./foes.ts";
import { stepEscorts } from "./escort.ts";
import { setOrder, startJump, steer, stepPlayer } from "./player.ts";
import { stationHidden, activeMission, questEvent } from "./progress.ts";
import { startSalvage, stepSalvage } from "./salvage.ts";
import { nearAction } from "./actions.ts";
import { stepIndustry, useItem } from "./industry.ts";
import type { ItemId } from "../data/industry.ts";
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
  /** Gamepad: orbit the nearest foe, or take the shortcut action when no foe is near. */
  lockNearest?: boolean;
  /** Index of a wreck to salvage. */
  salvage?: number;
  /** The shortcut: dock, empty the nearest wreck or mine the nearest rock (see actions.ts). */
  act?: boolean;
  /** Afterburner, held. */
  boost?: boolean;
  /** Launch a probe where the ship is. */
  probe?: boolean;
  /** Use a consumable. */
  item?: ItemId;
}

export const STEP = 1 / 60;

function applyCommand(s: GameState, cmd: Command): void {
  if (cmd.probe) launchProbe(s);
  if (cmd.item) useItem(s, cmd.item);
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
    else cmd.act = true;
  }
  if (cmd.salvage !== undefined) startSalvage(s, cmd.salvage);
  if (cmd.act) {
    const a = nearAction(s);
    if (a?.kind === "dock") requestDock(s);
    else if (a) startSalvage(s, a.rock);
  }
  if (cmd.jump) startJump(s, cmd.jump);
  if (cmd.dock) requestDock(s);
}

function checkWorld(s: GameState, dt: number): void {
  const pl = s.player;
  for (const D of DESTINATIONS) {
    if (
      !D.relay &&
      !D.fief &&
      !stationHidden(s.progress, D.id) &&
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
  if (m.kind === "hold") holdLine(s, dt);
  if (m.kind === "probe") probeRift(s, dt);
  if (m.kind === "fragment") takeFragment(s);
  if (m.kind === "log") readLog(s, dt);
  if (m.kind === "defend") defendEnvers(s, dt);
  if (m.kind === "relight") relight(s, dt);
}

/**
 * Mission 4.5: the timer of the current relay runs while the ship stays within HOLD.radius (it pauses outside).
 * A lancer squadron attacks on arrival, a bomber and its wing at HOLD.wave2, a jammer too at the last relay.
 */
function holdLine(s: GameState, dt: number): void {
  const pl = s.player;
  const index = s.progress.questProgress;
  const r = LINE[index];
  if (!r || Math.hypot(pl.x - r.x, pl.y - r.y) > HOLD.radius) return;
  const lv = levelAt(Math.hypot(r.x, r.y));
  const from = (k: number) => {
    const a = Math.atan2(r.y, r.x) + (k - 1) * 0.7;
    return { x: r.x + Math.cos(a) * 620, y: r.y + Math.sin(a) * 620 };
  };
  if (s.holdWave === 0) {
    s.holdWave = 1;
    const p = from(0);
    for (const f of spawnSquadron(s, p.x, p.y, lv, 3 + index)) f.aggro = true;
    s.events.push({ type: "holdWave", index, wave: 1 });
    s.events.push({ type: "toast", text: "L'Escadre noire attaque le relais : tenez la position !" });
  }
  s.hold += dt;
  if (s.holdWave === 1 && s.hold >= HOLD.wave2) {
    s.holdWave = 2;
    const p = from(2);
    const b = makeFoe(s, "bomber", p.x, p.y, lv, false);
    b.aggro = true;
    b.cd = 2;
    s.foes.push(b);
    for (const f of spawnSquadron(s, p.x + 80, p.y - 80, lv, 2)) f.aggro = true;
    if (index === 2) {
      const q = from(1);
      const j = makeFoe(s, "jammer", q.x, q.y, lv, false);
      j.aggro = true;
      s.foes.push(j);
    }
    s.events.push({ type: "holdWave", index, wave: 2 });
  }
  if (s.hold >= HOLD.time) {
    s.hold = 0;
    s.holdWave = 0;
    s.events.push({ type: "lineRelay", index, x: r.x, y: r.y });
    questEvent(s, "hold", 1);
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
    stepEscorts(s, dt);
    stepRifts(s, dt);
    stepSalvage(s, dt);
    checkWorld(s, dt);
    stepRegions(s, dt);
    stepFiefs(s, dt);
    stepStorm(s, dt);
    stepContract(s);
    stepTravel(s, dt);
  }
  rollDailies(s);
  stepExplore(s, dt);
  stepIndustry(s, dt);
  stepIncidents(s, dt);
  stepRovers(s, dt);
  const active = pl.dead <= 0 && !pl.docked;
  if (active) spawnBoss(s);
  stepSites(s);
  if (active && !s.jump && Math.floor(s.time / WORLD.spawnEvery) !== Math.floor(before / WORLD.spawnEvery))
    spawnFoes(s);
  stepFoes(s, dt);
  stationDefense(s, dt);
  stepBolts(s, dt);
  stepLoot(s, dt);
  flushBurn(s, dt);
}

/** Hands the events of the last steps to the presentation layer and clears them. */
export function drainEvents(s: GameState): GameState["events"] {
  const ev = s.events;
  s.events = [];
  return ev;
}
