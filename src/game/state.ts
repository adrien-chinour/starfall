import type { Vec } from "../core/math.ts";
import { mulberry32, type Rng } from "../core/rng.ts";
import type { DestId, StationId } from "../data/quest.ts";
import { PLAYER, WORLD } from "../data/tuning.ts";
import { buildGrid, generateField, type Rock, type RockGrid, type Site } from "./world.ts";

export type FoeType = "drone" | "raider" | "swarm" | "turret" | "nest" | "queen";
export type Affix = "armored" | "fast" | "regen";
export type OrderType = "orbit" | "approach" | "keep";

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  thr: number;
  turretA: number;
  barrel: number;
  cd: number;
  hull: number;
  shield: number;
  sinceHit: number;
  /** Seconds left before respawn; 0 when alive. */
  dead: number;
  docked: boolean;
}

export interface Foe {
  id: number;
  type: FoeType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  hp: number;
  max: number;
  lv: number;
  elite: boolean;
  boss: boolean;
  name: string;
  aggro: boolean;
  cd: number;
  orbit: 1 | -1;
  wander: number;
  hitT: number;
  affixes: Affix[];
  /** Index of the fixed site it guards, or -1. */
  site: number;
  /** Swarm pack: members share aggro; a nest's brood carries the nest's id. 0 when alone. */
  pack: number;
  /** Behaviour state: swarm circling (0) or diving (1); boss phase. */
  mode: number;
  /** Second timer (boss broods, bursts). */
  t2: number;
  /** Seconds since last damage taken. */
  calm: number;
  /** Home point: idle swarms circle it, bosses stay leashed to it. */
  hx: number;
  hy: number;
}

export interface Bolt {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  dmg: number;
  hostile: boolean;
  /** Type of the foe that fired a hostile bolt. */
  src?: FoeType;
}

export type LootKind = "xp" | "scrap" | "part";

export interface Loot {
  id: number;
  kind: LootKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
}

export interface Order {
  type: OrderType;
  target: number;
  dir: 1 | -1;
}

/** Salvage in progress: the ship flies to the wreck, then the beam works while it stays close. */
export interface Salvage {
  rock: number;
  t: number;
  active: boolean;
}

export interface SiteState {
  /** Id of the foe standing on the site, 0 when none. */
  foe: number;
  /** Time before which a destroyed site stays empty. */
  until: number;
}

export interface Jump {
  dest: DestId;
  phase: "charge" | "jump" | "exit";
  t: number;
}

export interface Progress {
  level: number;
  xp: number;
  credits: number;
  scrap: number;
  insignes: number;
  questIndex: number;
  questProgress: number;
  known: Record<DestId, boolean>;
  kills: number;
  droneKills: number;
  deaths: number;
  /** Salvaged parts, sold at stations. */
  parts: number;
  /** Salvage beam installed (mission 2.1). */
  beam: boolean;
  /** Last station docked at: where a destroyed ship is towed. */
  home: StationId;
  salvages: number;
}

export type GameEvent =
  | { type: "fire"; x: number; y: number; a: number }
  | { type: "foeFire"; x: number; y: number; a: number }
  | { type: "hit"; x: number; y: number; amount: number; crit: boolean; onPlayer: boolean; shield: boolean }
  | { type: "rockHit"; x: number; y: number }
  | { type: "explode"; x: number; y: number; size: number; kind: "foe" | "player" | "drone" }
  | { type: "aggro"; id: number }
  | { type: "pickup"; kind: LootKind; value: number }
  | { type: "levelUp"; level: number }
  | { type: "promotion"; grade: number }
  | { type: "questDone"; index: number }
  | { type: "chapterDone"; chapter: number }
  | { type: "toast"; text: string }
  | { type: "jumpCharge"; dest: DestId }
  | { type: "jumpStart"; dest: DestId }
  | { type: "jumpEnd"; dest: DestId }
  | { type: "jumpCancel"; reason: string }
  | { type: "death"; x: number; y: number; by: FoeType | null; boss: boolean }
  | { type: "kill"; foe: FoeType; elite: boolean; boss: boolean; name: string }
  | { type: "respawn" }
  | { type: "docked" }
  | { type: "undocked" }
  | { type: "discover"; dest: DestId }
  | { type: "stationFire"; x1: number; y1: number; x2: number; y2: number }
  | { type: "bossSpawn"; id: number }
  | { type: "bossPhase"; id: number; phase: number }
  | { type: "brood"; x: number; y: number }
  | { type: "salvageDone"; x: number; y: number; scrap: number; parts: number; blackbox: boolean }
  | { type: "unlock"; what: "beam" };

export interface GameState {
  time: number;
  rng: Rng;
  nextId: number;
  player: Player;
  foes: Foe[];
  bolts: Bolt[];
  loot: Loot[];
  rocks: Rock[];
  grid: RockGrid;
  sites: Site[];
  siteState: SiteState[];
  dest: Vec | null;
  steering: boolean;
  /** Station to dock at once the autopilot gets there. */
  dockOnArrival: StationId | null;
  /** Station the ship is docked at, or last left. */
  port: StationId;
  order: Order | null;
  salvage: Salvage | null;
  /** Wreck index → time when it can be salvaged again. */
  salvaged: Map<number, number>;
  jump: Jump | null;
  lock: number | null;
  progress: Progress;
  gateToast: number;
  events: GameEvent[];
}

export const newProgress = (): Progress => ({
  level: 1,
  xp: 0,
  credits: PLAYER.startCredits,
  scrap: 0,
  insignes: 0,
  questIndex: 0,
  questProgress: 0,
  known: { origin: true, sigma: false, kappa: false, vigilant: false },
  kills: 0,
  droneKills: 0,
  deaths: 0,
  parts: 0,
  beam: false,
  home: "origin",
  salvages: 0,
});

export const maxHull = (lv: number): number => PLAYER.baseHull + (lv - 1) * PLAYER.hullPerLevel;
export const maxShield = (lv: number): number => PLAYER.baseShield + (lv - 1) * PLAYER.shieldPerLevel;

export function createState(progress: Progress = newProgress(), hullRatio = 1, seed: number = WORLD.seed): GameState {
  const rng = mulberry32(seed);
  const { rocks, sites } = generateField(WORLD.seed);
  return {
    time: 0,
    rng,
    nextId: 1,
    player: {
      x: 0,
      y: 300,
      vx: 0,
      vy: 0,
      a: Math.PI / 2,
      thr: 0,
      turretA: Math.PI / 2,
      barrel: 1,
      cd: 0,
      hull: maxHull(progress.level) * hullRatio,
      shield: maxShield(progress.level),
      sinceHit: 99,
      dead: 0,
      docked: false,
    },
    foes: [],
    bolts: [],
    loot: [],
    rocks,
    grid: buildGrid(rocks),
    sites,
    siteState: sites.map(() => ({ foe: 0, until: 0 })),
    dest: null,
    steering: false,
    dockOnArrival: null,
    port: progress.home,
    order: null,
    salvage: null,
    salvaged: new Map(),
    jump: null,
    lock: null,
    progress,
    gateToast: 0,
    events: [],
  };
}
