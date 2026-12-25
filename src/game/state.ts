import type { Vec } from "../core/math.ts";
import { mulberry32, type Rng } from "../core/rng.ts";
import type { DestId } from "../data/quest.ts";
import { PLAYER, WORLD } from "../data/tuning.ts";
import { generateRocks, type Rock } from "./world.ts";

export type FoeType = "drone" | "raider";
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
}

export interface Bolt {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  dmg: number;
  hostile: boolean;
}

export type LootKind = "xp" | "scrap";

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
  | { type: "chapterDone" }
  | { type: "toast"; text: string }
  | { type: "jumpCharge"; dest: DestId }
  | { type: "jumpStart"; dest: DestId }
  | { type: "jumpEnd"; dest: DestId }
  | { type: "jumpCancel"; reason: string }
  | { type: "death"; x: number; y: number }
  | { type: "respawn" }
  | { type: "docked" }
  | { type: "undocked" }
  | { type: "discover"; dest: DestId }
  | { type: "stationFire"; x1: number; y1: number; x2: number; y2: number }
  | { type: "bossSpawn"; id: number };

export interface GameState {
  time: number;
  rng: Rng;
  nextId: number;
  player: Player;
  foes: Foe[];
  bolts: Bolt[];
  loot: Loot[];
  rocks: Rock[];
  dest: Vec | null;
  steering: boolean;
  dockOnArrival: boolean;
  order: Order | null;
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
  known: { origin: true, sigma: false },
  kills: 0,
  droneKills: 0,
  deaths: 0,
});

export const maxHull = (lv: number): number => PLAYER.baseHull + (lv - 1) * PLAYER.hullPerLevel;
export const maxShield = (lv: number): number => PLAYER.baseShield + (lv - 1) * PLAYER.shieldPerLevel;

export function createState(progress: Progress = newProgress(), hullRatio = 1, seed: number = WORLD.seed): GameState {
  const rng = mulberry32(seed);
  const rocks = generateRocks(mulberry32(WORLD.seed));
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
    dest: null,
    steering: false,
    dockOnArrival: false,
    order: null,
    jump: null,
    lock: null,
    progress,
    gateToast: 0,
    events: [],
  };
}
