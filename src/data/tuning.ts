/** Game rules in numbers. Units: u (world), seconds. See docs/game-design.md. */
export const PLAYER = {
  length: 54,
  maxSpeed: 160,
  accel: 260,
  turn: 1.8,
  lockRange: 340,
  fireCooldown: 0.3,
  boltSpeed: 620,
  boltLife: 1,
  turretOffset: -4.3,
  turretTurn: 3.2,
  radius: 16,
  baseHull: 100,
  hullPerLevel: 12,
  baseShield: 60,
  shieldPerLevel: 6,
  shieldDelay: 2.5,
  shieldRegen: 16,
  orbitRange: 200,
  keepRange: 320,
  startCredits: 50,
} as const;

export const boltDamage = (lv: number): number => 9 * 1.1 ** (lv - 1);
/** Past this level each one asks 8 % more on top of the curve: packs of late foes would otherwise give a level a minute. */
const XP_STEEP = { from: 30, by: 1.08 } as const;
export const xpNeeded = (lv: number): number =>
  Math.round(40 * lv ** 1.5 * XP_STEEP.by ** Math.max(0, lv - XP_STEEP.from));

/**
 * Past this level the pilot has every grade's gear: foes then grow no faster than the pilot's own damage and hull do.
 * Up to it, nothing changes.
 */
const FOE_LATE = { from: 36, hull: 1.1, damage: 1.03 } as const;
const late = (lv: number): number => Math.max(0, lv - FOE_LATE.from);

/** Hull of the foes: it follows the pilot's damage and gear. */
export const foeScale = (lv: number): number => 1.18 ** (Math.min(lv, FOE_LATE.from) - 1) * FOE_LATE.hull ** late(lv);

/**
 * Damage of the foes, and of what surrounds them (rifts, lightning). As steep as their hull up to `from`, then gentler:
 * the pilot's hull grows by a fixed amount per level, and could not follow.
 */
const FOE_DAMAGE = { from: 12, early: 1.18, late: 1.12 } as const;
export const foeDamage = (lv: number): number =>
  FOE_DAMAGE.early ** (Math.min(lv, FOE_DAMAGE.from) - 1) *
  FOE_DAMAGE.late ** Math.max(0, Math.min(lv, FOE_LATE.from) - FOE_DAMAGE.from) *
  FOE_LATE.damage ** late(lv);

export const FOES = {
  drone: { hp: 22, speed: 110, radius: 14, xp: 6, contact: 10, aggro: 280, length: 30 },
  raider: { hp: 46, keep: 180, fireRange: 300, boltSpeed: 220, bolt: 4, radius: 19, xp: 10, aggro: 310, length: 46 },
  /** Small drone of a swarm: circles, then dives through the player in turns. */
  swarm: { hp: 9, speed: 150, dive: 250, ring: 130, radius: 11, xp: 3, contact: 5, aggro: 330, length: 27 },
  /** Abandoned turret on a large wreck: static, long range, slow heavy bolts. */
  turret: {
    hp: 110,
    fireRange: 440,
    boltSpeed: 210,
    bolt: 6,
    cooldown: 3.4,
    radius: 22,
    xp: 16,
    aggro: 440,
    length: 48,
  },
  /** Swarm nest: static, breeds swarm drones while the player is near. */
  nest: { hp: 240, spawnEvery: 3.2, brood: 5, radius: 32, xp: 24, aggro: 560, length: 72 },
  /** Boss of the debris field: fans of bolts, then broods, then rings of bolts. */
  queen: { hp: 420, keep: 260, bolt: 5, boltSpeed: 210, leash: 1000, radius: 42, xp: 30, aggro: 760, length: 120 },
  /**
   * Stealth fighter of the ash nebula: cloaked, it closes in, shows itself to fire a short burst, then cloaks
   * again. Seen when hit or closer than `seen`.
   */
  stalker: {
    hp: 40,
    speed: 205,
    strike: 150,
    reveal: 2.2,
    burst: 3,
    gap: 0.16,
    bolt: 3,
    boltSpeed: 300,
    cooldown: 3.4,
    seen: 110,
    radius: 15,
    xp: 14,
    aggro: 300,
    length: 40,
  },
  /** Rust frigate: slow, keeps its broadside to the player, fires fans of bolts and launches drones. */
  frigate: {
    hp: 180,
    speed: 60,
    keep: 290,
    bolt: 4,
    boltSpeed: 200,
    cooldown: 3.6,
    launch: 8,
    escort: 3,
    radius: 34,
    xp: 40,
    aggro: 430,
    length: 100,
  },
  /** Shield pylon of the Forge: static, slow heavy orbs. */
  pylon: {
    hp: 150,
    fireRange: 480,
    bolt: 5,
    boltSpeed: 170,
    cooldown: 2.8,
    radius: 26,
    xp: 30,
    aggro: 520,
    length: 60,
  },
  /** Varek's flagship: broadsides, then cloaking with stealth reinforcements, then spirals of bolts. */
  varek: { hp: 300, keep: 300, bolt: 3.5, boltSpeed: 230, leash: 1100, radius: 40, xp: 40, aggro: 800, length: 130 },
  /** Black Fleet fighter: flies in squadrons, makes strafing runs through the player, fires short pairs. */
  lancer: {
    hp: 44,
    speed: 230,
    pass: 380,
    bolt: 3.4,
    boltSpeed: 300,
    cooldown: 0.9,
    radius: 16,
    xp: 12,
    aggro: 380,
    length: 44,
  },
  /** Black Fleet bomber: slow and armoured, keeps its distance and launches homing torpedoes. */
  bomber: {
    hp: 210,
    speed: 58,
    keep: 270,
    torpedo: 14,
    torpedoSpeed: 135,
    turn: 0.9,
    cooldown: 5.5,
    escort: 2,
    radius: 30,
    xp: 36,
    aggro: 460,
    length: 92,
  },
  /**
   * Jammer: runs from the player; its field shortens the ship's radar, and every few seconds a pulse drains the
   * afterburner of a ship close by.
   */
  jammer: {
    hp: 90,
    speed: 120,
    keep: 460,
    field: 900,
    lock: 0.7,
    pulse: 4.5,
    pulseRange: 520,
    drain: 0.5,
    radius: 22,
    xp: 26,
    aggro: 520,
    length: 60,
  },
  /** Proximity mine: hidden past `seen`, arms when the ship comes within `trigger`, then blows up. */
  mine: { hp: 18, seen: 260, trigger: 90, fuse: 0.7, blast: 150, damage: 7, radius: 12, xp: 6, aggro: 0, length: 26 },
  /** Shard of the Abyss: a crystal that keeps its distance and fires twin bolts; it splits in two when broken. */
  shard: {
    hp: 60,
    speed: 140,
    keep: 230,
    bolt: 3.4,
    boltSpeed: 250,
    cooldown: 1.7,
    split: 2,
    splinter: 0.35,
    radius: 18,
    xp: 14,
    aggro: 420,
    length: 40,
  },
  /** Wraith: drifts out of reach, then blinks next to the player and fires a quick burst. */
  wraith: {
    hp: 90,
    speed: 90,
    blink: 3.4,
    near: 170,
    far: 250,
    windup: 0.45,
    burst: 3,
    bolt: 3.6,
    boltSpeed: 330,
    radius: 20,
    xp: 22,
    aggro: 480,
    length: 56,
  },
  /** Sentinel of the Well: static, sweeps two beams around it and rings bolts now and then. */
  sentinel: {
    hp: 300,
    beam: 520,
    width: 22,
    spin: 0.5,
    dps: 2,
    ring: 4.5,
    bolt: 3,
    boltSpeed: 180,
    radius: 34,
    xp: 40,
    aggro: 720,
    length: 80,
  },
  /** The Watcher: a crystal eye at the bottom of the Well. Beams, then gravity and shards, then blinks and spirals. */
  watcher: {
    hp: 900,
    beam: 720,
    width: 30,
    dps: 2.5,
    bolt: 3.4,
    boltSpeed: 210,
    pull: 1200,
    accel: 75,
    leash: 900,
    radius: 90,
    xp: 60,
    aggro: 1300,
    length: 260,
  },
  /** Reflection of the pilot's own ship: circles at range and fires one volley from the same guns. */
  double: {
    hp: 100,
    speed: 150,
    keep: 240,
    /** Sideways speed around the ship: slow enough for aimed bolts to land. */
    around: 55,
    bolt: 4,
    boltSpeed: 330,
    cooldown: 1.9,
    radius: 22,
    xp: 26,
    aggro: 480,
    length: 64,
  },
  /**
   * Prism: static, a flat mirror that turns toward the ship. Bolts that hit it within `arc` of its face bounce back,
   * at `reflect` × foe scale each; the way in is around it, faster than it turns.
   */
  prism: {
    hp: 160,
    turn: 0.28,
    arc: 1.15,
    reflect: 0.25,
    bolt: 3,
    boltSpeed: 240,
    cooldown: 3.2,
    radius: 32,
    xp: 36,
    aggro: 560,
    length: 84,
  },
  /**
   * « L'Autre »: the pilot's own ship, moving opposite to it about the heart of the Mirror. Then shield, overcharge
   * and pulse in turn, with drones; then a decoy at its side.
   */
  other: {
    hp: 400,
    /** It answers a move late: a dash to the opposite point every `beat` seconds, then it stands still, and can be hit. */
    speed: 300,
    beat: 2.6,
    bolt: 3.2,
    boltSpeed: 340,
    cooldown: 1,
    /** Damage kept under its shield cell, and how long the cell and the overcharge last. */
    ward: 0.25,
    wardTime: 3.5,
    rushTime: 4,
    items: 7,
    pulse: 420,
    decoy: 0.06,
    split: 8,
    apart: 160,
    /** Farthest it stays from the ship: under the shortest radar of the shipyard, so it can always be fought. */
    reach: 290,
    range: 440,
    radius: 32,
    xp: 60,
    aggro: 1300,
    length: 130,
  },
  /** Cruiser « Hurlant »: broadsides and torpedoes, then shields fed by jammers, then rings and a ram. */
  hurlant: {
    hp: 560,
    keep: 340,
    bolt: 3.6,
    boltSpeed: 220,
    leash: 1300,
    shield: 0.2,
    ram: 230,
    radius: 62,
    xp: 50,
    aggro: 900,
    length: 210,
  },
} as const;

/** Mission 4.5: hold each relay of the line this long, within this radius, while the Black Fleet attacks. */
export const HOLD = { radius: 320, time: 25, wave2: 12 } as const;

/**
 * Gravity rifts of the Abyss: inside `pull`, the ship is drawn toward the core (`accel` at the core, nothing at the
 * edge); inside `core`, it burns (`burn` × foe scale per second). Mission 5.3 probes them within `probe` for `time`.
 */
export const RIFT = { pull: 900, core: 120, accel: 170, burn: 1.5, probe: 300, time: 8 } as const;

/**
 * The Mirror (chapter 6), a disc around its heart, open once the Watcher is down: foes there follow the pilot past the
 * levels of the zone, `edge` on the rim, `heart` at the centre.
 */
export const MIRROR = {
  radius: 10500,
  edge: 34,
  heart: 41,
  /** Mission 6.4: stay this close to the Vigilant's double, this long. */
  log: { radius: 260, time: 10 },
  /** Mission 6.5: a wave comes `pause` seconds after the last one, once the ship is `near`; past `leave` it starts over. */
  defend: { near: 1300, leave: 2200, pause: 4, distance: 1150 },
  /** Mission 6.6: stay within `radius`; the timer waits while a foe is within `clear` of the sentinel. */
  relight: { radius: 280, time: 12, clear: 200, distance: 600 },
} as const;

/** The waves of mission 6.5. */
export const MIRROR_WAVES = [
  ["double", "double", "wraith", "wraith"],
  ["bomber", "lancer", "lancer", "lancer", "double"],
  ["double", "double", "double", "jammer"],
] as const;

/** Damage over time (beams, rift cores) is gathered and dealt in ticks, so that hits stay readable. */
export const BURN_TICK = 0.4;

/** Ash clouds of the nebula: inside one, the ship's lock range and the foes' detection both shrink. */
export const ASH = { lock: 0.7, aggro: 0.7 } as const;

/** Elite affixes: armored takes 40 % less damage, fast moves and fires faster, regenerating heals when left alone. */
export const AFFIXES = {
  armored: { name: "blindé", damage: 0.6 },
  fast: { name: "rapide", speed: 1.35, cooldown: 0.75 },
  regen: { name: "régénérant", delay: 2, rate: 0.05 },
} as const;

export const SALVAGE = {
  /** Reach from the wreck's edge where the beam holds: within it, the beam locks on at once. */
  reach: 150,
  baseTime: 3,
  /** Extra seconds per unit of wreck radius. */
  timePerRadius: 1 / 40,
  vigilantTime: 6,
  cooldown: 600,
  partPrice: 12,
} as const;

export const SITES = {
  spawnRange: 1700,
  despawnRange: 2600,
  turretRespawn: 240,
  nestRespawn: 300,
  pylonRespawn: 300,
  mineRespawn: 180,
  sentinelRespawn: 300,
  prismRespawn: 300,
} as const;

export const WORLD = {
  seed: 42,
  rocks: 320,
  spawnEvery: 0.5,
  spawnMin: 760,
  spawnSpread: 300,
  safeRadius: 650,
  despawn: 2000,
  eliteChance: 0.04,
  magnet: 150,
  pickup: 16,
} as const;

export const STATION_RULES = {
  dockRadius: 260,
  undockRadius: 340,
  respawnDelay: 2.4,
  respawnHull: 0.25,
  repairCostPerHull: 0.5,
  emergencyHull: 0.5,
  scrapPrice: 2,
} as const;

export const JUMP = {
  charge: 3,
  maxSpeed: 2600,
  accel: 4000,
  minDistance: 500,
  discoverRadius: 500,
} as const;

/** Afterburner: held, it drains the energy gauge (in the ship's boost time) and refills after a short pause. */
export const BOOST = {
  speed: 1.8,
  accel: 2,
  /** Seconds without boosting before the gauge refills. */
  regenDelay: 1,
  /** Gauge refilled per second. */
  regen: 0.2,
  /** Share of the gauge needed to boost again once it ran dry. */
  restart: 0.25,
} as const;

/** Harvest drone: gathers scrap and parts in real time, game open or closed, and unloads at a station. */
/** Escort drones: granted by grade, they orbit the pilot's ship and fire on its target. */
export const ESCORT = {
  /** Grades (index in GRADES) from which the first and the second drone fly. */
  grades: [5, 7],
  /** Orbit: gap past the ship's hit radius, u, and angular speed, rad/s. */
  gap: 20,
  spin: 1.2,
  /** Fire range from the drone, u, and seconds between two shots. */
  range: 340,
  cooldown: 0.8,
  /** Each drone adds this share of the ship's damage per second. */
  share: 0.12,
  /** Size of the model, u per 100 units of its kit: the halo spans about 20 u, the round hull 12 u. */
  size: 27,
} as const;

export const DRONE = {
  /** Credits worth per hour at Mk I: base + perLevel × pilot level. */
  base: 30,
  perLevel: 10,
  /** Share of the haul in parts; the rest is scrap. */
  partsShare: 0.3,
  /** Each tier: yield factor, hours its hold covers, price. */
  tiers: [
    { name: "Mk I", rate: 1, hours: 6, cost: 0 },
    { name: "Mk II", rate: 1.5, hours: 8, cost: 1500 },
    { name: "Mk III", rate: 2.25, hours: 10, cost: 4000 },
    { name: "Mk IV", rate: 3.4, hours: 12, cost: 9000 },
  ],
} as const;

/** In combat, the quantum drive is locked: shots exchanged in the last `calm` s, or an aggressive foe this close. */
export const COMBAT = { calm: 8, radius: 1200 } as const;
