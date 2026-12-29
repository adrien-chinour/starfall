import type { ItemId, OreKind } from "../data/industry.ts";
import type { Vec } from "../core/math.ts";
import { mulberry32, type Rng } from "../core/rng.ts";
import type { ContractKind, IncidentKind } from "../data/contracts.ts";
import type { DailyKind } from "../data/endgame.ts";
import type { SiteKind } from "../data/exploration.ts";
import type { DestId, StationId } from "../data/quest.ts";
import type { RegionId } from "../data/regions.ts";
import type { GearSlot, ShipId } from "../data/ships.ts";
import { EXPLORE } from "../data/exploration.ts";
import { PLAYER, WORLD } from "../data/tuning.ts";
import { maxHull, maxShield } from "./ship.ts";
import { buildGrid, generateField, type Cloud, type Rock, type RockGrid, type Site } from "./world.ts";

export { maxHull, maxShield };

export type FoeType =
  | "drone"
  | "raider"
  | "swarm"
  | "turret"
  | "nest"
  | "queen"
  | "stalker"
  | "frigate"
  | "pylon"
  | "varek"
  | "lancer"
  | "bomber"
  | "jammer"
  | "mine"
  | "hurlant"
  | "shard"
  | "wraith"
  | "sentinel"
  | "watcher"
  | "double"
  | "prism"
  | "other";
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
  /** Seconds since shots were last exchanged with a foe: the quantum drive is locked while it is short. */
  sinceFight: number;
  /** Afterburner gauge, 0 to 1. */
  energy: number;
  boosting: boolean;
  /** The gauge ran dry: no boost until it refills to BOOST.restart. */
  drained: boolean;
  sinceBoost: number;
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
  /** Cloaked (stalkers, Varek): cannot be locked nor seen on the radar. */
  cloaked: boolean;
  /** Shots left in the current burst. */
  shots: number;
  /** Sent by an in-flight incident (distress, ambush): its fall counts for the incident. */
  incident?: boolean;
  /** A roaming boss (endgame): bigger, tougher, rich loot. */
  rover?: boolean;
  /** Reflection: class of the ship it copies, the pilot's when it appeared. */
  ship?: ShipId;
  /** The false one of the two, in the last phase of « L'Autre ». */
  decoy?: boolean;
  /** « L'Autre » and its decoy: point of the current dash, and seconds before the next one. */
  dash?: { x: number; y: number; t: number };
  /** « L'Autre »: seconds left of its shield cell and of its overcharge. */
  ward?: number;
  rush?: number;
}

/** A hidden site of the day. Drawn from the day number, never saved: only which are done is. */
export interface HiddenSite {
  index: number;
  kind: SiteKind;
  zone: number;
  x: number;
  y: number;
}

/** A probe launched by the ship. */
export interface Probe {
  x: number;
  y: number;
  /** Seconds left. */
  life: number;
}

/** A daily mission. */
export interface Daily {
  kind: DailyKind;
  goal: number;
  progress: number;
  done: boolean;
}

/** The day's three missions and the streak of days with all three done. */
export interface Dailies {
  /** Local day number the list was drawn for; 0 before the first draw. */
  day: number;
  list: Daily[];
  streak: number;
  /** Last day with all three done. */
  lastFull: number;
}

/** A contract taken at a station board. */
export interface Contract {
  kind: ContractKind;
  /** Foe to hunt (bounty, named). */
  foe?: FoeType;
  goal: number;
  progress: number;
  /** Station whose board offered it. */
  from: StationId;
  /** Delivery: station to dock at. */
  to?: StationId;
  /** Named target. */
  name?: string;
  /** Named target's lair, or the survey's points in order. */
  points?: Vec[];
  /** Level the contract was drawn for, and the zone it sends to. */
  level: number;
  zone: number;
  xp: number;
  credits: number;
  insignes: number;
  parts: number;
}

/** An in-flight event: a ship in distress, a derelict cache, an ambush. Not saved. */
export interface Incident {
  kind: IncidentKind;
  x: number;
  y: number;
  /** Seconds left. */
  time: number;
  level: number;
  /** The ship came close enough for it to count. */
  armed: boolean;
  /** Cache: guarded by an ambush. */
  trapped: boolean;
}

/** Escort drone, granted by grade: placed around the ship each step, it fires on the pilot's target. */
export interface Escort {
  x: number;
  y: number;
  /** Heading, rad. */
  a: number;
  /** Seconds before its next shot. */
  cd: number;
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
  /** Torpedo: turns toward the player at this rate (rad/s). */
  homing?: number;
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
  /** Mining a rock rather than emptying a wreck. */
  mine?: boolean;
}

/** Workshop order: a batch of one item, or a Mk V piece of gear; times are wall-clock ms. */
export interface Craft {
  kind: "item" | "gear";
  id: ItemId | GearSlot;
  n: number;
  start: number;
  end: number;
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
  /** Ship flown, and every ship bought (chapter 3). */
  ship: ShipId;
  ships: ShipId[];
  /** Gear level per slot, 0 (Mk I) to 3 (Mk IV): it follows the pilot from ship to ship. */
  gear: Record<GearSlot, number>;
  /** Harvest drone tier, 0 (Mk I) to 3 (Mk IV). */
  drone: number;
  /** Wall-clock time (ms) of the drone's last unload; 0 until the game first sees the save. */
  droneSince: number;
  /** Contract in progress, the seed of the station boards, and contracts completed. */
  contract: Contract | null;
  boardSeed: number;
  contractsDone: number;
  dailies: Dailies;
  /** Roaming bosses brought down. */
  rovers: number;
  /** Hidden sites of the day already decoded, sites decoded in all, archives read. */
  explored: { day: number; done: number[] };
  sites: number;
  archives: number;
  /** Ore in the hold, consumables carried, Mk V plans found, workshop order; rocks mined and items made in all. */
  ore: Record<OreKind, number>;
  items: Record<ItemId, number>;
  plans: GearSlot[];
  craft: Craft | null;
  mined: number;
  crafted: number;
  /** Last week whose wreck of the Graveyard was searched (weekOf in data/regions.ts), 0 for none. */
  weekly: number;
  /**
   * The Fiefs: tribute put aside, wall-clock time (ms) it grows from, flight time since the last assault. Which posts
   * are held is in `known`.
   */
  fiefs: { stock: number; since: number; calm: number };
  /** The Storm's relics already decoded, the day they were. */
  storm: { day: number; done: number[] };
}

/** The garrison of a post under attack; once down, seconds spent taking the post. */
export interface Siege {
  post: number;
  /** Ids of the garrison still standing. */
  left: number[];
  hold: number;
}

/** The Rust comes back for a post held: seconds left to get there, then waves. */
export interface Assault {
  post: number;
  t: number;
  /** 0 until the pilot arrives. */
  wave: number;
  left: number[];
}

/** The Mirror strikes back at the Envers (mission 6.5): ids of the wave still standing. */
export interface Wave {
  left: number[];
}

/** Lightning about to fall. */
export interface Strike {
  x: number;
  y: number;
  /** Seconds left. */
  t: number;
  /** Caught by a rod: harmless. */
  rod: boolean;
}

export type GameEvent =
  | { type: "fire"; x: number; y: number; a: number; escort?: boolean }
  | { type: "foeFire"; x: number; y: number; a: number }
  | { type: "hit"; x: number; y: number; amount: number; crit: boolean; onPlayer: boolean; shield: boolean }
  | { type: "rockHit"; x: number; y: number }
  | { type: "boost" }
  | { type: "torpedo"; x: number; y: number }
  | { type: "pulse"; x: number; y: number; r: number }
  | { type: "mineArm"; id: number }
  | { type: "lineRelay"; index: number; x: number; y: number }
  | { type: "holdWave"; index: number; wave: number }
  | { type: "blink"; id: number; x0: number; y0: number; x1: number; y1: number }
  | { type: "riftProbe"; index: number; x: number; y: number }
  | { type: "fragment"; index: number; x: number; y: number }
  | { type: "mirror"; step: "log" | "wave" | "sentinel"; index: number; x: number; y: number }
  | { type: "reflect"; x: number; y: number }
  | { type: "contractAccept"; kind: ContractKind }
  | { type: "contractProgress"; kind: ContractKind; progress: number; goal: number }
  | { type: "contractDone"; kind: ContractKind; credits: number; xp: number; insignes: number }
  | { type: "contractAbandon"; kind: ContractKind }
  | { type: "incident"; kind: IncidentKind; x: number; y: number }
  | { type: "incidentEnd"; kind: IncidentKind; ok: boolean; credits: number }
  | { type: "namedKill"; name: string; credits: number; insigne: boolean }
  | { type: "dailyDone"; kind: DailyKind; index: number }
  | { type: "dailyAll"; streak: number; insignes: number }
  | { type: "roverSpawn"; id: number; name: string; zone: number }
  | { type: "probe"; x: number; y: number }
  | { type: "siteSignal"; index: number }
  | { type: "siteDecode"; index: number; ambush: boolean }
  | { type: "siteDone"; index: number; kind: SiteKind; zone: number; x: number; y: number; ambush: boolean }
  | { type: "roverKill"; name: string; zone: number; insignes: number; credits: number }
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
  | { type: "relayOn"; dest: DestId; x: number; y: number }
  | { type: "raid"; x: number; y: number }
  | { type: "fiefTaken"; post: number; x: number; y: number; credits: number; held: number }
  | { type: "fiefAssault"; post: number }
  | { type: "fiefSaved"; post: number; x: number; y: number }
  | { type: "fiefLost"; post: number }
  | { type: "tribute"; credits: number }
  | { type: "lightning"; x: number; y: number; rod: boolean }
  | { type: "stormRelic"; index: number; x: number; y: number }
  | { type: "weeklyWreck"; name: string; x: number; y: number; insignes: number; credits: number; parts: number }
  | { type: "stationFire"; x1: number; y1: number; x2: number; y2: number }
  | { type: "bossSpawn"; id: number }
  | { type: "bossPhase"; id: number; phase: number }
  | { type: "brood"; x: number; y: number }
  | { type: "salvageDone"; x: number; y: number; scrap: number; parts: number; blackbox: boolean }
  | { type: "mineDone"; x: number; y: number; ore: OreKind; n: number }
  | { type: "itemUse"; id: ItemId; x: number; y: number }
  | { type: "craftDone"; kind: "item" | "gear"; id: ItemId | GearSlot; n: number }
  | { type: "plan"; slot: GearSlot; from: "rover" | "relic" | "named" }
  | { type: "unlock"; what: "beam" | "forge" }
  | { type: "beacon"; index: number; x: number; y: number }
  | { type: "cloak"; id: number; on: boolean };

export interface GameState {
  time: number;
  rng: Rng;
  nextId: number;
  player: Player;
  foes: Foe[];
  bolts: Bolt[];
  escorts: Escort[];
  loot: Loot[];
  rocks: Rock[];
  grid: RockGrid;
  sites: Site[];
  siteState: SiteState[];
  /** Ash clouds of the nebula. */
  clouds: Cloud[];
  /** The player is inside an ash cloud. */
  inAsh: boolean;
  dest: Vec | null;
  steering: boolean;
  /** The boost control is held this step. */
  boostHeld: boolean;
  /** Inside a jammer's field: the radar sees less far. */
  jammed: boolean;
  /** Mission 4.5: seconds held at the current relay of the line, and the waves already sent there. */
  hold: number;
  holdWave: number;
  /** Inside a rift's pull (Abyss), for the HUD. */
  inRift: boolean;
  /** Seconds spent reactivating the relay in range; the region the ship is in; the laser's noise in the Quarries. */
  relay: { dest: DestId; t: number } | null;
  region: RegionId | null;
  noise: number;
  /** Week whose wreck already woke its guards. */
  guarded: number;
  /** The Fiefs: garrison under attack, and assault on a post held. */
  siege: Siege | null;
  assault: Assault | null;
  wave: Wave | null;
  /** The Storm: shield cut (out of a rod's reach), lightning on its way, time to the next volley, relic in progress. */
  ionized: boolean;
  strikes: Strike[];
  strikeT: number;
  relic: { index: number; t: number } | null;
  /** Damage over time gathered since the last tick, and who dealt most of it. */
  burn: number;
  burnT: number;
  burnBy: FoeType | null;
  /** In-flight incident under way, and flight time since the last roll. */
  incident: Incident | null;
  incidentT: number;
  /** Local day number, given by the presentation layer (0 when unknown): the sim never reads the clock. */
  today: number;
  /** Flight time toward the next roaming boss roll, and distance flown not yet counted for the dailies. */
  roverT: number;
  travel: number;
  /** Probes out, probes in the hold, time toward the next one; site being decoded; signals already heard. */
  probes: Probe[];
  probeStock: number;
  probeT: number;
  decode: { index: number; t: number; ambush: boolean } | null;
  heard: number[];
  /** Wall-clock ms, given by the presentation layer (0 when unknown), for the workshop. */
  clock: number;
  /** Seconds left of the nanites' repair and of the guns' overcharge; item cooldowns; shared cooldown. */
  buffs: { nanites: number; overcharge: number };
  itemCd: Record<ItemId, number>;
  itemT: number;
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
  known: {
    origin: true,
    sigma: false,
    kappa: false,
    vigilant: false,
    lumen: false,
    forge: false,
    citadel: false,
    phare: false,
    envers: false,
    carrieres: false,
    cimetiere: false,
    fiefs: false,
    orage: false,
    ecluse: false,
    grandclou: false,
    scorie: false,
    briselame: false,
  },
  kills: 0,
  droneKills: 0,
  deaths: 0,
  parts: 0,
  beam: false,
  home: "origin",
  salvages: 0,
  ship: "moucheron",
  ships: ["moucheron"],
  gear: { weapon: 0, shield: 0, engine: 0, armor: 0 },
  drone: 0,
  droneSince: 0,
  contract: null,
  boardSeed: 0,
  contractsDone: 0,
  dailies: { day: 0, list: [], streak: 0, lastFull: 0 },
  rovers: 0,
  explored: { day: 0, done: [] },
  sites: 0,
  archives: 0,
  ore: { ferrite: 0, cendrite: 0, iridium: 0, abyssite: 0 },
  items: { nanites: 0, cell: 0, overcharge: 0, emp: 0 },
  plans: [],
  craft: null,
  mined: 0,
  crafted: 0,
  weekly: 0,
  fiefs: { stock: 0, since: 0, calm: 0 },
  storm: { day: 0, done: [] },
});

export function createState(progress: Progress = newProgress(), hullRatio = 1, seed: number = WORLD.seed): GameState {
  const rng = mulberry32(seed);
  const { rocks, sites, clouds } = generateField(WORLD.seed);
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
      hull: maxHull(progress) * hullRatio,
      shield: maxShield(progress),
      sinceHit: 99,
      sinceFight: 99,
      energy: 1,
      boosting: false,
      drained: false,
      sinceBoost: 99,
      dead: 0,
      docked: false,
    },
    foes: [],
    bolts: [],
    escorts: [],
    loot: [],
    rocks,
    grid: buildGrid(rocks),
    sites,
    siteState: sites.map(() => ({ foe: 0, until: 0 })),
    clouds,
    inAsh: false,
    dest: null,
    steering: false,
    boostHeld: false,
    jammed: false,
    hold: 0,
    holdWave: 0,
    inRift: false,
    relay: null,
    region: null,
    noise: 0,
    guarded: 0,
    siege: null,
    assault: null,
    wave: null,
    ionized: false,
    strikes: [],
    strikeT: 0,
    relic: null,
    burn: 0,
    burnT: 0,
    burnBy: null,
    incident: null,
    incidentT: 0,
    today: 0,
    roverT: 0,
    travel: 0,
    probes: [],
    probeStock: EXPLORE.probes,
    probeT: 0,
    decode: null,
    heard: [],
    clock: 0,
    buffs: { nanites: 0, overcharge: 0 },
    itemCd: { nanites: 0, cell: 0, overcharge: 0, emp: 0 },
    itemT: 0,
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
